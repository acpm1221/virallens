export type ChatRole = "user" | "assistant";

export interface SourceCitation {
  documentId: string;
  documentName: string;
  pageNumber: number | null;
  chunkId: string;
}

export interface ChatHistoryMessage {
  id: string;
  role: ChatRole;
  content: string;
  created_at: Date;
}

export interface ChatRequestInput {
  conversationId?: string | null;
  question: string;
  documentIds?: string[];
  topK?: number;
}

export interface ChatResponseData {
  conversationId: string;
  answer: string;
  citations: SourceCitation[];
}
