import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { pool, query } from "../config/db";
import { UPLOAD_DIR } from "../middleware/upload.middleware";
import {
  ChatHistoryMessage,
  ChatRequestInput,
  ChatResponseData,
  ChatRole,
  ConversationSummary,
  SourceCitation,
  StoredChatMessage,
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
  limit: number,
  beforeCreatedAt?: Date
): Promise<ChatHistoryMessage[]> => {
  const result = beforeCreatedAt
    ? await query<ChatHistoryMessage>(
        `SELECT id, role, content, created_at
         FROM chat_messages
         WHERE conversation_id = $1 AND user_id = $2 AND created_at < $3
         ORDER BY created_at DESC,
                  CASE WHEN role = 'assistant' THEN 1 ELSE 0 END DESC
         LIMIT $4`,
        [conversationId, userId, beforeCreatedAt, limit]
      )
    : await query<ChatHistoryMessage>(
        `SELECT id, role, content, created_at
         FROM chat_messages
         WHERE conversation_id = $1 AND user_id = $2
         ORDER BY created_at DESC,
                  CASE WHEN role = 'assistant' THEN 1 ELSE 0 END DESC
         LIMIT $3`,
        [conversationId, userId, limit]
      );

  if (!beforeCreatedAt && result.rows.length === 0) {
    throw new ChatError("Conversation not found.", 404);
  }

  return result.rows.reverse();
};

const resolveEditTarget = async (
  userId: string,
  conversationId: string,
  messageId: string
): Promise<{ createdAt: Date; preservePinned: boolean }> => {
  const targetResult = await query<{ created_at: Date }>(
    `SELECT created_at
     FROM chat_messages
     WHERE id = $1 AND conversation_id = $2 AND user_id = $3 AND role = 'user'`,
    [messageId, conversationId, userId]
  );

  if (targetResult.rows.length === 0) {
    throw new ChatError("Message not found in this conversation.", 404);
  }

  const pinnedResult = await query<{ is_pinned: boolean }>(
    `SELECT COALESCE(BOOL_OR(is_pinned), false) AS is_pinned
     FROM chat_messages
     WHERE conversation_id = $1 AND user_id = $2`,
    [conversationId, userId]
  );

  return {
    createdAt: targetResult.rows[0].created_at,
    preservePinned: Boolean(pinnedResult.rows[0]?.is_pinned),
  };
};

const resolveScopedDocumentIds = async (
  userId: string,
  documentIds?: string[]
): Promise<string[]> => {
  if (!documentIds || documentIds.length === 0) {
    return [];
  }

  const uniqueIds = Array.from(new Set(documentIds));
  const result = await query<{ id: string }>(
    `SELECT id
     FROM documents
     WHERE id = ANY($1::uuid[]) AND user_id = $2 AND status = 'completed'`,
    [uniqueIds, userId]
  );

  return result.rows.map((row) => row.id);
};

const safeDeleteStoredFile = async (filename: string): Promise<void> => {
  try {
    await fs.unlink(path.join(UPLOAD_DIR, filename));
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") {
      console.error(
        `Failed to delete stored document file ${filename}:`,
        error instanceof Error ? error.message : "Unknown error"
      );
    }
  }
};

const saveChatTurn = async (params: {
  userId: string;
  documentId: string | null;
  documentIds: string[];
  conversationId: string;
  question: string;
  answer: string;
  citations: SourceCitation[];
  truncateFromCreatedAt?: Date;
  isPinned?: boolean;
}): Promise<{
  userMessageId: string;
  assistantMessageId: string;
  userCreatedAt: Date;
}> => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    if (params.truncateFromCreatedAt) {
      await client.query(
        `DELETE FROM chat_messages
         WHERE conversation_id = $1 AND user_id = $2 AND created_at >= $3`,
        [params.conversationId, params.userId, params.truncateFromCreatedAt]
      );
    }

    const pinned = Boolean(params.isPinned);

    const userInsert = await client.query<{ id: string; created_at: Date }>(
      `INSERT INTO chat_messages (user_id, document_id, document_ids, conversation_id, role, content, citations, is_pinned, created_at)
       VALUES ($1, $2, $3::uuid[], $4, 'user', $5, '[]'::jsonb, $6, clock_timestamp())
       RETURNING id, created_at`,
      [
        params.userId,
        params.documentId,
        params.documentIds,
        params.conversationId,
        params.question,
        pinned,
      ]
    );

    const assistantInsert = await client.query<{ id: string }>(
      `INSERT INTO chat_messages (user_id, document_id, document_ids, conversation_id, role, content, citations, is_pinned, created_at)
       VALUES ($1, $2, $3::uuid[], $4, 'assistant', $5, $6::jsonb, $7, clock_timestamp())
       RETURNING id`,
      [
        params.userId,
        params.documentId,
        params.documentIds,
        params.conversationId,
        params.answer,
        JSON.stringify(params.citations),
        pinned,
      ]
    );

    await client.query("COMMIT");

    return {
      userMessageId: userInsert.rows[0].id,
      assistantMessageId: assistantInsert.rows[0].id,
      userCreatedAt: userInsert.rows[0].created_at,
    };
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

const assertNotAborted = (abortSignal?: AbortSignal): void => {
  if (abortSignal?.aborted) {
    throw new ChatError("Request cancelled.", 499);
  }
};

const ensureChatDocumentRequirement = async (
  userId: string,
  input: ChatRequestInput
): Promise<void> => {
  if (!input.conversationId) {
    const requestedDocIds = input.documentIds ?? [];
    if (requestedDocIds.length === 0) {
      throw new ChatError(
        "Please upload or select at least one document before starting a chat.",
        400
      );
    }

    const scopedCheck = await query<{ exists: number }>(
      `SELECT 1 AS exists
       FROM documents
       WHERE user_id = $1 AND status = 'completed' AND id = ANY($2::uuid[])
       LIMIT 1`,
      [userId, requestedDocIds]
    );

    if (scopedCheck.rows.length === 0) {
      throw new ChatError(
        "Please upload or select at least one ready document before starting a chat.",
        400
      );
    }
    return;
  }

  const result = await query<{ exists: number }>(
    `SELECT 1 AS exists
     FROM documents
     WHERE user_id = $1 AND status = 'completed'
     LIMIT 1`,
    [userId]
  );

  if (result.rows.length === 0) {
    throw new ChatError(
      "Please upload at least one document before starting a chat.",
      400
    );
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
  input: ChatRequestInput,
  abortSignal?: AbortSignal
): Promise<ChatResponseData> => {
  assertNotAborted(abortSignal);
  await ensureChatDocumentRequirement(userId, input);
  assertNotAborted(abortSignal);

  const trimmedQuestion = input.question.trim();
  const historyLimit = getChatHistoryLimit();

  let conversationId: string;
  let history: ChatHistoryMessage[] = [];
  let truncateFromCreatedAt: Date | undefined;
  let preservePinned = false;

  if (input.editFromMessageId && !input.conversationId) {
    throw new ChatError(
      "conversationId is required when editing a message.",
      400
    );
  }

  if (input.conversationId) {
    conversationId = input.conversationId;
    try {
      if (input.editFromMessageId) {
        const target = await resolveEditTarget(
          userId,
          conversationId,
          input.editFromMessageId
        );
        truncateFromCreatedAt = target.createdAt;
        preservePinned = target.preservePinned;
        history = await loadConversationHistory(
          userId,
          conversationId,
          historyLimit,
          target.createdAt
        );
      } else {
        history = await loadConversationHistory(
          userId,
          conversationId,
          historyLimit
        );
      }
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

  assertNotAborted(abortSignal);

  const rewrittenQuestion =
    history.length > 0
      ? await rewriteQuestionForSearch(trimmedQuestion, history, abortSignal)
      : trimmedQuestion;

  assertNotAborted(abortSignal);

  // Preserve original numeric/question identifiers even if the rewriter paraphrases them.
  const hasDigits = /\d/.test(trimmedQuestion);
  const standaloneQuestion =
    hasDigits && rewrittenQuestion !== trimmedQuestion
      ? `${trimmedQuestion} ${rewrittenQuestion}`
      : rewrittenQuestion;

  const chunks = await searchRelevantChunks(userId, {
    question: standaloneQuestion,
    documentIds: input.documentIds,
    topK: input.topK,
    expandNeighbors: true,
    maxContextChunks: 12,
  });

  assertNotAborted(abortSignal);

  const { answer, citations } = await generateGroundedAnswer({
    question: trimmedQuestion,
    standaloneQuestion,
    chunks,
    history,
    abortSignal,
  });

  assertNotAborted(abortSignal);

  let scopedDocumentIds: string[] = [];
  try {
    scopedDocumentIds = await resolveScopedDocumentIds(
      userId,
      input.documentIds
    );
  } catch (error) {
    console.error(
      "Failed to resolve scoped documents for chat persistence:",
      error instanceof Error ? error.message : "Unknown error"
    );
    throw new ChatError("Failed to save conversation history.", 500);
  }

  const scopedDocumentId =
    scopedDocumentIds.length === 1 ? scopedDocumentIds[0] : null;

  assertNotAborted(abortSignal);

  const { userMessageId, assistantMessageId, userCreatedAt } =
    await saveChatTurn({
      userId,
      documentId: scopedDocumentId,
      documentIds: scopedDocumentIds,
      conversationId,
      question: trimmedQuestion,
      answer,
      citations,
      truncateFromCreatedAt,
      isPinned: preservePinned,
    });

  return {
    conversationId,
    userMessageId,
    assistantMessageId,
    userCreatedAt,
    answer,
    citations,
  };
};

interface ConversationSummaryRow {
  conversation_id: string;
  first_message: string | null;
  last_message_at: Date;
  message_count: number;
  is_pinned: boolean;
  doc_names: string[] | null;
}

interface StoredMessageRow {
  id: string;
  role: ChatRole;
  content: string;
  citations: SourceCitation[] | null;
  created_at: Date;
}

const formatConversationTitle = (
  docNames: string[] | null,
  firstMessage: string | null
): string => {
  const cleanDocs = (docNames ?? [])
    .map((name) => name.trim())
    .filter(Boolean);

  let rawTitle: string;
  if (cleanDocs.length === 1) {
    rawTitle = cleanDocs[0];
  } else if (cleanDocs.length === 2) {
    rawTitle = `${cleanDocs[0]}, ${cleanDocs[1]}`;
  } else if (cleanDocs.length > 2) {
    rawTitle = `${cleanDocs[0]}, ${cleanDocs[1]} +${cleanDocs.length - 2} more`;
  } else {
    rawTitle = firstMessage?.trim() || "New Conversation";
  }

  return rawTitle.length > 80 ? `${rawTitle.slice(0, 77)}...` : rawTitle;
};

/**
 * Lists all conversations belonging to the authenticated user, ordered with
 * most recent conversations first and titled from the uploaded/analyzed documents.
 */
export const listUserConversations = async (
  userId: string
): Promise<ConversationSummary[]> => {
  const result = await query<ConversationSummaryRow>(
    `WITH conv_base AS (
       SELECT
         conversation_id,
         (ARRAY_AGG(content ORDER BY created_at ASC, CASE WHEN role = 'user' THEN 0 ELSE 1 END ASC))[1] AS first_message,
         MAX(created_at) AS last_message_at,
         COUNT(*)::int AS message_count,
         BOOL_OR(is_pinned) AS is_pinned
       FROM chat_messages
       WHERE user_id = $1
       GROUP BY conversation_id
     ),
     conv_docs AS (
       SELECT DISTINCT
         cm.conversation_id,
         doc_ref.doc_id
       FROM chat_messages cm
       CROSS JOIN LATERAL (
         SELECT cm.document_id AS doc_id WHERE cm.document_id IS NOT NULL
         UNION
         SELECT UNNEST(cm.document_ids) AS doc_id
         UNION
         SELECT (cit->>'documentId')::uuid AS doc_id
         FROM jsonb_array_elements(COALESCE(cm.citations, '[]'::jsonb)) AS cit
         WHERE COALESCE(cit->>'documentId', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       ) AS doc_ref
       WHERE cm.user_id = $1
     ),
     conv_doc_names AS (
       SELECT
         cd.conversation_id,
         ARRAY_AGG(d.original_name ORDER BY d.created_at ASC, d.original_name ASC) AS doc_names
       FROM conv_docs cd
       INNER JOIN documents d ON d.id = cd.doc_id AND d.user_id = $1
       GROUP BY cd.conversation_id
     )
     SELECT
       cb.conversation_id,
       cb.first_message,
       cb.last_message_at,
       cb.message_count,
       cb.is_pinned,
       COALESCE(cdn.doc_names, '{}'::text[]) AS doc_names
     FROM conv_base cb
     LEFT JOIN conv_doc_names cdn ON cdn.conversation_id = cb.conversation_id
     ORDER BY cb.last_message_at DESC`,
    [userId]
  );

  return result.rows.map((row) => ({
    conversationId: row.conversation_id,
    title: formatConversationTitle(row.doc_names, row.first_message),
    lastMessageAt: row.last_message_at,
    messageCount: Number(row.message_count),
    isPinned: Boolean(row.is_pinned),
  }));
};

/**
 * Pins or unpins a conversation owned by the authenticated user.
 */
export const setConversationPinned = async (
  conversationId: string,
  userId: string,
  isPinned: boolean
): Promise<{ conversationId: string; isPinned: boolean }> => {
  const result = await query<{ id: string }>(
    `UPDATE chat_messages
     SET is_pinned = $1
     WHERE conversation_id = $2 AND user_id = $3
     RETURNING id`,
    [isPinned, conversationId, userId]
  );

  if (result.rows.length === 0) {
    throw new ChatError("Conversation not found.", 404);
  }

  return {
    conversationId,
    isPinned,
  };
};

/**
 * Deletes a single conversation owned by the authenticated user and also removes
 * any user-owned documents (chunks, DB rows, and disk files) linked to that chat
 * that are not referenced by remaining conversations.
 */
export const deleteUserConversation = async (
  conversationId: string,
  userId: string
): Promise<void> => {
  const client = await pool.connect();
  let filenamesToDelete: string[] = [];

  try {
    await client.query("BEGIN");

    const linkedDocsRes = await client.query<{ doc_id: string }>(
      `SELECT DISTINCT doc_ref.doc_id
       FROM chat_messages cm
       CROSS JOIN LATERAL (
         SELECT cm.document_id AS doc_id WHERE cm.document_id IS NOT NULL
         UNION
         SELECT UNNEST(cm.document_ids) AS doc_id
         UNION
         SELECT (cit->>'documentId')::uuid AS doc_id
         FROM jsonb_array_elements(COALESCE(cm.citations, '[]'::jsonb)) AS cit
         WHERE COALESCE(cit->>'documentId', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       ) AS doc_ref
       WHERE cm.conversation_id = $1 AND cm.user_id = $2`,
      [conversationId, userId]
    );

    const linkedDocIds = linkedDocsRes.rows.map((r) => r.doc_id);

    const deletedChatRes = await client.query<{ id: string }>(
      `DELETE FROM chat_messages
       WHERE conversation_id = $1 AND user_id = $2
       RETURNING id`,
      [conversationId, userId]
    );

    if (deletedChatRes.rows.length === 0) {
      throw new ChatError("Conversation not found.", 404);
    }

    if (linkedDocIds.length > 0) {
      const stillReferencedRes = await client.query<{ doc_id: string }>(
        `SELECT DISTINCT doc_ref.doc_id
         FROM chat_messages cm
         CROSS JOIN LATERAL (
           SELECT cm.document_id AS doc_id WHERE cm.document_id IS NOT NULL
           UNION
           SELECT UNNEST(cm.document_ids) AS doc_id
           UNION
           SELECT (cit->>'documentId')::uuid AS doc_id
           FROM jsonb_array_elements(COALESCE(cm.citations, '[]'::jsonb)) AS cit
           WHERE COALESCE(cit->>'documentId', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         ) AS doc_ref
         WHERE cm.user_id = $1 AND doc_ref.doc_id = ANY($2::uuid[])`,
        [userId, linkedDocIds]
      );

      const stillReferenced = new Set(
        stillReferencedRes.rows.map((r) => r.doc_id)
      );
      const docIdsToDelete = linkedDocIds.filter(
        (id) => !stillReferenced.has(id)
      );

      if (docIdsToDelete.length > 0) {
        const docsToDeleteRes = await client.query<{
          id: string;
          filename: string;
        }>(
          `SELECT id, filename
           FROM documents
           WHERE id = ANY($1::uuid[]) AND user_id = $2
           FOR UPDATE`,
          [docIdsToDelete, userId]
        );

        const confirmedIds = docsToDeleteRes.rows.map((r) => r.id);
        filenamesToDelete = docsToDeleteRes.rows.map((r) => r.filename);

        if (confirmedIds.length > 0) {
          await client.query(
            `DELETE FROM document_chunks WHERE document_id = ANY($1::uuid[])`,
            [confirmedIds]
          );
          await client.query(
            `DELETE FROM documents WHERE id = ANY($1::uuid[]) AND user_id = $2`,
            [confirmedIds, userId]
          );
        }
      }
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  for (const filename of filenamesToDelete) {
    await safeDeleteStoredFile(filename);
  }
};

/**
 * Deletes all chat history belonging to the authenticated user and removes
 * all documents (chunks, DB rows, and disk files) associated with those chats.
 */
export const deleteAllUserConversations = async (
  userId: string
): Promise<{ deletedCount: number }> => {
  const client = await pool.connect();
  let filenamesToDelete: string[] = [];
  let deletedCount = 0;

  try {
    await client.query("BEGIN");

    const linkedDocsRes = await client.query<{ doc_id: string }>(
      `SELECT DISTINCT doc_ref.doc_id
       FROM chat_messages cm
       CROSS JOIN LATERAL (
         SELECT cm.document_id AS doc_id WHERE cm.document_id IS NOT NULL
         UNION
         SELECT UNNEST(cm.document_ids) AS doc_id
         UNION
         SELECT (cit->>'documentId')::uuid AS doc_id
         FROM jsonb_array_elements(COALESCE(cm.citations, '[]'::jsonb)) AS cit
         WHERE COALESCE(cit->>'documentId', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       ) AS doc_ref
       WHERE cm.user_id = $1`,
      [userId]
    );

    const linkedDocIds = linkedDocsRes.rows.map((r) => r.doc_id);

    const deletedChatRes = await client.query(
      `DELETE FROM chat_messages
       WHERE user_id = $1`,
      [userId]
    );
    deletedCount = deletedChatRes.rowCount ?? 0;

    if (linkedDocIds.length > 0) {
      const docsToDeleteRes = await client.query<{
        id: string;
        filename: string;
      }>(
        `SELECT id, filename
         FROM documents
         WHERE id = ANY($1::uuid[]) AND user_id = $2
         FOR UPDATE`,
        [linkedDocIds, userId]
      );

      const confirmedIds = docsToDeleteRes.rows.map((r) => r.id);
      filenamesToDelete = docsToDeleteRes.rows.map((r) => r.filename);

      if (confirmedIds.length > 0) {
        await client.query(
          `DELETE FROM document_chunks WHERE document_id = ANY($1::uuid[])`,
          [confirmedIds]
        );
        await client.query(
          `DELETE FROM documents WHERE id = ANY($1::uuid[]) AND user_id = $2`,
          [confirmedIds, userId]
        );
      }
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  for (const filename of filenamesToDelete) {
    await safeDeleteStoredFile(filename);
  }

  return {
    deletedCount,
  };
};

/**
 * Loads all messages and citations for a conversation owned by the user.
 */
export const getUserConversationMessages = async (
  conversationId: string,
  userId: string
): Promise<StoredChatMessage[]> => {
  const result = await query<StoredMessageRow>(
    `SELECT id, role, content, citations, created_at
     FROM chat_messages
     WHERE conversation_id = $1 AND user_id = $2
     ORDER BY created_at ASC, CASE WHEN role = 'user' THEN 0 ELSE 1 END ASC`,
    [conversationId, userId]
  );

  if (result.rows.length === 0) {
    throw new ChatError("Conversation not found.", 404);
  }

  return result.rows.map((row) => ({
    id: row.id,
    role: row.role,
    content: row.content,
    citations: Array.isArray(row.citations) ? row.citations : [],
    createdAt: row.created_at,
  }));
};
