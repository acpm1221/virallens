import { apiRequest } from "@/lib/api-client";
import {
  ChatMessage,
  ConversationSummary,
  GetConversationMessagesResponse,
  ListConversationsResponse,
  SendChatPayload,
  SendChatResponse,
} from "@/types/chat.types";

export const chatService = {
  async listConversations(): Promise<ConversationSummary[]> {
    const res = await apiRequest<ListConversationsResponse>("/api/chat", {
      method: "GET",
    });
    return res.data.conversations;
  },

  async getConversationMessages(conversationId: string): Promise<ChatMessage[]> {
    const res = await apiRequest<GetConversationMessagesResponse>(
      `/api/chat/${encodeURIComponent(conversationId)}`,
      { method: "GET" }
    );
    return res.data.messages;
  },

  async sendMessage(
    payload: SendChatPayload,
    options?: { signal?: AbortSignal }
  ): Promise<SendChatResponse["data"]> {
    const res = await apiRequest<SendChatResponse>("/api/chat", {
      method: "POST",
      body: JSON.stringify(payload),
      signal: options?.signal,
    });
    return res.data;
  },

  async setConversationPinned(
    conversationId: string,
    isPinned: boolean
  ): Promise<{ conversationId: string; isPinned: boolean }> {
    const res = await apiRequest<{
      success: boolean;
      data: { conversationId: string; isPinned: boolean };
    }>(`/api/chat/${encodeURIComponent(conversationId)}/pin`, {
      method: "PATCH",
      body: JSON.stringify({ isPinned }),
    });
    return res.data;
  },

  async deleteConversation(conversationId: string): Promise<void> {
    await apiRequest<{ success: boolean; message: string }>(
      `/api/chat/${encodeURIComponent(conversationId)}`,
      { method: "DELETE" }
    );
  },

  async clearAllConversations(): Promise<void> {
    await apiRequest<{ success: boolean; message: string }>("/api/chat", {
      method: "DELETE",
    });
  },
};
