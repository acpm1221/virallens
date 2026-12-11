import { apiRequest, uploadWithProgress } from "@/lib/api-client";
import {
  DeleteDocumentResponse,
  DocumentItem,
  ListDocumentsResponse,
  ReprocessDocumentResponse,
  SingleDocumentResponse,
  UploadDocumentsResponse,
} from "@/types/document.types";

export const documentService = {
  async listDocuments(): Promise<DocumentItem[]> {
    const res = await apiRequest<ListDocumentsResponse>("/api/documents", {
      method: "GET",
    });
    return res.documents;
  },

  async getDocument(id: string): Promise<DocumentItem> {
    const res = await apiRequest<SingleDocumentResponse>(
      `/api/documents/${encodeURIComponent(id)}`,
      { method: "GET" }
    );
    return res.document;
  },

  async uploadDocuments(
    files: File[],
    onProgress?: (percent: number) => void
  ): Promise<UploadDocumentsResponse> {
    const formData = new FormData();
    files.forEach((file) => {
      formData.append("files", file);
    });

    return uploadWithProgress<UploadDocumentsResponse>(
      "/api/documents/upload",
      formData,
      onProgress
    );
  },

  async reprocessDocument(id: string): Promise<ReprocessDocumentResponse> {
    return apiRequest<ReprocessDocumentResponse>(
      `/api/documents/${encodeURIComponent(id)}/reprocess`,
      { method: "POST" }
    );
  },

  async deleteDocument(id: string): Promise<DeleteDocumentResponse> {
    return apiRequest<DeleteDocumentResponse>(
      `/api/documents/${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
  },
};
