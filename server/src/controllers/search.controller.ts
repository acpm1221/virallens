import { Response } from "express";
import { QueryEmbeddingError } from "../services/query-embedding.service";
import {
  RetrievalError,
  searchRelevantChunks,
} from "../services/retrieval.service";
import { AuthenticatedRequest } from "../types/auth.types";
import { searchRequestSchema } from "../validators/search.validator";

/**
 * POST /api/search
 * Performs authenticated semantic search across the user's processed documents.
 */
export const searchDocumentsHandler = async (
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

  const parsed = searchRequestSchema.safeParse(req.body);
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
    const results = await searchRelevantChunks(req.user.id, parsed.data);

    const message =
      results.length > 0
        ? "Relevant document chunks retrieved successfully"
        : "No relevant document chunks found for your query";

    res.status(200).json({
      success: true,
      message,
      data: {
        results,
        totalResults: results.length,
      },
    });
  } catch (error) {
    if (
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
      "Search controller error:",
      error instanceof Error ? error.message : "Unknown error"
    );
    res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};
