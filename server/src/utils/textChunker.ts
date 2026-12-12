import { ChunkConfig, TextChunk } from "../types/chunk.types";
import { ExtractedPage } from "../types/document.types";

const DEFAULT_CHUNK_SIZE = 1000;
const DEFAULT_CHUNK_OVERLAP = 200;

const parsePositiveInt = (
  raw: string | undefined,
  fallback: number,
  minValue: number
): number => {
  if (!raw) {
    return fallback;
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < minValue) {
    return fallback;
  }
  return parsed;
};

/**
 * Reads chunking configuration from environment variables with safe defaults.
 */
export const getChunkConfig = (
  overrides?: Partial<ChunkConfig>
): ChunkConfig => {
  const chunkSize =
    overrides?.chunkSize ??
    parsePositiveInt(process.env.CHUNK_SIZE, DEFAULT_CHUNK_SIZE, 100);

  const rawOverlap =
    overrides?.chunkOverlap ??
    parsePositiveInt(process.env.CHUNK_OVERLAP, DEFAULT_CHUNK_OVERLAP, 0);

  if (rawOverlap >= chunkSize) {
    throw new Error(
      `Invalid chunk configuration: CHUNK_OVERLAP (${rawOverlap}) must be smaller than CHUNK_SIZE (${chunkSize}).`
    );
  }

  return {
    chunkSize,
    chunkOverlap: rawOverlap,
  };
};

/**
 * Normalizes extracted document text by removing control characters and
 * collapsing excessive whitespace while preserving paragraph boundaries.
 */
export const cleanText = (rawText: string): string => {
  return rawText
    .replace(/\0/g, "")
    .replace(/[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};

const findSentenceBoundary = (
  text: string,
  minBoundary: number,
  maxEnd: number
): number => {
  const slice = text.slice(minBoundary, maxEnd);
  const punctuationMarks = [". ", "? ", "! ", ".\n", "?\n", "!\n"];
  let bestIndex = -1;

  for (const mark of punctuationMarks) {
    const idx = slice.lastIndexOf(mark);
    if (idx !== -1) {
      // Include the punctuation character itself in the current chunk.
      const candidate = minBoundary + idx + 1;
      if (candidate > bestIndex) {
        bestIndex = candidate;
      }
    }
  }

  return bestIndex;
};

const findSectionBoundary = (
  text: string,
  minBoundary: number,
  maxEnd: number
): number => {
  const slice = text.slice(minBoundary, maxEnd);
  const regex = /\n(?=(?:Q\d+[.):\s]|Question\s+\d+|#{1,3}\s+|\d+\.\s+[A-Z]))/g;
  let lastMatch = -1;

  for (const match of slice.matchAll(regex)) {
    if (typeof match.index === "number") {
      lastMatch = minBoundary + match.index;
    }
  }

  return lastMatch;
};

const findSplitBoundary = (
  text: string,
  start: number,
  maxEnd: number
): number => {
  const minBoundary = start + Math.floor((maxEnd - start) * 0.45);

  const sectionIdx = findSectionBoundary(text, minBoundary, maxEnd);
  if (sectionIdx >= minBoundary) {
    return sectionIdx;
  }

  const paragraphIdx = text.lastIndexOf("\n\n", maxEnd);
  if (paragraphIdx >= minBoundary) {
    return paragraphIdx;
  }

  const lineIdx = text.lastIndexOf("\n", maxEnd);
  if (lineIdx >= minBoundary) {
    return lineIdx;
  }

  const sentenceIdx = findSentenceBoundary(text, minBoundary, maxEnd);
  if (sentenceIdx >= minBoundary) {
    return sentenceIdx;
  }

  const wordIdx = text.lastIndexOf(" ", maxEnd);
  if (wordIdx >= minBoundary) {
    return wordIdx;
  }

  return maxEnd;
};

const computeNextStart = (
  text: string,
  prevStart: number,
  end: number,
  chunkOverlap: number
): number => {
  if (chunkOverlap <= 0) {
    return end;
  }

  const rawNext = Math.max(end - chunkOverlap, prevStart + 1);
  if (rawNext >= end) {
    return end;
  }

  // Snap forward slightly to avoid starting the next chunk in the middle of a word.
  if (rawNext > 0 && !/\s/.test(text[rawNext - 1])) {
    const searchLimit = Math.min(rawNext + 40, end - 1);
    for (let i = rawNext; i < searchLimit; i++) {
      if (/\s/.test(text[i])) {
        return i + 1;
      }
    }
  }

  return rawNext;
};

/**
 * Splits a single page of text into clean overlapping chunks while
 * preferring paragraph, line, sentence, and word boundaries.
 */
export const chunkSingleText = (
  rawText: string,
  pageNumber: number | null,
  config: ChunkConfig
): Array<{ content: string; pageNumber: number | null }> => {
  const cleaned = cleanText(rawText);
  if (!cleaned) {
    return [];
  }

  if (cleaned.length <= config.chunkSize) {
    return [{ content: cleaned, pageNumber }];
  }

  const chunks: Array<{ content: string; pageNumber: number | null }> = [];
  let start = 0;

  while (start < cleaned.length) {
    const maxEnd = Math.min(start + config.chunkSize, cleaned.length);
    const end =
      maxEnd === cleaned.length
        ? maxEnd
        : findSplitBoundary(cleaned, start, maxEnd);

    const content = cleaned.slice(start, end).trim();
    if (content.length > 0) {
      chunks.push({ content, pageNumber });
    }

    if (end >= cleaned.length) {
      break;
    }

    start = computeNextStart(cleaned, start, end, config.chunkOverlap);

    while (start < cleaned.length && /\s/.test(cleaned[start])) {
      start++;
    }
  }

  return chunks;
};

/**
 * Splits extracted document pages into sequentially indexed chunks while
 * preserving each chunk's source page number.
 */
export const chunkPages = (
  pages: ExtractedPage[],
  overrides?: Partial<ChunkConfig>
): TextChunk[] => {
  const config = getChunkConfig(overrides);
  const allChunks: TextChunk[] = [];

  for (const page of pages) {
    const pageChunks = chunkSingleText(page.text, page.pageNumber, config);
    for (const chunk of pageChunks) {
      allChunks.push({
        chunkIndex: allChunks.length,
        content: chunk.content,
        pageNumber: chunk.pageNumber,
      });
    }
  }

  return allChunks;
};
