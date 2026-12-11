import { GoogleGenAI } from "@google/genai";
import { DocumentChunkRecord } from "../types/chunk.types";
import { EmbeddedChunk, EmbeddingConfig } from "../types/embedding.types";

const DEFAULT_EMBEDDING_MODEL = "gemini-embedding-001";
const DEFAULT_EMBEDDING_DIMENSIONS = 768;
const DEFAULT_BATCH_SIZE = 20;
const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_RETRY_DELAY_MS = 1000;

export class EmbeddingError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = "EmbeddingError";
    this.statusCode = statusCode;
  }
}

export const getEmbeddingConfig = (): EmbeddingConfig => {
  const model =
    process.env.GEMINI_EMBEDDING_MODEL?.trim() || DEFAULT_EMBEDDING_MODEL;

  const rawDimensions = process.env.GEMINI_EMBEDDING_DIMENSIONS;
  const parsedDimensions = rawDimensions
    ? Number.parseInt(rawDimensions, 10)
    : DEFAULT_EMBEDDING_DIMENSIONS;

  const dimensions =
    Number.isFinite(parsedDimensions) && parsedDimensions > 0
      ? parsedDimensions
      : DEFAULT_EMBEDDING_DIMENSIONS;

  return {
    model,
    dimensions,
    batchSize: DEFAULT_BATCH_SIZE,
    maxRetries: DEFAULT_MAX_RETRIES,
    retryDelayMs: DEFAULT_RETRY_DELAY_MS,
  };
};

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | null = null;

const getGeminiClient = (): GoogleGenAI => {
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey || apiKey === "YOUR_GEMINI_API_KEY") {
    throw new EmbeddingError(
      "GEMINI_API_KEY is not configured. Please set a valid API key in environment variables.",
      500
    );
  }

  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({ apiKey });
    cachedApiKey = apiKey;
  }

  return cachedClient;
};

/**
 * L2-normalizes a vector so cosine similarity works accurately when using
 * Matryoshka dimensions (e.g., 768) on gemini-embedding-001.
 */
export const normalizeVector = (values: number[]): number[] => {
  if (values.length === 0) {
    throw new EmbeddingError("Received an empty embedding vector.", 502);
  }

  let sumSquares = 0;
  for (const value of values) {
    if (!Number.isFinite(value)) {
      throw new EmbeddingError(
        "Received non-numeric value in embedding vector.",
        502
      );
    }
    sumSquares += value * value;
  }

  const norm = Math.sqrt(sumSquares);
  if (norm === 0) {
    throw new EmbeddingError(
      "Received a zero-norm embedding vector from Gemini.",
      502
    );
  }

  return values.map((value) => value / norm);
};

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

const extractStatusCode = (error: unknown): number | undefined => {
  if (typeof error === "object" && error !== null && "status" in error) {
    const status = (error as { status?: unknown }).status;
    if (typeof status === "number") {
      return status;
    }
  }
  return undefined;
};

const isRetryableGeminiError = (error: unknown): boolean => {
  const status = extractStatusCode(error);
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }

  const message =
    error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();

  return (
    message.includes("429") ||
    message.includes("rate limit") ||
    message.includes("resource_exhausted") ||
    message.includes("quota") ||
    message.includes("503") ||
    message.includes("unavailable") ||
    message.includes("timeout") ||
    message.includes("econnreset") ||
    message.includes("etimedout")
  );
};

const mapGeminiApiError = (error: unknown): EmbeddingError => {
  if (error instanceof EmbeddingError) {
    return error;
  }

  const status = extractStatusCode(error);
  const message =
    error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();

  if (status === 401 || status === 403 || message.includes("api key")) {
    return new EmbeddingError(
      "Gemini embedding service authentication failed.",
      502
    );
  }

  if (status === 429 || message.includes("rate limit") || message.includes("quota") || message.includes("resource_exhausted")) {
    return new EmbeddingError(
      "Embedding service rate limit reached. Please retry shortly.",
      503
    );
  }

  return new EmbeddingError(
    "Failed to generate document embeddings. Please try again.",
    503
  );
};

const embedBatchWithRetry = async (
  ai: GoogleGenAI,
  texts: string[],
  config: EmbeddingConfig
): Promise<number[][]> => {
  let attempt = 0;

  while (true) {
    try {
      const response = await ai.models.embedContent({
        model: config.model,
        contents: texts,
        config: {
          outputDimensionality: config.dimensions,
          taskType: "RETRIEVAL_DOCUMENT",
        },
      });

      const embeddings = response.embeddings;
      if (!embeddings || embeddings.length !== texts.length) {
        throw new EmbeddingError(
          `Embedding count mismatch: expected ${texts.length}, received ${embeddings?.length ?? 0}.`,
          502
        );
      }

      return embeddings.map((item) => {
        const values = item.values;
        if (!Array.isArray(values) || values.length !== config.dimensions) {
          throw new EmbeddingError(
            `Embedding dimension mismatch: expected ${config.dimensions}, received ${values?.length ?? 0}.`,
            502
          );
        }
        return normalizeVector(values);
      });
    } catch (error) {
      attempt++;
      if (attempt <= config.maxRetries && isRetryableGeminiError(error)) {
        const delayMs = config.retryDelayMs * Math.pow(2, attempt - 1);
        console.warn(
          `Gemini embedding attempt ${attempt} failed with transient error; retrying in ${delayMs}ms...`
        );
        await sleep(delayMs);
        continue;
      }

      console.error(
        "Gemini embedding request failed:",
        error instanceof Error ? error.message : "Unknown error"
      );
      throw mapGeminiApiError(error);
    }
  }
};

/**
 * Generates L2-normalized Gemini embeddings for an array of document chunks
 * in controlled batches. Fails cleanly if any batch fails or dimensions mismatch.
 */
export const generateChunkEmbeddings = async (
  chunks: DocumentChunkRecord[]
): Promise<EmbeddedChunk[]> => {
  if (chunks.length === 0) {
    return [];
  }

  for (const chunk of chunks) {
    if (!chunk.content || !chunk.content.trim()) {
      throw new EmbeddingError(
        `Cannot generate embedding for empty chunk at index ${chunk.chunkIndex}.`,
        400
      );
    }
  }

  const ai = getGeminiClient();
  const config = getEmbeddingConfig();
  const embeddedChunks: EmbeddedChunk[] = [];

  for (let i = 0; i < chunks.length; i += config.batchSize) {
    const batch = chunks.slice(i, i + config.batchSize);
    const texts = batch.map((chunk) => chunk.content);
    const vectors = await embedBatchWithRetry(ai, texts, config);

    for (let j = 0; j < batch.length; j++) {
      embeddedChunks.push({
        ...batch[j],
        embedding: vectors[j],
      });
    }
  }

  return embeddedChunks;
};
