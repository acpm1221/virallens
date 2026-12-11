import crypto from "crypto";
import { pool, query } from "../config/db";
import {
  ChatHistoryMessage,
  ChatRequestInput,
  ChatResponseData,
  SourceCitation,
} from "../types/chat.types";
import {
  generateGroundedAnswer,
  rewriteQuestionForSearch,
} from "./chat-generation.service";
import { searchRelevantChunks } from "./retrieval.service";

const DEFAULT_HISTORY_LIMIT = 6;
const MAX_HISTORY_LIMIT = 20;

export class ChatError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = "ChatError";
    this.statusCode = statusCode;
  }
}

export const getChatHistoryLimit = (): number => {
  const raw = Number.parseInt(process.env.CHAT_HISTORY_LIMIT || "", 10);
  if (!Number.isFinite(raw) || raw < 2) {
    return DEFAULT_HISTORY_LIMIT;
  }
  return Math.min(raw, MAX_HISTORY_LIMIT);
};

const loadConversationHistory = async (
  userId: string,
  conversationId: string,
  limit: number
): Promise<ChatHistoryMessage[]> => {
  const result = await query<ChatHistoryMessage>(
    `SELECT id, role, content, created_at
     FROM chat_messages
     WHERE conversation_id = $1 AND user_id = $2
     ORDER BY created_at DESC,
              CASE WHEN role = 'assistant' THEN 1 ELSE 0 END DESC
     LIMIT $3`,
    [conversationId, userId, limit]
  );

  if (result.rows.length === 0) {
    throw new ChatError("Conversation not found.", 404);
  }

  return result.rows.reverse();
};

const resolveSingleScopedDocumentId = async (
  userId: string,
  documentIds?: string[]
): Promise<string | null> => {
  if (!documentIds || documentIds.length !== 1) {
    return null;
  }

  const result = await query<{ id: string }>(
    `SELECT id
     FROM documents
     WHERE id = $1 AND user_id = $2 AND status = 'completed'`,
    [documentIds[0], userId]
  );

  return result.rows[0]?.id ?? null;
};

const saveChatTurn = async (params: {
  userId: string;
  documentId: string | null;
  conversationId: string;
  question: string;
  answer: string;
  citations: SourceCitation[];
}): Promise<void> => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query(
      `INSERT INTO chat_messages (user_id, document_id, conversation_id, role, content, citations, created_at)
       VALUES ($1, $2, $3, 'user', $4, '[]'::jsonb, clock_timestamp())`,
      [params.userId, params.documentId, params.conversationId, params.question]
    );

    await client.query(
      `INSERT INTO chat_messages (user_id, document_id, conversation_id, role, content, citations, created_at)
       VALUES ($1, $2, $3, 'assistant', $4, $5::jsonb, clock_timestamp())`,
      [
        params.userId,
        params.documentId,
        params.conversationId,
        params.answer,
        JSON.stringify(params.citations),
      ]
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch((rollbackErr) => {
      console.error(
        "Failed to rollback chat persistence transaction:",
        rollbackErr instanceof Error ? rollbackErr.message : "Unknown error"
      );
    });

    console.error(
      "Failed to save chat messages:",
      error instanceof Error ? error.message : "Unknown error"
    );
    throw new ChatError("Failed to save conversation history.", 500);
  } finally {
    client.release();
  }
};

/**
 * Executes the full multi-turn RAG chat pipeline:
 * 1. Validates/loads conversation history owned by the user (or creates a new conversationId).
 * 2. Rephrases follow-up questions into standalone search queries when history exists.
 * 3. Retrieves fresh relevant chunks via Step 7 semantic search (user-isolated).
 * 4. Generates a grounded Gemini answer with verified source citations.
 * 5. Atomically persists user and assistant messages in `chat_messages`.
 */
export const processChatTurn = async (
  userId: string,
  input: ChatRequestInput
): Promise<ChatResponseData> => {
  const trimmedQuestion = input.question.trim();
  const historyLimit = getChatHistoryLimit();

  let conversationId: string;
  let history: ChatHistoryMessage[] = [];

  if (input.conversationId) {
    conversationId = input.conversationId;
    try {
      history = await loadConversationHistory(
        userId,
        conversationId,
        historyLimit
      );
    } catch (error) {
      if (error instanceof ChatError) {
        throw error;
      }
      console.error(
        "Failed to load conversation history:",
        error instanceof Error ? error.message : "Unknown error"
      );
      throw new ChatError("Failed to load conversation history.", 500);
    }
  } else {
    conversationId = crypto.randomUUID();
  }

  const standaloneQuestion =
    history.length > 0
      ? await rewriteQuestionForSearch(trimmedQuestion, history)
      : trimmedQuestion;

  const chunks = await searchRelevantChunks(userId, {
    question: standaloneQuestion,
    documentIds: input.documentIds,
    topK: input.topK,
  });

  const { answer, citations } = await generateGroundedAnswer({
    question: trimmedQuestion,
    standaloneQuestion,
    chunks,
    history,
  });

  let scopedDocumentId: string | null = null;
  try {
    scopedDocumentId = await resolveSingleScopedDocumentId(
      userId,
      input.documentIds
    );
  } catch (error) {
    console.error(
      "Failed to resolve scoped document for chat persistence:",
      error instanceof Error ? error.message : "Unknown error"
    );
    throw new ChatError("Failed to save conversation history.", 500);
  }

  await saveChatTurn({
    userId,
    documentId: scopedDocumentId,
    conversationId,
    question: trimmedQuestion,
    answer,
    citations,
  });

  return {
    conversationId,
    answer,
    citations,
  };
};
