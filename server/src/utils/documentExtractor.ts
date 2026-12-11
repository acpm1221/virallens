import fs from "fs/promises";
import path from "path";
import mammoth from "mammoth";
import * as XLSX from "xlsx";
import { ExtractedPage, PdfExtractionResult } from "../types/document.types";
import { extractTextFromPdf, PdfExtractionError } from "./pdfParser";

export class FileExtractionError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "FileExtractionError";
    this.statusCode = statusCode;
  }
}

const isZipContainer = (buffer: Buffer): boolean => {
  return (
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07)
  );
};

const isValidImageSignature = (buffer: Buffer, extension: string): boolean => {
  if (extension === ".png") {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }

  if (extension === ".jpg" || extension === ".jpeg") {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }

  if (extension === ".webp") {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }

  return false;
};

/**
 * Validates image files by non-empty content and magic-byte signature.
 * Image text/vision extraction is deferred to the Gemini multimodal/OCR step.
 */
const validateImageFile = async (
  filePath: string,
  extension: string
): Promise<PdfExtractionResult> => {
  const buffer = await fs.readFile(filePath);

  if (buffer.length === 0) {
    throw new FileExtractionError("Uploaded image file is empty.", 400);
  }

  if (!isValidImageSignature(buffer, extension)) {
    throw new FileExtractionError(
      "Invalid image file signature. Please upload a valid PNG, JPG, JPEG, or WEBP image.",
      400
    );
  }

  return {
    totalPages: 1,
    pages: [],
    fullText: "",
  };
};

const extractTextFromDocx = async (
  filePath: string
): Promise<PdfExtractionResult> => {
  const buffer = await fs.readFile(filePath);

  if (buffer.length === 0) {
    throw new FileExtractionError("Uploaded DOCX file is empty.", 400);
  }

  if (!isZipContainer(buffer)) {
    throw new FileExtractionError(
      "Invalid DOCX file signature. Please upload a valid Word (.docx) document.",
      400
    );
  }

  try {
    const result = await mammoth.extractRawText({ buffer });
    const text = result.value.replace(/\r\n/g, "\n").trim();

    if (!text) {
      throw new FileExtractionError(
        "No extractable text was found in this DOCX document.",
        422
      );
    }

    return {
      totalPages: 1,
      pages: [{ pageNumber: 1, text }],
      fullText: text,
    };
  } catch (error) {
    if (error instanceof FileExtractionError) {
      throw error;
    }
    throw new FileExtractionError(
      "The uploaded DOCX file appears corrupted or unreadable.",
      400
    );
  }
};

const extractTextFromSpreadsheet = async (
  filePath: string,
  extension: string
): Promise<PdfExtractionResult> => {
  const buffer = await fs.readFile(filePath);

  if (buffer.length === 0) {
    throw new FileExtractionError("Uploaded spreadsheet file is empty.", 400);
  }

  if (extension === ".xlsx" && !isZipContainer(buffer)) {
    throw new FileExtractionError(
      "Invalid XLSX file signature. Please upload a valid Excel (.xlsx) file.",
      400
    );
  }

  try {
    const workbook = XLSX.read(buffer, { type: "buffer" });
    const pages: ExtractedPage[] = [];

    workbook.SheetNames.forEach((sheetName, index) => {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) {
        return;
      }

      const csvText = XLSX.utils
        .sheet_to_csv(sheet, { blankrows: false })
        .replace(/\r\n/g, "\n")
        .trim();

      if (csvText.length > 0) {
        pages.push({
          pageNumber: index + 1,
          text: `[Sheet: ${sheetName}]\n${csvText}`,
        });
      }
    });

    const fullText = pages.map((p) => p.text).join("\n\n").trim();

    if (pages.length === 0 || !fullText) {
      throw new FileExtractionError(
        "No extractable data was found in this spreadsheet.",
        422
      );
    }

    return {
      totalPages: pages.length,
      pages,
      fullText,
    };
  } catch (error) {
    if (error instanceof FileExtractionError) {
      throw error;
    }
    throw new FileExtractionError(
      "The uploaded spreadsheet file appears corrupted or unreadable.",
      400
    );
  }
};

const extractTextFromPlainTextFile = async (
  filePath: string,
  extension: string
): Promise<PdfExtractionResult> => {
  const buffer = await fs.readFile(filePath);

  if (buffer.length === 0) {
    throw new FileExtractionError("Uploaded file is empty.", 400);
  }

  // Reject binary payloads disguised as plain text/CSV/JSON.
  if (buffer.includes(0)) {
    throw new FileExtractionError(
      "Binary content is not allowed in text-based files.",
      400
    );
  }

  const rawText = buffer.toString("utf8").replace(/\r\n/g, "\n").trim();

  if (!rawText) {
    throw new FileExtractionError("The uploaded file contains no text.", 422);
  }

  if (extension === ".json") {
    try {
      const parsed: unknown = JSON.parse(rawText);
      const formatted = JSON.stringify(parsed, null, 2);
      return {
        totalPages: 1,
        pages: [{ pageNumber: 1, text: formatted }],
        fullText: formatted,
      };
    } catch {
      throw new FileExtractionError(
        "The uploaded JSON file contains invalid JSON syntax.",
        400
      );
    }
  }

  return {
    totalPages: 1,
    pages: [{ pageNumber: 1, text: rawText }],
    fullText: rawText,
  };
};

/**
 * Extracts text from supported document and spreadsheet formats, or validates
 * supported image formats (.png, .jpg, .jpeg, .webp) for downstream Gemini vision/OCR.
 */
export const extractTextFromDocument = async (
  filePath: string,
  originalName: string
): Promise<PdfExtractionResult> => {
  const extension = path.extname(originalName).toLowerCase();

  switch (extension) {
    case ".pdf":
      return extractTextFromPdf(filePath);
    case ".docx":
      return extractTextFromDocx(filePath);
    case ".xlsx":
    case ".xls":
      return extractTextFromSpreadsheet(filePath, extension);
    case ".txt":
    case ".md":
    case ".csv":
    case ".json":
      return extractTextFromPlainTextFile(filePath, extension);
    case ".png":
    case ".jpg":
    case ".jpeg":
    case ".webp":
      return validateImageFile(filePath, extension);
    default:
      throw new FileExtractionError(
        `Unsupported file extension: ${extension || "unknown"}`,
        400
      );
  }
};

export { PdfExtractionError };
