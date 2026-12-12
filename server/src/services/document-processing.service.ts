import fs from "fs/promises";
import path from "path";
import { query } from "../config/db";
import { UPLOAD_DIR } from "../middleware/upload.middleware";
import {
  DocumentRow,
  DocumentStatus,
  ExtractedPage,
  PublicDocument,
} from "../types/document.types";
import { extractTextFromDocument } from "../utils/documentExtractor";
import { createDocumentChunks } from "./chunking.service";
import {
  ChunkStorageError,
  markDocumentStatus,
  saveDocumentChunks,
} from "./chunk-storage.service";
import { EmbeddingError, generateChunkEmbeddings } from "./embedding.service";
import { analyzeImageContent, VisionExtractionError } from "./vision.service";

export class DocumentProcessingError extends Error {
  public readonly statusCode: number;
  public readonly documentId?: string;

  constructor(message: string, statusCode = 500, documentId?: string) {
    super(message);
    this.name = "DocumentProcessingError";
    this.statusCode = statusCode;
    this.documentId = documentId;
  }
}

export interface ProcessPagesInput {
  documentId: string;
  userId: string;
  pages: ExtractedPage[];
  filePath?: string;
  mimeType?: string;
  originalName?: string;
  incrementVersion?: boolean;
}

const buildAnalyzedImageOriginalName = (
  suggestedTitle: string,
  currentOriginalName?: string
): string => {
  const ext = currentOriginalName
    ? path.extname(currentOriginalName).toLowerCase()
    : "";
  const safeBase = suggestedTitle.slice(0, Math.max(1, 255 - ext.length)).trim();
  return `${safeBase}${ext}`.slice(0, 255);
};

export interface ProcessPagesResult {
  chunkCount: number;
  status: DocumentStatus;
}

export interface ReprocessDocumentResult {
  document: PublicDocument;
  totalPages: number;
  chunkCount: number;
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

/**
 * Runs the RAG preparation pipeline on extracted pages (or extracts image
 * text/description via Gemini Vision when `mimeType` is an image):
 * text extraction/cleaning + chunking -> Gemini embeddings -> pgvector storage.
 * Marks the document as `failed` if any processing step fails so it can be retried safely.
 */
export const processExtractedPages = async ({
  documentId,
  userId,
  pages,
  filePath,
  mimeType,
  originalName,
  incrementVersion = false,
}: ProcessPagesInput): Promise<ProcessPagesResult> => {
  try {
    let resolvedPages = pages;
    let analyzedImageName: string | null = null;

    if (
      resolvedPages.length === 0 &&
      filePath &&
      mimeType?.startsWith("image/")
    ) {
      const analysis = await analyzeImageContent(filePath, mimeType);
      resolvedPages = [{ pageNumber: 1, text: analysis.extractedText }];
      if (analysis.suggestedTitle) {
        analyzedImageName = buildAnalyzedImageOriginalName(
          analysis.suggestedTitle,
          originalName
        );
      }
    }

    if (resolvedPages.length === 0) {
      throw new DocumentProcessingError(
        "No extractable content was found in this file.",
        422,
        documentId
      );
    }

    const chunks = createDocumentChunks({
      documentId,
      pages: resolvedPages,
    });

    if (chunks.length === 0) {
      throw new DocumentProcessingError(
        "No processable text chunks could be generated from this document.",
        422,
        documentId
      );
    }

    const embeddedChunks = await generateChunkEmbeddings(chunks);

    const { insertedCount } = await saveDocumentChunks({
      documentId,
      userId,
      chunks: embeddedChunks,
      incrementVersion,
    });

    if (analyzedImageName) {
      await query(
        `UPDATE documents
         SET original_name = $1, updated_at = NOW()
         WHERE id = $2 AND user_id = $3`,
        [analyzedImageName, documentId, userId]
      );
    }

    return {
      chunkCount: insertedCount,
      status: "completed",
    };
  } catch (error) {
    // Only mark as failed if the document exists and is owned by the user (avoid masking 404s).
    const isNotFound =
      error instanceof ChunkStorageError && error.statusCode === 404;

    if (!isNotFound) {
      await markDocumentStatus(documentId, userId, "failed").catch(
        (statusErr) => {
          console.error(
            `Failed to update document ${documentId} status to failed:`,
            statusErr instanceof Error ? statusErr.message : "Unknown error"
          );
        }
      );
    }

    console.error(
      `Document processing failed for document ${documentId}:`,
      error instanceof Error ? error.message : "Unknown error"
    );

    if (
      error instanceof DocumentProcessingError ||
      error instanceof VisionExtractionError ||
      error instanceof EmbeddingError ||
      error instanceof ChunkStorageError
    ) {
      throw new DocumentProcessingError(
        error.message,
        error.statusCode,
        documentId
      );
    }

    throw new DocumentProcessingError(
      "Document processing failed. You can retry reprocessing this document.",
      500,
      documentId
    );
  }
};

/**
 * Reprocesses an existing user-owned document or image from its stored file on disk,
 * atomically replacing any old chunks and embeddings in PostgreSQL.
 */
export const reprocessDocument = async (
  documentId: string,
  userId: string
): Promise<ReprocessDocumentResult> => {
  const existing = await query<DocumentRow>(
    `SELECT id, user_id, filename, original_name, file_size, mime_type, status, version, created_at, updated_at
     FROM documents
     WHERE id = $1 AND user_id = $2`,
    [documentId, userId]
  );

  const doc = existing.rows[0];
  if (!doc) {
    throw new DocumentProcessingError("Document not found.", 404);
  }

  const filePath = path.join(UPLOAD_DIR, doc.filename);
  try {
    await fs.access(filePath);
  } catch {
    throw new DocumentProcessingError(
      "Stored source file is missing on disk and cannot be reprocessed.",
      404
    );
  }

  await markDocumentStatus(documentId, userId, "processing");

  let extraction;
  try {
    extraction = await extractTextFromDocument(filePath, doc.original_name);
  } catch (error) {
    await markDocumentStatus(documentId, userId, "failed").catch(() => undefined);
    throw error;
  }

  const { chunkCount } = await processExtractedPages({
    documentId,
    userId,
    pages: extraction.pages,
    filePath,
    mimeType: doc.mime_type,
    originalName: doc.original_name,
    incrementVersion: true,
  });

  const updated = await query<DocumentRow>(
    `SELECT id, user_id, filename, original_name, file_size, mime_type, status, version, created_at, updated_at
     FROM documents
     WHERE id = $1 AND user_id = $2`,
    [documentId, userId]
  );

  return {
    document: mapDocumentRow(updated.rows[0]),
    totalPages: extraction.totalPages,
    chunkCount,
  };
};
