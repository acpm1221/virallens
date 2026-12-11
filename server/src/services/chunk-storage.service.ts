import { pool, query } from "../config/db";
import { DocumentStatus } from "../types/document.types";
import { EmbeddedChunk } from "../types/embedding.types";
import { getEmbeddingConfig } from "./embedding.service";

const INSERT_BATCH_SIZE = 100;

export class ChunkStorageError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = "ChunkStorageError";
    this.statusCode = statusCode;
  }
}

/**
 * Formats a numeric vector as a pgvector string literal (`[v1,v2,...]`)
 * while verifying finite values and exact expected dimensionality.
 */
export const formatPgVector = (
  embedding: number[],
  expectedDimensions = getEmbeddingConfig().dimensions
): string => {
  if (!Array.isArray(embedding) || embedding.length !== expectedDimensions) {
    throw new ChunkStorageError(
      `Invalid vector dimension: expected ${expectedDimensions}, received ${embedding?.length ?? 0}.`,
      400
    );
  }

  for (let i = 0; i < embedding.length; i++) {
    if (!Number.isFinite(embedding[i])) {
      throw new ChunkStorageError(
        `Invalid non-numeric value in embedding at position ${i}.`,
        400
      );
    }
  }

  return `[${embedding.join(",")}]`;
};

export interface SaveDocumentChunksParams {
  documentId: string;
  userId: string;
  chunks: EmbeddedChunk[];
  incrementVersion?: boolean;
}

/**
 * Replaces and stores all chunks + embeddings for a user-owned document inside
 * a single PostgreSQL transaction so reprocessing never leaves partial or duplicate chunks.
 */
export const saveDocumentChunks = async ({
  documentId,
  userId,
  chunks,
  incrementVersion = false,
}: SaveDocumentChunksParams): Promise<{ insertedCount: number }> => {
  if (chunks.length === 0) {
    throw new ChunkStorageError(
      "Cannot save document chunks: chunk list is empty.",
      400
    );
  }

  const expectedDimensions = getEmbeddingConfig().dimensions;

  // Validate all vectors before starting a database transaction.
  const formattedVectors = chunks.map((chunk) => {
    if (chunk.documentId !== documentId) {
      throw new ChunkStorageError(
        "Chunk documentId mismatch detected.",
        400
      );
    }
    return formatPgVector(chunk.embedding, expectedDimensions);
  });

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const ownershipCheck = await client.query<{ id: string }>(
      `SELECT id
       FROM documents
       WHERE id = $1 AND user_id = $2
       FOR UPDATE`,
      [documentId, userId]
    );

    if (ownershipCheck.rows.length === 0) {
      throw new ChunkStorageError("Document not found or access denied.", 404);
    }

    // Remove any existing chunks for this document only (safe reprocessing).
    await client.query(
      "DELETE FROM document_chunks WHERE document_id = $1",
      [documentId]
    );

    for (let i = 0; i < chunks.length; i += INSERT_BATCH_SIZE) {
      const batch = chunks.slice(i, i + INSERT_BATCH_SIZE);
      const batchVectors = formattedVectors.slice(i, i + INSERT_BATCH_SIZE);

      const values: unknown[] = [];
      const placeholders: string[] = [];

      batch.forEach((chunk, idx) => {
        const base = idx * 5;
        placeholders.push(
          `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}::vector)`
        );
        values.push(
          documentId,
          chunk.chunkIndex,
          chunk.content,
          chunk.pageNumber,
          batchVectors[idx]
        );
      });

      await client.query(
        `INSERT INTO document_chunks (document_id, chunk_index, content, page_number, embedding)
         VALUES ${placeholders.join(", ")}`,
        values
      );
    }

    await client.query(
      `UPDATE documents
       SET status = 'completed',
           version = CASE WHEN $3 THEN version + 1 ELSE version END,
           updated_at = NOW()
       WHERE id = $1 AND user_id = $2`,
      [documentId, userId, incrementVersion]
    );

    await client.query("COMMIT");

    return { insertedCount: chunks.length };
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Failed to rollback chunk storage transaction:", rollbackError);
    }

    if (error instanceof ChunkStorageError) {
      throw error;
    }

    console.error("Failed to save document chunks in PostgreSQL:", error);
    throw new ChunkStorageError(
      "Failed to store document chunks in database.",
      500
    );
  } finally {
    client.release();
  }
};

/**
 * Updates a user-owned document's processing status.
 */
export const markDocumentStatus = async (
  documentId: string,
  userId: string,
  status: DocumentStatus
): Promise<void> => {
  await query(
    `UPDATE documents
     SET status = $1, updated_at = NOW()
     WHERE id = $2 AND user_id = $3`,
    [status, documentId, userId]
  );
};
