import { Response } from "express";
import {
  getUploadedFiles,
  MAX_UPLOAD_FILES,
} from "../middleware/upload.middleware";
import {
  DocumentProcessingError,
  reprocessDocument,
} from "../services/document-processing.service";
import {
  deleteUserDocument,
  DocumentError,
  getUserDocumentById,
  listUserDocuments,
  uploadDocuments,
} from "../services/document.service";
import { AuthenticatedRequest } from "../types/auth.types";
import {
  FileExtractionError,
  PdfExtractionError,
} from "../utils/documentExtractor";
import { documentIdParamSchema } from "../validators/document.validator";

/**
 * POST /api/documents/upload
 * Supports uploading 1 to 5 supported documents in a single request and runs
 * chunking, Gemini embedding generation, and pgvector storage.
 */
export const uploadDocumentHandler = async (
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

  const files = getUploadedFiles(req);

  if (files.length === 0) {
    res.status(400).json({
      success: false,
      message: `Please attach 1 to ${MAX_UPLOAD_FILES} supported files under form-data field 'file' or 'files'.`,
    });
    return;
  }

  try {
    const { uploaded, failed, firstErrorStatusCode } = await uploadDocuments(
      req.user.id,
      files
    );

    if (uploaded.length === 0) {
      res.status(firstErrorStatusCode || 400).json({
        success: false,
        message:
          failed.length === 1
            ? failed[0].message
            : "All uploaded files failed validation or processing.",
        uploaded_count: 0,
        failed_count: failed.length,
        documents: [],
        failed,
      });
      return;
    }

    const message =
      failed.length > 0
        ? `${uploaded.length} file(s) uploaded and processed; ${failed.length} failed.`
        : `${uploaded.length} file(s) uploaded and processed successfully.`;

    res.status(201).json({
      success: true,
      message,
      uploaded_count: uploaded.length,
      failed_count: failed.length,
      documents: uploaded,
      failed,
    });
  } catch (error) {
    console.error("Document upload failed:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

/**
 * POST /api/documents/:id/reprocess
 * Re-extracts text, regenerates chunks & Gemini embeddings, and atomically
 * replaces existing pgvector chunks for a user-owned document.
 */
export const reprocessDocumentHandler = async (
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

  const parsedParams = documentIdParamSchema.safeParse(req.params);
  if (!parsedParams.success) {
    res.status(400).json({
      success: false,
      message: parsedParams.error.issues[0]?.message || "Invalid document ID",
    });
    return;
  }

  try {
    const result = await reprocessDocument(parsedParams.data.id, req.user.id);

    res.status(200).json({
      success: true,
      message: "Document reprocessed successfully.",
      document: {
        ...result.document,
        total_pages: result.totalPages,
        chunk_count: result.chunkCount,
      },
    });
  } catch (error) {
    if (
      error instanceof DocumentProcessingError ||
      error instanceof PdfExtractionError ||
      error instanceof FileExtractionError
    ) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
      return;
    }

    console.error("Document reprocess failed:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

/**
 * GET /api/documents
 */
export const listDocumentsHandler = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({ success: false, message: "Unauthorized" });
    return;
  }

  try {
    const documents = await listUserDocuments(req.user.id);
    res.status(200).json({
      success: true,
      documents,
    });
  } catch (error) {
    console.error("List documents failed:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

/**
 * GET /api/documents/:id
 */
export const getDocumentHandler = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({ success: false, message: "Unauthorized" });
    return;
  }

  const parsedParams = documentIdParamSchema.safeParse(req.params);
  if (!parsedParams.success) {
    res.status(400).json({
      success: false,
      message: parsedParams.error.issues[0]?.message || "Invalid document ID",
    });
    return;
  }

  try {
    const document = await getUserDocumentById(parsedParams.data.id, req.user.id);
    res.status(200).json({
      success: true,
      document,
    });
  } catch (error) {
    if (error instanceof DocumentError) {
      res.status(error.statusCode).json({ success: false, message: error.message });
      return;
    }
    console.error("Get document failed:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

/**
 * DELETE /api/documents/:id
 */
export const deleteDocumentHandler = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({ success: false, message: "Unauthorized" });
    return;
  }

  const parsedParams = documentIdParamSchema.safeParse(req.params);
  if (!parsedParams.success) {
    res.status(400).json({
      success: false,
      message: parsedParams.error.issues[0]?.message || "Invalid document ID",
    });
    return;
  }

  try {
    await deleteUserDocument(parsedParams.data.id, req.user.id);
    res.status(200).json({
      success: true,
      message: "Document deleted successfully.",
    });
  } catch (error) {
    if (error instanceof DocumentError) {
      res.status(error.statusCode).json({ success: false, message: error.message });
      return;
    }
    console.error("Delete document failed:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};
