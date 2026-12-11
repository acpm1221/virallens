export interface SearchRequestInput {
  question: string;
  documentIds?: string[];
  topK?: number;
}

export interface RetrievalConfig {
  defaultTopK: number;
  maxTopK: number;
  minSimilarity: number;
}

export interface SearchResultRow {
  chunk_id: string;
  document_id: string;
  document_name: string;
  content: string;
  page_number: number | null;
  similarity: number | string;
}

export interface SearchChunkResult {
  chunkId: string;
  documentId: string;
  documentName: string;
  content: string;
  pageNumber: number | null;
  similarity: number;
}

export interface SearchDocumentsResponseData {
  results: SearchChunkResult[];
  totalResults: number;
}
