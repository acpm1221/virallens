import { DocumentChunkRecord } from "./chunk.types";

export interface EmbeddingConfig {
  model: string;
  dimensions: number;
  batchSize: number;
  maxRetries: number;
  retryDelayMs: number;
}

export interface EmbeddedChunk extends DocumentChunkRecord {
  embedding: number[];
}
