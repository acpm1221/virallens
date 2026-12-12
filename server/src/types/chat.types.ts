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
  editFromMessageId?: string;
}

export interface ChatResponseData {
  conversationId: string;
  userMessageId: string;
  assistantMessageId: string;
  userCreatedAt: Date;
  answer: string;
  citations: SourceCitation[];
}

export interface ConversationSummary {
  conversationId: string;
  title: string;
  lastMessageAt: Date;
  messageCount: number;
  isPinned: boolean;
}

export interface StoredChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  citations: SourceCitation[];
  createdAt: Date;
}
