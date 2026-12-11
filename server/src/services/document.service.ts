import fs from "fs/promises";
import path from "path";
import { query } from "../config/db";
import { CANONICAL_MIME_BY_EXTENSION } from "../middleware/upload.middleware";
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
 * Validates and extracts text from an uploaded document, then persists its metadata
 * in the `documents` table. Cleans up the disk file if extraction or DB insert fails.
 */
export const uploadDocument = async (
  userId: string,
  file: Express.Multer.File
): Promise<UploadDocumentResult> => {
  if (file.size === 0) {
    await safeDeleteFile(file.path);
    throw new DocumentError("Uploaded file is empty.", 400);
  }

  let totalPages = 0;

  try {
    const extraction = await extractTextFromDocument(file.path, file.originalname);
    totalPages = extraction.totalPages;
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

    return {
      document: mapDocumentRow(result.rows[0]),
      totalPages,
    };
  } catch (error) {
    await safeDeleteFile(file.path);
    throw error;
  }
};

/**
 * Processes up to 5 uploaded files sequentially, saving valid documents and
 * reporting per-file extraction/validation errors without leaving orphaned files.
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
      });
    } catch (error) {
      if (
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
