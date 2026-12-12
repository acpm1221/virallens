import { Response } from "express";
import { ChatGenerationError } from "../services/chat-generation.service";
import {
  ChatError,
  deleteAllUserConversations,
  deleteUserConversation,
  getUserConversationMessages,
  listUserConversations,
  processChatTurn,
  setConversationPinned,
} from "../services/chat.service";
import { QueryEmbeddingError } from "../services/query-embedding.service";
import { RetrievalError } from "../services/retrieval.service";
import { AuthenticatedRequest } from "../types/auth.types";
import {
  chatRequestSchema,
  conversationIdParamSchema,
  pinConversationBodySchema,
} from "../validators/chat.validator";

/**
 * POST /api/chat
 * Executes grounded multi-turn RAG chat over the authenticated user's documents.
 */
export const chatHandler = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({
      success: false,
      message: "Unauthorized",
    });
    return;
  }

  const parsed = chatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "body",
        message: issue.message,
      })),
    });
    return;
  }

  const abortController = new AbortController();
  const handleClose = () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  };
  res.on("close", handleClose);

  try {
    const data = await processChatTurn(
      req.user.id,
      parsed.data,
      abortController.signal
    );

    if (abortController.signal.aborted || res.writableEnded) {
      return;
    }

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    if (abortController.signal.aborted || res.writableEnded) {
      return;
    }

    if (
      error instanceof ChatError ||
      error instanceof ChatGenerationError ||
      error instanceof QueryEmbeddingError ||
      error instanceof RetrievalError
    ) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
      return;
    }

    console.error(
      "Chat controller error:",
      error instanceof Error ? error.message : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  } finally {
    res.off("close", handleClose);
  }
};

/**
 * GET /api/chat
 */
export const listConversationsHandler = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({ success: false, message: "Unauthorized" });
    return;
  }

  try {
    const conversations = await listUserConversations(req.user.id);
    res.status(200).json({
      success: true,
      data: { conversations },
    });
  } catch (error) {
    console.error(
      "List conversations error:",
      error instanceof Error ? error.message : "Unknown error"
    );
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

/**
 * GET /api/chat/:conversationId
 */
export const getConversationMessagesHandler = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({ success: false, message: "Unauthorized" });
    return;
  }

  const parsed = conversationIdParamSchema.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: parsed.error.issues[0]?.message || "Invalid conversation ID",
    });
    return;
  }

  try {
    const messages = await getUserConversationMessages(
      parsed.data.conversationId,
      req.user.id
    );
    res.status(200).json({
      success: true,
      data: {
        conversationId: parsed.data.conversationId,
        messages,
      },
    });
  } catch (error) {
    if (error instanceof ChatError) {
      res.status(error.statusCode).json({ success: false, message: error.message });
      return;
    }
    console.error(
      "Get conversation messages error:",
      error instanceof Error ? error.message : "Unknown error"
    );
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

/**
 * PATCH /api/chat/:conversationId/pin
 */
export const togglePinConversationHandler = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({ success: false, message: "Unauthorized" });
    return;
  }

  const parsedParams = conversationIdParamSchema.safeParse(req.params);
  if (!parsedParams.success) {
    res.status(400).json({
      success: false,
      message:
        parsedParams.error.issues[0]?.message || "Invalid conversation ID",
    });
    return;
  }

  const parsedBody = pinConversationBodySchema.safeParse(req.body);
  if (!parsedBody.success) {
    res.status(400).json({
      success: false,
      message:
        parsedBody.error.issues[0]?.message || "isPinned boolean is required",
    });
    return;
  }

  try {
    const data = await setConversationPinned(
      parsedParams.data.conversationId,
      req.user.id,
      parsedBody.data.isPinned
    );
    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    if (error instanceof ChatError) {
      res.status(error.statusCode).json({ success: false, message: error.message });
      return;
    }
    console.error(
      "Pin conversation error:",
      error instanceof Error ? error.message : "Unknown error"
    );
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

/**
 * DELETE /api/chat/:conversationId
 */
export const deleteConversationHandler = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({ success: false, message: "Unauthorized" });
    return;
  }

  const parsedParams = conversationIdParamSchema.safeParse(req.params);
  if (!parsedParams.success) {
    res.status(400).json({
      success: false,
      message:
        parsedParams.error.issues[0]?.message || "Invalid conversation ID",
    });
    return;
  }

  try {
    await deleteUserConversation(parsedParams.data.conversationId, req.user.id);
    res.status(200).json({
      success: true,
      message: "Conversation deleted successfully.",
    });
  } catch (error) {
    if (error instanceof ChatError) {
      res.status(error.statusCode).json({ success: false, message: error.message });
      return;
    }
    console.error(
      "Delete conversation error:",
      error instanceof Error ? error.message : "Unknown error"
    );
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

/**
 * DELETE /api/chat
 */
export const clearChatHistoryHandler = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({ success: false, message: "Unauthorized" });
    return;
  }

  try {
    await deleteAllUserConversations(req.user.id);
    res.status(200).json({
      success: true,
      message: "All chat history deleted successfully.",
    });
  } catch (error) {
    console.error(
      "Clear chat history error:",
      error instanceof Error ? error.message : "Unknown error"
    );
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};
