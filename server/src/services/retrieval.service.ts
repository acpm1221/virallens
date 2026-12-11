import { query } from "../config/db";
import {
  RetrievalConfig,
  SearchChunkResult,
  SearchRequestInput,
  SearchResultRow,
} from "../types/search.types";
import { ChunkStorageError, formatPgVector } from "./chunk-storage.service";
import { generateQueryEmbedding } from "./query-embedding.service";

const DEFAULT_TOP_K = 5;
const DEFAULT_MAX_TOP_K = 10;
const DEFAULT_MIN_SIMILARITY = 0.55;

export class RetrievalError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = "RetrievalError";
    this.statusCode = statusCode;
  }
}

export const getRetrievalConfig = (): RetrievalConfig => {
  const rawMaxTopK = Number.parseInt(process.env.SEARCH_MAX_TOP_K || "", 10);
  const maxTopK =
    Number.isFinite(rawMaxTopK) && rawMaxTopK >= 1
      ? Math.min(rawMaxTopK, DEFAULT_MAX_TOP_K)
      : DEFAULT_MAX_TOP_K;

  const rawDefaultTopK = Number.parseInt(
    process.env.SEARCH_DEFAULT_TOP_K || "",
    10
  );
  const defaultTopK =
    Number.isFinite(rawDefaultTopK) && rawDefaultTopK >= 1
      ? Math.min(rawDefaultTopK, maxTopK)
      : Math.min(DEFAULT_TOP_K, maxTopK);

  const rawMinSim = Number.parseFloat(process.env.SEARCH_MIN_SIMILARITY || "");
  const minSimilarity =
    Number.isFinite(rawMinSim) && rawMinSim >= -1 && rawMinSim <= 1
      ? rawMinSim
      : DEFAULT_MIN_SIMILARITY;

  return {
    defaultTopK,
    maxTopK,
    minSimilarity,
  };
};

const filterOwnedCompletedDocumentIds = async (
  userId: string,
  documentIds: string[]
): Promise<string[]> => {
  const result = await query<{ id: string }>(
    `SELECT id
     FROM documents
     WHERE user_id = $1
       AND status = 'completed'
       AND id = ANY($2::uuid[])`,
    [userId, documentIds]
  );

  return result.rows.map((row) => row.id);
};

/**
 * Performs semantic vector search over `document_chunks` using pgvector cosine
 * distance (`<=>`), enforcing strict user ownership and `completed` status in SQL.
 */
export const searchRelevantChunks = async (
  userId: string,
  input: SearchRequestInput
): Promise<SearchChunkResult[]> => {
  const config = getRetrievalConfig();
  const requestedTopK = input.topK ?? config.defaultTopK;
  const safeTopK = Math.max(1, Math.min(requestedTopK, config.maxTopK));
  const maxCosineDistance = 1 - config.minSimilarity;

  const uniqueDocIds = input.documentIds
    ? Array.from(new Set(input.documentIds))
    : [];

  let scopedDocumentIds: string[] | null = null;

  try {
    if (uniqueDocIds.length > 0) {
      const ownedIds = await filterOwnedCompletedDocumentIds(
        userId,
        uniqueDocIds
      );

      // Return empty results without revealing whether any UUID belongs to another user.
      if (ownedIds.length === 0) {
        return [];
      }

      scopedDocumentIds = ownedIds;
    }
  } catch (error) {
    console.error(
      "Document ownership check failed during search:",
      error instanceof Error ? error.message : "Unknown error"
    );
    throw new RetrievalError("Failed to search document chunks.", 500);
  }

  const questionVector = await generateQueryEmbedding(input.question);

  let vectorLiteral: string;
  try {
    vectorLiteral = formatPgVector(questionVector);
  } catch (error) {
    if (error instanceof ChunkStorageError) {
      throw new RetrievalError(error.message, 502);
    }
    throw error;
  }

  // Fetch slightly above topK so exact duplicate chunk contents can be filtered cleanly.
  const fetchLimit = Math.min(safeTopK * 2, 20);

  try {
    const sql = scopedDocumentIds
      ? `SELECT
           dc.id AS chunk_id,
           dc.document_id,
           d.original_name AS document_name,
           dc.content,
           dc.page_number,
           (1 - (dc.embedding <=> $1::vector)) AS similarity
         FROM document_chunks dc
         INNER JOIN documents d ON d.id = dc.document_id
         WHERE d.user_id = $2
           AND d.status = 'completed'
           AND dc.embedding IS NOT NULL
           AND d.id = ANY($5::uuid[])
           AND (dc.embedding <=> $1::vector) <= $3
         ORDER BY dc.embedding <=> $1::vector ASC
         LIMIT $4`
      : `SELECT
           dc.id AS chunk_id,
           dc.document_id,
           d.original_name AS document_name,
           dc.content,
           dc.page_number,
           (1 - (dc.embedding <=> $1::vector)) AS similarity
         FROM document_chunks dc
         INNER JOIN documents d ON d.id = dc.document_id
         WHERE d.user_id = $2
           AND d.status = 'completed'
           AND dc.embedding IS NOT NULL
           AND (dc.embedding <=> $1::vector) <= $3
         ORDER BY dc.embedding <=> $1::vector ASC
         LIMIT $4`;

    const params: unknown[] = scopedDocumentIds
      ? [vectorLiteral, userId, maxCosineDistance, fetchLimit, scopedDocumentIds]
      : [vectorLiteral, userId, maxCosineDistance, fetchLimit];

    const result = await query<SearchResultRow>(sql, params);

    const seenContents = new Set<string>();
    const dedupedResults: SearchChunkResult[] = [];

    for (const row of result.rows) {
      const normalizedContent = row.content.trim();
      if (!normalizedContent || seenContents.has(normalizedContent)) {
        continue;
      }

      seenContents.add(normalizedContent);
      dedupedResults.push({
        chunkId: row.chunk_id,
        documentId: row.document_id,
        documentName: row.document_name,
        content: row.content,
        pageNumber: row.page_number,
        similarity: Number(Number(row.similarity).toFixed(4)),
      });

      if (dedupedResults.length >= safeTopK) {
        break;
      }
    }

    return dedupedResults;
  } catch (error) {
    console.error(
      "pgvector similarity search failed:",
      error instanceof Error ? error.message : "Unknown error"
    );
    throw new RetrievalError("Failed to search document chunks.", 500);
  }
};
