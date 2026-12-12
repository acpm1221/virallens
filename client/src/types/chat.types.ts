export type ChatRole = "user" | "assistant";

export interface SourceCitation {
  documentId: string;
  documentName: string;
  pageNumber: number | null;
  chunkId: string;
}

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  citations: SourceCitation[];
  createdAt: string;
}

export interface ConversationSummary {
  conversationId: string;
  title: string;
  lastMessageAt: string;
  messageCount: number;
  isPinned: boolean;
}

export interface SendChatPayload {
  conversationId: string | null;
  question: string;
  documentIds?: string[];
  topK?: number;
  editFromMessageId?: string;
}

export interface SendChatResponse {
  success: boolean;
  data: {
    conversationId: string;
    userMessageId?: string;
    assistantMessageId?: string;
    userCreatedAt?: string;
    answer: string;
    citations: SourceCitation[];
  };
}

export interface ListConversationsResponse {
  success: boolean;
  data: {
    conversations: ConversationSummary[];
  };
}

export interface GetConversationMessagesResponse {
  success: boolean;
  data: {
    conversationId: string;
    messages: ChatMessage[];
  };
}
