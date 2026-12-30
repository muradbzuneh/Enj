import { apiClient, API_BASE_URL, ensureApiBaseUrl } from "@/lib/api/client";
import type {
  ActiveSessionItem,
  AiChatbotTone,
  AudienceSetting,
  BlockedAccountItem,
  UserSettingsData,
} from "@/types";

export interface SettingsBundle {
  settings: UserSettingsData;
  profile: {
    id: string;
    name: string;
    username: string | null;
    email: string;
    image?: string | null;
    bannerUrl?: string | null;
    website?: string | null;
    location?: string | null;
    createdAt: string;
  };
  authMethods?: {
    hasPassword: boolean;
    hasGoogle: boolean;
    providers: string[];
  };
}

export type UpdateSettingsInput = Partial<{
  privateAccount: boolean;
  whoCanMessage: AudienceSetting;
  whoCanComment: AudienceSetting;
  showActivityStatus: boolean;
  allowMentions: boolean;
  allowTags: boolean;
  notifyLikes: boolean;
  notifyComments: boolean;
  notifyFollows: boolean;
  notifyMessages: boolean;
  notifyMentions: boolean;
  notifyStories: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  autoplayVideos: boolean;
  dataSaver: boolean;
  aiChatbotEnabled: boolean;
  aiChatbotTone: AiChatbotTone;
}>;

export const settingsService = {
  async getSettings(): Promise<SettingsBundle> {
    const res = await apiClient.get<{ data: SettingsBundle }>("/api/settings");
    return res.data;
  },

  async updateSettings(input: UpdateSettingsInput): Promise<UserSettingsData> {
    const res = await apiClient.patch<{ data: UserSettingsData }>("/api/settings", input);
    return res.data;
  },

  async getBlockedUsers(): Promise<BlockedAccountItem[]> {
    const res = await apiClient.get<{ data: BlockedAccountItem[] }>("/api/settings/blocked");
    return Array.isArray(res.data) ? res.data : [];
  },

  async blockUser(userId: string): Promise<void> {
    await apiClient.post(`/api/settings/blocked/${userId}`);
  },

  async unblockUser(userId: string): Promise<void> {
    await apiClient.delete(`/api/settings/blocked/${userId}`);
  },

  async getSessions(): Promise<ActiveSessionItem[]> {
    const res = await apiClient.get<{ data: ActiveSessionItem[] }>("/api/settings/sessions");
    return Array.isArray(res.data) ? res.data : [];
  },

  async revokeSession(sessionId: string): Promise<void> {
    await apiClient.delete(`/api/settings/sessions/${sessionId}`);
  },

  async revokeOtherSessions(): Promise<{ revoked: number }> {
    const res = await apiClient.delete<{ data: { revoked: number } }>("/api/settings/sessions");
    return res.data;
  },

  async changePassword(input: {
    currentPassword: string;
    newPassword: string;
    revokeOtherSessions?: boolean;
  }): Promise<void> {
    await apiClient.post("/api/settings/password", input);
  },

  async exportData(): Promise<Blob> {
    await ensureApiBaseUrl();
    const url = API_BASE_URL
      ? `${API_BASE_URL}/api/settings/export`
      : "/api/settings/export";
    const res = await fetch(url, { credentials: "include" });
    if (!res.ok) {
      throw new Error("Unable to export account data");
    }
    return res.blob();
  },

  async deleteAccount(input: { confirm: "DELETE"; password?: string }): Promise<void> {
    await ensureApiBaseUrl();
    const url = API_BASE_URL
      ? `${API_BASE_URL}/api/settings/account`
      : "/api/settings/account";
    const res = await fetch(url, {
      method: "DELETE",
      credentials: "include",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const payload = await res.json().catch(() => null);
      throw new Error(payload?.message || "Unable to delete account");
    }
  },
};
