import { ExtractedPage } from "./document.types";

export interface ChunkConfig {
  chunkSize: number;
  chunkOverlap: number;
}

export interface TextChunk {
  chunkIndex: number;
  content: string;
  pageNumber: number | null;
}

export interface ChunkDocumentInput {
  documentId: string;
  pages: ExtractedPage[];
}

export interface DocumentChunkRecord extends TextChunk {
  documentId: string;
}
