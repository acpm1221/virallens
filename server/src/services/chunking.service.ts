import {
  ChunkConfig,
  ChunkDocumentInput,
  DocumentChunkRecord,
} from "../types/chunk.types";
import { chunkPages } from "../utils/textChunker";

/**
 * Cleans and splits extracted document pages into indexed chunks with metadata
 * ready for embedding generation and pgvector storage.
 */
export const createDocumentChunks = (
  input: ChunkDocumentInput,
  configOverrides?: Partial<ChunkConfig>
): DocumentChunkRecord[] => {
  const chunks = chunkPages(input.pages, configOverrides);

  return chunks.map((chunk) => ({
    documentId: input.documentId,
    chunkIndex: chunk.chunkIndex,
    content: chunk.content,
    pageNumber: chunk.pageNumber,
  }));
};
