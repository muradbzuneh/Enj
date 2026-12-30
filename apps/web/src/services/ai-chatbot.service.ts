import { apiClient } from "@/lib/api/client";
import type {
  AiChatMessageItem,
  AiChatbotTone,
  UserEngagementInsights,
} from "@/types";

export interface AiChatbotInsightsResponse {
  enabled: boolean;
  tone: AiChatbotTone;
  insights: UserEngagementInsights;
}

export interface SendAiChatResponse {
  userMessage: AiChatMessageItem;
  assistantMessage: AiChatMessageItem;
  insights: UserEngagementInsights;
}

export const aiChatbotService = {
  async getInsights(): Promise<AiChatbotInsightsResponse> {
    const res = await apiClient.get<{ data: AiChatbotInsightsResponse }>(
      "/api/ai-chatbot/insights",
    );
    return res.data;
  },

  async getMessages(): Promise<AiChatMessageItem[]> {
    const res = await apiClient.get<{ data: AiChatMessageItem[] }>(
      "/api/ai-chatbot/messages",
    );
    return Array.isArray(res.data) ? res.data : [];
  },

  async sendMessage(
    message: string,
    context?: { page?: string; draftText?: string },
  ): Promise<SendAiChatResponse> {
    const res = await apiClient.post<{ data: SendAiChatResponse }>(
      "/api/ai-chatbot/messages",
      { message, context },
    );
    return res.data;
  },

  async clearMessages(): Promise<void> {
    await apiClient.delete("/api/ai-chatbot/messages");
  },
};
