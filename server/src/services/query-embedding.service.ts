import {
  EmbeddingError,
  embedTexts,
  getEmbeddingConfig,
} from "./embedding.service";

export class QueryEmbeddingError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "QueryEmbeddingError";
    this.statusCode = statusCode;
  }
}

/**
 * Generates and validates an L2-normalized query embedding for a natural-language
 * question using the same Gemini embedding model and dimension as document chunks.
 */
export const generateQueryEmbedding = async (
  question: string
): Promise<number[]> => {
  const cleanedQuestion = question.trim();

  if (!cleanedQuestion) {
    throw new QueryEmbeddingError("Search question cannot be empty.", 400);
  }

  try {
    const [vector] = await embedTexts([cleanedQuestion], "RETRIEVAL_QUERY");
    const { dimensions } = getEmbeddingConfig();

    if (!Array.isArray(vector) || vector.length !== dimensions) {
      throw new QueryEmbeddingError(
        `Invalid query embedding dimension: expected ${dimensions}, received ${vector?.length ?? 0}.`,
        502
      );
    }

    return vector;
  } catch (error) {
    if (error instanceof QueryEmbeddingError) {
      throw error;
    }

    if (error instanceof EmbeddingError) {
      throw new QueryEmbeddingError(error.message, error.statusCode);
    }

    console.error(
      "Query embedding failed:",
      error instanceof Error ? error.message : "Unknown error"
    );
    throw new QueryEmbeddingError(
      "Failed to process search query embedding.",
      503
    );
  }
};
