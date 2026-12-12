import { query } from "../config/db";
import {
  RetrievalConfig,
  SearchChunkResult,
  SearchRequestInput,
  SearchResultRow,
} from "../types/search.types";
import { ChunkStorageError, formatPgVector } from "./chunk-storage.service";
import { generateQueryEmbedding } from "./query-embedding.service";

const DEFAULT_TOP_K = 8;
const DEFAULT_MAX_TOP_K = 10;
const DEFAULT_MIN_SIMILARITY = 0.35;

export class RetrievalError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = "RetrievalError";
    this.statusCode = statusCode;
  }
}

interface InternalChunkRow extends SearchResultRow {
  chunk_index: number;
}

export interface ExtendedSearchOptions extends SearchRequestInput {
  expandNeighbors?: boolean;
  maxContextChunks?: number;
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

const extractNumberIdentifiers = (question: string): string[] => {
  const matches = new Set<string>();

  const labeledRegex =
    /(?:\bq(?:uestion)?\s*(?:no\.?|number|#)?|\bno\.?|\bnumber|\bitem|\bpart|\bsection|\bsec\.?|\bchapter|\bpage|\bp\.?)\s*[:.#-]?\s*(\d{1,5})\b|\bq(\d{1,5})\b|#(\d{1,5})\b/gi;
  for (const match of question.matchAll(labeledRegex)) {
    const num = match[1] || match[2] || match[3];
    if (num) matches.add(num);
  }

  // Also match standalone short numeric queries like "78"
  const trimmed = question.trim();
  if (/^\d{1,5}$/.test(trimmed)) {
    matches.add(trimmed);
  }

  return Array.from(matches).slice(0, 4);
};

const isBroadSummaryQuery = (question: string): boolean => {
  return /\b(summar(?:y|ize|ies|ise)|summery|overview|brief|gist|outline|topics?|contents?|what is (?:this|the) (?:doc|document|file|pdf|notes?) about|write (?:some )?more|tell me more|explain (?:this|the) (?:doc|document|file|pdf|notes?)|saransh|kya hai isme|pura batao)\b/i.test(
    question
  );
};

const extractKeywordTerms = (question: string): string[] => {
  const stopwords = new Set([
    "what",
    "which",
    "where",
    "when",
    "how",
    "why",
    "who",
    "are",
    "was",
    "were",
    "the",
    "and",
    "for",
    "with",
    "from",
    "that",
    "this",
    "about",
    "into",
    "your",
    "have",
    "does",
    "can",
    "you",
    "tell",
    "explain",
    "give",
    "find",
    "please",
    "number",
    "question",
    "document",
    "documents",
    "file",
    "files",
    "notes",
    "kya",
    "hai",
    "batao",
    "kaun",
    "konsa",
    "mein",
    "isme",
  ]);

  const rawTokens = question
    .toLowerCase()
    .replace(/[^a-z0-9_.-]+/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !stopwords.has(token));

  return Array.from(new Set(rawTokens)).slice(0, 8);
};

const runIdentifierSearch = async (
  userId: string,
  scopedDocumentIds: string[] | null,
  numbers: string[]
): Promise<InternalChunkRow[]> => {
  if (numbers.length === 0) return [];

  // Match labeled headers like Q78., Question 78, 78., 78) or bounded token 78
  const strictPatterns = numbers.map(
    (num) =>
      `(^|[^a-zA-Z0-9])(q\\.?\\s*${num}|question\\s*(?:no\\.?|number)?\\s*${num}|${num}[.):])([^0-9]|$)`
  );
  const fallbackPatterns = numbers.map((num) => `(^|[^0-9])${num}([^0-9]|$)`);

  const docFilter = scopedDocumentIds ? "AND d.id = ANY($4::uuid[])" : "";
  const sql = `
    SELECT
      dc.id AS chunk_id,
      dc.document_id,
      d.original_name AS document_name,
      dc.content,
      dc.page_number,
      dc.chunk_index,
      CASE
        WHEN dc.content ~* ANY($2::text[]) THEN 0.99
        ELSE 0.85
      END AS similarity
    FROM document_chunks dc
    INNER JOIN documents d ON d.id = dc.document_id
    WHERE d.user_id = $1
      AND d.status = 'completed'
      AND (dc.content ~* ANY($2::text[]) OR dc.content ~* ANY($3::text[]))
      ${docFilter}
    ORDER BY
      (dc.content ~* ANY($2::text[])) DESC,
      dc.chunk_index ASC
    LIMIT 10
  `;

  const params: unknown[] = scopedDocumentIds
    ? [userId, strictPatterns, fallbackPatterns, scopedDocumentIds]
    : [userId, strictPatterns, fallbackPatterns];

  const result = await query<InternalChunkRow>(sql, params);
  return result.rows;
};

const runFullTextSearch = async (
  userId: string,
  scopedDocumentIds: string[] | null,
  question: string,
  keywords: string[]
): Promise<InternalChunkRow[]> => {
  const searchTerms =
    keywords.length > 0 ? keywords.join(" ") : question.trim();
  if (!searchTerms) return [];

  const docFilter = scopedDocumentIds ? "AND d.id = ANY($3::uuid[])" : "";
  const sql = `
    SELECT
      dc.id AS chunk_id,
      dc.document_id,
      d.original_name AS document_name,
      dc.content,
      dc.page_number,
      dc.chunk_index,
      LEAST(
        0.95,
        0.5 + ts_rank_cd(to_tsvector('english', dc.content), plainto_tsquery('english', $1))
      ) AS similarity
    FROM document_chunks dc
    INNER JOIN documents d ON d.id = dc.document_id
    WHERE d.user_id = $2
      AND d.status = 'completed'
      AND to_tsvector('english', dc.content) @@ plainto_tsquery('english', $1)
      ${docFilter}
    ORDER BY ts_rank_cd(to_tsvector('english', dc.content), plainto_tsquery('english', $1)) DESC,
             dc.chunk_index ASC
    LIMIT 10
  `;

  const params: unknown[] = scopedDocumentIds
    ? [searchTerms, userId, scopedDocumentIds]
    : [searchTerms, userId];

  const result = await query<InternalChunkRow>(sql, params);
  return result.rows;
};

const runDistributedSummarySample = async (
  userId: string,
  scopedDocumentIds: string[] | null,
  sampleCount: number
): Promise<InternalChunkRow[]> => {
  const docFilter = scopedDocumentIds ? "AND d.id = ANY($3::uuid[])" : "";
  const sql = `
    WITH ordered AS (
      SELECT
        dc.id AS chunk_id,
        dc.document_id,
        d.original_name AS document_name,
        dc.content,
        dc.page_number,
        dc.chunk_index,
        ROW_NUMBER() OVER (ORDER BY d.created_at DESC, dc.chunk_index ASC) AS rn,
        COUNT(*) OVER () AS total_count
      FROM document_chunks dc
      INNER JOIN documents d ON d.id = dc.document_id
      WHERE d.user_id = $1
        AND d.status = 'completed'
        ${docFilter}
    )
    SELECT
      chunk_id,
      document_id,
      document_name,
      content,
      page_number,
      chunk_index,
      0.75 AS similarity
    FROM ordered
    WHERE total_count <= $2
       OR rn = 1
       OR rn = total_count
       OR MOD(rn - 1, GREATEST(1, FLOOR(total_count::numeric / $2)::int)) = 0
    ORDER BY rn ASC
    LIMIT $2
  `;

  const params: unknown[] = scopedDocumentIds
    ? [userId, sampleCount, scopedDocumentIds]
    : [userId, sampleCount];

  const result = await query<InternalChunkRow>(sql, params);
  return result.rows;
};

const fetchNextNeighborChunks = async (
  userId: string,
  anchors: Array<{ documentId: string; chunkIndex: number }>
): Promise<InternalChunkRow[]> => {
  if (anchors.length === 0) return [];

  const docIds = anchors.map((a) => a.documentId);
  const nextIndices = anchors.map((a) => a.chunkIndex + 1);

  const sql = `
    SELECT
      dc.id AS chunk_id,
      dc.document_id,
      d.original_name AS document_name,
      dc.content,
      dc.page_number,
      dc.chunk_index,
      0.70 AS similarity
    FROM document_chunks dc
    INNER JOIN documents d ON d.id = dc.document_id
    INNER JOIN UNNEST($2::uuid[], $3::int[]) AS target(doc_id, target_idx)
      ON dc.document_id = target.doc_id AND dc.chunk_index = target.target_idx
    WHERE d.user_id = $1
      AND d.status = 'completed'
  `;

  const result = await query<InternalChunkRow>(sql, [userId, docIds, nextIndices]);
  return result.rows;
};

/**
 * Performs hybrid retrieval combining:
 * 1. Exact numeric / question-label identifier lookup (e.g. "Q78", "question 78"),
 * 2. PostgreSQL full-text keyword ranking,
 * 3. pgvector cosine similarity (`<=>`),
 * 4. Distributed document sampling for summary/overview queries, and
 * 5. Optional adjacent-chunk expansion so split answers/code stay intact.
 */
export const searchRelevantChunks = async (
  userId: string,
  input: ExtendedSearchOptions
): Promise<SearchChunkResult[]> => {
  const config = getRetrievalConfig();
  const requestedTopK = input.topK ?? config.defaultTopK;
  const safeTopK = Math.max(1, Math.min(requestedTopK, config.maxTopK));
  const finalLimit = input.maxContextChunks
    ? Math.max(safeTopK, Math.min(input.maxContextChunks, 14))
    : safeTopK;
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

  const fetchLimit = Math.min(finalLimit * 2, 24);
  const numberIdentifiers = extractNumberIdentifiers(input.question);
  const keywords = extractKeywordTerms(input.question);
  const summaryMode = isBroadSummaryQuery(input.question);

  try {
    const vectorSql = scopedDocumentIds
      ? `SELECT
           dc.id AS chunk_id,
           dc.document_id,
           d.original_name AS document_name,
           dc.content,
           dc.page_number,
           dc.chunk_index,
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
           dc.chunk_index,
           (1 - (dc.embedding <=> $1::vector)) AS similarity
         FROM document_chunks dc
         INNER JOIN documents d ON d.id = dc.document_id
         WHERE d.user_id = $2
           AND d.status = 'completed'
           AND dc.embedding IS NOT NULL
           AND (dc.embedding <=> $1::vector) <= $3
         ORDER BY dc.embedding <=> $1::vector ASC
         LIMIT $4`;

    const vectorParams: unknown[] = scopedDocumentIds
      ? [vectorLiteral, userId, maxCosineDistance, fetchLimit, scopedDocumentIds]
      : [vectorLiteral, userId, maxCosineDistance, fetchLimit];

    const [vectorRes, identifierRows, ftsRows, summaryRows] = await Promise.all([
      query<InternalChunkRow>(vectorSql, vectorParams),
      runIdentifierSearch(userId, scopedDocumentIds, numberIdentifiers),
      runFullTextSearch(userId, scopedDocumentIds, input.question, keywords),
      summaryMode
        ? runDistributedSummarySample(userId, scopedDocumentIds, 10)
        : Promise.resolve([] as InternalChunkRow[]),
    ]);

    // Fuse results using Reciprocal Rank Fusion + strong boost for exact identifiers
    const scoreMap = new Map<
      string,
      { row: InternalChunkRow; rrfScore: number; similarity: number }
    >();

    const upsertScore = (
      row: InternalChunkRow,
      rank: number,
      weight: number
    ) => {
      const sim = Number(row.similarity) || 0;
      const contribution = weight / (20 + rank + 1);
      const existing = scoreMap.get(row.chunk_id);
      if (existing) {
        existing.rrfScore += contribution;
        existing.similarity = Math.max(existing.similarity, sim);
      } else {
        scoreMap.set(row.chunk_id, {
          row,
          rrfScore: contribution,
          similarity: sim,
        });
      }
    };

    identifierRows.forEach((row, idx) => upsertScore(row, idx, 5.0));
    ftsRows.forEach((row, idx) => upsertScore(row, idx, 1.5));
    vectorRes.rows.forEach((row, idx) => upsertScore(row, idx, 1.4));
    summaryRows.forEach((row, idx) => upsertScore(row, idx, 2.0));

    const ranked = Array.from(scoreMap.values()).sort(
      (a, b) => b.rrfScore - a.rrfScore
    );

    const seenContents = new Set<string>();
    const selectedRows: InternalChunkRow[] = [];
    const results: SearchChunkResult[] = [];

    const tryAdd = (row: InternalChunkRow, simOverride?: number) => {
      const normalized = row.content.trim();
      if (!normalized || seenContents.has(normalized)) return false;
      seenContents.add(normalized);
      selectedRows.push(row);
      results.push({
        chunkId: row.chunk_id,
        documentId: row.document_id,
        documentName: row.document_name,
        content: row.content,
        pageNumber: row.page_number,
        similarity: Number((simOverride ?? Number(row.similarity)).toFixed(4)),
      });
      return true;
    };

    for (const entry of ranked) {
      tryAdd(entry.row, entry.similarity);
      if (results.length >= safeTopK) break;
    }

    // Expand next chunk for top hits (especially identifier matches like Q78 whose code spills over)
    if (input.expandNeighbors && results.length > 0 && results.length < finalLimit) {
      const anchorCount = identifierRows.length > 0 ? 2 : 3;
      const anchors = selectedRows.slice(0, anchorCount).map((r) => ({
        documentId: r.document_id,
        chunkIndex: r.chunk_index,
      }));
      const neighbors = await fetchNextNeighborChunks(userId, anchors);
      for (const neighbor of neighbors) {
        if (results.length >= finalLimit) break;
        tryAdd(neighbor);
      }
    }

    return results;
  } catch (error) {
    console.error(
      "Hybrid document retrieval failed:",
      error instanceof Error ? error.message : "Unknown error"
    );
    throw new RetrievalError("Failed to search document chunks.", 500);
  }
};
