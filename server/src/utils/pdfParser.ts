import fs from "fs/promises";
import {
  FormatError,
  InvalidPDFException,
  PDFParse,
  PasswordException,
} from "pdf-parse";
import { ExtractedPage, PdfExtractionResult } from "../types/document.types";

export class PdfExtractionError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "PdfExtractionError";
    this.statusCode = statusCode;
  }
}

const hasPdfMagicHeader = (buffer: Buffer): boolean => {
  return buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-";
};

/**
 * Extracts text page-by-page from a PDF file on disk.
 *
 * Limitation: Plain-text PDF extraction may not preserve exact multi-column
 * layouts or complex bordered table alignment.
 */
export const extractTextFromPdf = async (
  filePath: string
): Promise<PdfExtractionResult> => {
  const buffer = await fs.readFile(filePath);

  if (buffer.length === 0) {
    throw new PdfExtractionError("Uploaded PDF file is empty.", 400);
  }

  if (!hasPdfMagicHeader(buffer)) {
    throw new PdfExtractionError(
      "Invalid PDF file signature. Please upload a genuine PDF document.",
      400
    );
  }

  const parser = new PDFParse({ data: new Uint8Array(buffer) });

  try {
    const result = await parser.getText({ pageJoiner: "" });

    const pages: ExtractedPage[] = result.pages.map((page) => ({
      pageNumber: page.num,
      text: page.text.replace(/\r\n/g, "\n").trim(),
    }));

    const fullText = pages
      .map((page) => page.text)
      .filter((text) => text.length > 0)
      .join("\n\n")
      .trim();

    if (pages.length === 0 || fullText.length === 0) {
      throw new PdfExtractionError(
        "No extractable text was found in this PDF. Scanned or image-only PDFs are not supported.",
        422
      );
    }

    return {
      totalPages: result.total,
      pages,
      fullText,
    };
  } catch (error) {
    if (error instanceof PdfExtractionError) {
      throw error;
    }

    if (error instanceof PasswordException) {
      throw new PdfExtractionError(
        "Password-protected PDFs are not supported.",
        400
      );
    }

    if (error instanceof InvalidPDFException || error instanceof FormatError) {
      throw new PdfExtractionError(
        "The uploaded PDF file appears corrupted or malformed.",
        400
      );
    }

    throw new PdfExtractionError(
      "Unable to read text from the uploaded PDF file.",
      400
    );
  } finally {
    await parser.destroy();
  }
};
