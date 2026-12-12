import fs from "fs/promises";
import path from "path";
import { pool, query } from "../config/db";
import {
  CANONICAL_MIME_BY_EXTENSION,
  UPLOAD_DIR,
} from "../middleware/upload.middleware";
import {
  BatchUploadResult,
  DocumentRow,
  FailedUploadItem,
  PublicDocument,
  UploadDocumentResult,
  UploadedDocumentSummary,
} from "../types/document.types";
import {
  extractTextFromDocument,
  FileExtractionError,
  PdfExtractionError,
} from "../utils/documentExtractor";
import {
  DocumentProcessingError,
  processExtractedPages,
} from "./document-processing.service";

export class DocumentError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "DocumentError";
    this.statusCode = statusCode;
  }
}

const mapDocumentRow = (row: DocumentRow): PublicDocument => ({
  id: row.id,
  original_name: row.original_name,
  file_size: Number(row.file_size),
  mime_type: row.mime_type,
  status: row.status,
  version: row.version,
  created_at: row.created_at,
  updated_at: row.updated_at,
});

const safeDeleteFile = async (filePath: string): Promise<void> => {
  try {
    await fs.unlink(filePath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") {
      console.error("Failed to remove temporary uploaded file:", error);
    }
  }
};

/**
 * Validates and extracts text from an uploaded document, persists its metadata
 * in `documents`, then runs chunking, Gemini embeddings, and pgvector storage.
 * If downstream chunking/embedding fails after DB insert, the file and `failed`
 * document record are retained so processing can be retried safely.
 */
export const uploadDocument = async (
  userId: string,
  file: Express.Multer.File
): Promise<UploadDocumentResult> => {
  if (file.size === 0) {
    await safeDeleteFile(file.path);
    throw new DocumentError("Uploaded file is empty.", 400);
  }

  let extraction;

  try {
    extraction = await extractTextFromDocument(file.path, file.originalname);
  } catch (error) {
    await safeDeleteFile(file.path);
    throw error;
  }

  const extension = path.extname(file.originalname).toLowerCase();
  const sanitizedOriginalName =
    path.basename(file.originalname).trim().slice(0, 255) ||
    `document${extension}`;
  const mimeType =
    CANONICAL_MIME_BY_EXTENSION[extension] ||
    file.mimetype.slice(0, 100) ||
    "application/octet-stream";

  let insertedRow: DocumentRow;

  try {
    const result = await query<DocumentRow>(
      `INSERT INTO documents (user_id, filename, original_name, file_size, mime_type, status)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, user_id, filename, original_name, file_size, mime_type, status, version, created_at, updated_at`,
      [
        userId,
        file.filename,
        sanitizedOriginalName,
        file.size,
        mimeType,
        "processing",
      ]
    );
    insertedRow = result.rows[0];
  } catch (error) {
    await safeDeleteFile(file.path);
    throw error;
  }

  const { chunkCount, status } = await processExtractedPages({
    documentId: insertedRow.id,
    userId,
    pages: extraction.pages,
    filePath: file.path,
    mimeType,
    originalName: sanitizedOriginalName,
  });

  const refreshed = await query<DocumentRow>(
    `SELECT id, user_id, filename, original_name, file_size, mime_type, status, version, created_at, updated_at
     FROM documents
     WHERE id = $1 AND user_id = $2`,
    [insertedRow.id, userId]
  );

  const finalRow = refreshed.rows[0] ?? { ...insertedRow, status };

  return {
    document: mapDocumentRow(finalRow),
    totalPages: extraction.totalPages,
    chunkCount,
  };
};

/**
 * Processes up to 5 uploaded files sequentially, saving valid documents and
 * reporting per-file validation, extraction, or embedding failures.
 */
export const uploadDocuments = async (
  userId: string,
  files: Express.Multer.File[]
): Promise<BatchUploadResult> => {
  const uploaded: UploadedDocumentSummary[] = [];
  const failed: FailedUploadItem[] = [];
  let firstErrorStatusCode: number | undefined;

  for (const file of files) {
    const safeName = path.basename(file.originalname).trim() || "unknown";

    try {
      const result = await uploadDocument(userId, file);
      uploaded.push({
        ...result.document,
        total_pages: result.totalPages,
        chunk_count: result.chunkCount,
      });
    } catch (error) {
      if (error instanceof DocumentProcessingError) {
        firstErrorStatusCode ??= error.statusCode;
        failed.push({
          document_id: error.documentId,
          original_name: safeName,
          message: error.message,
        });
      } else if (
        error instanceof DocumentError ||
        error instanceof PdfExtractionError ||
        error instanceof FileExtractionError
      ) {
        firstErrorStatusCode ??= error.statusCode;
        failed.push({
          original_name: safeName,
          message: error.message,
        });
      } else {
        console.error(`Failed to process uploaded file "${safeName}":`, error);
        firstErrorStatusCode ??= 500;
        failed.push({
          original_name: safeName,
          message: "Failed to save document due to a server error.",
        });
      }
    }
  }

  return {
    uploaded,
    failed,
    firstErrorStatusCode,
  };
};

/**
 * Lists all documents belonging to the authenticated user (metadata only).
 */
export const listUserDocuments = async (
  userId: string
): Promise<PublicDocument[]> => {
  const result = await query<DocumentRow>(
    `SELECT id, user_id, filename, original_name, file_size, mime_type, status, version, created_at, updated_at
     FROM documents
     WHERE user_id = $1
     ORDER BY created_at DESC`,
    [userId]
  );

  return result.rows.map(mapDocumentRow);
};

/**
 * Fetches metadata for a single document owned by the authenticated user.
 */
export const getUserDocumentById = async (
  documentId: string,
  userId: string
): Promise<PublicDocument> => {
  const result = await query<DocumentRow>(
    `SELECT id, user_id, filename, original_name, file_size, mime_type, status, version, created_at, updated_at
     FROM documents
     WHERE id = $1 AND user_id = $2`,
    [documentId, userId]
  );

  const row = result.rows[0];
  if (!row) {
    throw new DocumentError("Document not found.", 404);
  }

  return mapDocumentRow(row);
};

/**
 * Deletes a user-owned document, its associated chunks, and its stored file.
 */
export const deleteUserDocument = async (
  documentId: string,
  userId: string
): Promise<void> => {
  const client = await pool.connect();
  let storedFilename: string;

  try {
    await client.query("BEGIN");

    const existing = await client.query<{ filename: string }>(
      `SELECT filename
       FROM documents
       WHERE id = $1 AND user_id = $2
       FOR UPDATE`,
      [documentId, userId]
    );

    if (existing.rows.length === 0) {
      throw new DocumentError("Document not found.", 404);
    }

    storedFilename = existing.rows[0].filename;

    await client.query("DELETE FROM document_chunks WHERE document_id = $1", [
      documentId,
    ]);
    await client.query(
      "DELETE FROM documents WHERE id = $1 AND user_id = $2",
      [documentId, userId]
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  await safeDeleteFile(path.join(UPLOAD_DIR, storedFilename));
};
