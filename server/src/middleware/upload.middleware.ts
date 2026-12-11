import crypto from "crypto";
import fs from "fs";
import path from "path";
import { NextFunction, Request, Response } from "express";
import multer, { FileFilterCallback, MulterError } from "multer";

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB per file
export const MAX_UPLOAD_FILES = 5;
export const UPLOAD_DIR = path.resolve(__dirname, "../../uploads");

export const ALLOWED_MIME_BY_EXTENSION: Record<string, string[]> = {
  ".pdf": ["application/pdf"],
  ".docx": [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ],
  ".xlsx": [
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ],
  ".xls": ["application/vnd.ms-excel"],
  ".txt": ["text/plain"],
  ".md": ["text/markdown", "text/x-markdown", "text/plain"],
  ".csv": [
    "text/csv",
    "application/csv",
    "application/vnd.ms-excel",
    "text/plain",
  ],
  ".json": ["application/json", "text/json", "text/plain"],
  ".png": ["image/png"],
  ".jpg": ["image/jpeg", "image/jpg"],
  ".jpeg": ["image/jpeg", "image/jpg"],
  ".webp": ["image/webp"],
};

export const CANONICAL_MIME_BY_EXTENSION: Record<string, string> = {
  ".pdf": "application/pdf",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xlsx":
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".xls": "application/vnd.ms-excel",
  ".txt": "text/plain",
  ".md": "text/markdown",
  ".csv": "text/csv",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

// Ensure the upload directory exists on startup.
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

class FileValidationError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "FileValidationError";
    this.statusCode = statusCode;
  }
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const uniqueFilename = `${crypto.randomUUID()}${extension}`;
    cb(null, uniqueFilename);
  },
});

const documentFileFilter = (
  _req: Request,
  file: Express.Multer.File,
  cb: FileFilterCallback
): void => {
  const extension = path.extname(file.originalname).toLowerCase();
  const allowedMimes = ALLOWED_MIME_BY_EXTENSION[extension];

  if (!allowedMimes || !allowedMimes.includes(file.mimetype)) {
    const supportedExtensions = Object.keys(ALLOWED_MIME_BY_EXTENSION).join(", ");
    cb(
      new FileValidationError(
        `Unsupported file type for "${path.basename(file.originalname)}". Allowed formats: ${supportedExtensions}`,
        400
      )
    );
    return;
  }

  cb(null, true);
};

const upload = multer({
  storage,
  fileFilter: documentFileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: MAX_UPLOAD_FILES,
  },
});

/**
 * Extracts all uploaded files from `req.files` regardless of whether
 * the client used form field `file` or `files`.
 */
export const getUploadedFiles = (req: Request): Express.Multer.File[] => {
  if (Array.isArray(req.files)) {
    return req.files;
  }

  if (req.files && typeof req.files === "object") {
    const fileList = req.files.file ?? [];
    const filesList = req.files.files ?? [];
    return [...fileList, ...filesList];
  }

  return req.file ? [req.file] : [];
};

const cleanupPartialUploads = async (req: Request): Promise<void> => {
  const files = getUploadedFiles(req);
  await Promise.all(
    files.map(async (file) => {
      try {
        await fs.promises.unlink(file.path);
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
          console.error("Failed to clean up partial upload:", err);
        }
      }
    })
  );
};

/**
 * Middleware that accepts up to 5 documents per request under form field
 * `file` or `files`, returning clean JSON errors on size, count, or type failures.
 */
export const uploadMultipleDocuments = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  upload.fields([
    { name: "file", maxCount: MAX_UPLOAD_FILES },
    { name: "files", maxCount: MAX_UPLOAD_FILES },
  ])(req, res, async (err: unknown) => {
    if (!err) {
      const files = getUploadedFiles(req);
      if (files.length > MAX_UPLOAD_FILES) {
        await cleanupPartialUploads(req);
        res.status(400).json({
          success: false,
          message: `You can upload a maximum of ${MAX_UPLOAD_FILES} files at a time.`,
        });
        return;
      }
      next();
      return;
    }

    await cleanupPartialUploads(req);

    if (err instanceof MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        res.status(413).json({
          success: false,
          message: "One or more files exceed the 10 MB per-file upload limit.",
        });
        return;
      }

      if (err.code === "LIMIT_FILE_COUNT") {
        res.status(400).json({
          success: false,
          message: `You can upload a maximum of ${MAX_UPLOAD_FILES} files at a time.`,
        });
        return;
      }

      if (err.code === "LIMIT_UNEXPECTED_FILE") {
        if (err.field === "file" || err.field === "files") {
          res.status(400).json({
            success: false,
            message: `You can upload a maximum of ${MAX_UPLOAD_FILES} files at a time.`,
          });
          return;
        }

        res.status(400).json({
          success: false,
          message:
            "Unexpected upload field. Please send files under field 'file' or 'files'.",
        });
        return;
      }

      res.status(400).json({
        success: false,
        message: "File upload failed.",
      });
      return;
    }

    if (err instanceof FileValidationError) {
      res.status(err.statusCode).json({
        success: false,
        message: err.message,
      });
      return;
    }

    console.error("Upload middleware error:", err);
    res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  });
};
