import { apiClient } from "@/lib/api/client";

export interface ConversationUser {
  id: string;
  name: string;
  username: string | null;
  image?: string | null;
}

export interface ConversationItem {
  id: string;
  otherUser: ConversationUser | null;
  lastMessage: { content: string; createdAt: string; authorName: string } | null;
  unreadCount: number;
  createdAt: string;
}

export interface MessageReplyPreview {
  id: string;
  content: string;
  mediaUrl?: string | null;
  mediaType?: string | null;
  author: { id: string; name: string; username: string | null };
}

export interface MessageItem {
  id: string;
  conversationId?: string;
  content: string;
  mediaUrl?: string | null;
  mediaType?: string | null;
  replyToId?: string | null;
  replyTo?: MessageReplyPreview | null;
  expiresAt?: string | null;
  authorId: string;
  author: ConversationUser;
  read: boolean;
  createdAt: string;
  deliveredAt?: string | null;
  readAt?: string | null;
}

export interface SendMessageOptions {
  content?: string;
  mediaUrl?: string | null;
  mediaType?: "image" | "video" | null;
  replyToId?: string | null;
  expiresInSeconds?: number | null;
}

export const messagesService = {
  async getConversations(): Promise<ConversationItem[]> {
    const res = await apiClient.get<{ data: ConversationItem[] }>("/api/conversations");
    return res.data || [];
  },

  async getConversation(conversationId: string): Promise<ConversationItem | null> {
    try {
      const res = await apiClient.get<{ data: ConversationItem }>(
        `/api/conversations/${conversationId}`,
      );
      return res.data ?? null;
    } catch {
      return null;
    }
  },

  async createConversation(participantId: string): Promise<{ id: string }> {
    const res = await apiClient.post<{ data: { id: string } }>("/api/conversations", { participantId });
    return res.data;
  },

  async getMessages(conversationId: string, page = 1, limit = 50): Promise<{ items: MessageItem[]; total: number }> {
    const res = await apiClient.get<{ data: MessageItem[]; pagination: { total: number } }>(
      `/api/conversations/${conversationId}/messages`,
      { page, limit },
    );
    return { items: res.data || [], total: res.pagination?.total ?? 0 };
  },

  async sendMessage(conversationId: string, input: string | SendMessageOptions): Promise<MessageItem> {
    const payload: SendMessageOptions =
      typeof input === "string" ? { content: input } : input;
    const res = await apiClient.post<{ data: MessageItem }>(
      `/api/conversations/${conversationId}/messages`,
      payload,
    );
    return res.data;
  },

  async deleteMessage(conversationId: string, messageId: string): Promise<void> {
    await apiClient.delete(`/api/conversations/${conversationId}/messages/${messageId}`);
  },
};
