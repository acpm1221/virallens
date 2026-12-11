import { Response } from "express";
import { ChatGenerationError } from "../services/chat-generation.service";
import { ChatError, processChatTurn } from "../services/chat.service";
import { QueryEmbeddingError } from "../services/query-embedding.service";
import { RetrievalError } from "../services/retrieval.service";
import { AuthenticatedRequest } from "../types/auth.types";
import { chatRequestSchema } from "../validators/chat.validator";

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

  try {
    const data = await processChatTurn(req.user.id, parsed.data);

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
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
  }
};
