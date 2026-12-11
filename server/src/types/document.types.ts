export type DocumentStatus = "processing" | "completed" | "failed";

export interface DocumentRow {
  id: string;
  user_id: string;
  filename: string;
  original_name: string;
  file_size: string | number;
  mime_type: string;
  status: DocumentStatus;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export interface PublicDocument {
  id: string;
  original_name: string;
  file_size: number;
  mime_type: string;
  status: DocumentStatus;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export interface ExtractedPage {
  pageNumber: number;
  text: string;
}

export interface PdfExtractionResult {
  totalPages: number;
  pages: ExtractedPage[];
  fullText: string;
}

export interface UploadDocumentResult {
  document: PublicDocument;
  totalPages: number;
  chunkCount: number;
}

export interface UploadedDocumentSummary extends PublicDocument {
  total_pages: number;
  chunk_count: number;
}

export interface FailedUploadItem {
  document_id?: string;
  original_name: string;
  message: string;
}

export interface BatchUploadResult {
  uploaded: UploadedDocumentSummary[];
  failed: FailedUploadItem[];
  firstErrorStatusCode?: number;
}
