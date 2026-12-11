export type DocumentStatus = "processing" | "completed" | "failed";

export interface DocumentItem {
  id: string;
  original_name: string;
  file_size: number;
  mime_type: string;
  status: DocumentStatus;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface UploadedDocumentSummary extends DocumentItem {
  total_pages: number;
  chunk_count: number;
}

export interface FailedUploadItem {
  document_id?: string;
  original_name: string;
  message: string;
}

export interface UploadDocumentsResponse {
  success: boolean;
  message: string;
  uploaded_count: number;
  failed_count: number;
  documents: UploadedDocumentSummary[];
  failed: FailedUploadItem[];
}

export interface ListDocumentsResponse {
  success: boolean;
  documents: DocumentItem[];
}

export interface SingleDocumentResponse {
  success: boolean;
  document: DocumentItem;
}

export interface ReprocessDocumentResponse {
  success: boolean;
  message: string;
  document: UploadedDocumentSummary;
}

export interface DeleteDocumentResponse {
  success: boolean;
  message: string;
}
