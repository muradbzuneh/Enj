import { apiClient } from "@/lib/api/client";
import type { User } from "@/types";

interface MeResponse {
  status: string;
  user: User | null;
  session?: { id: string; expiresAt: string } | null;
}

export const authService = {
  async getCurrentUser(): Promise<User | null> {
    try {
      const res = await apiClient.get<MeResponse>("/api/me");
      return res.user ?? null;
    } catch (err: any) {
      if (err?.status === 401) return null;
      throw err;
    }
  },

  async signIn(email: string, password: string): Promise<User> {
    const res = await apiClient.post<{ user: User; token?: string }>("/api/auth/sign-in/email", {
      email,
      password,
    });
    return (await this.getCurrentUser()) ?? res.user;
  },

  async signUp(
    email: string,
    password: string,
    name: string,
    username?: string,
  ): Promise<User> {
    const res = await apiClient.post<{ user: User }>("/api/auth/sign-up/email", {
      email,
      password,
      name,
      ...(username ? { username } : {}),
    });
    return (await this.getCurrentUser()) ?? res.user;
  },

  async signOut(): Promise<void> {
    await apiClient.post("/api/auth/sign-out");
  },

  async getAuthConfig(): Promise<{ google: boolean; passwordResetEmail: boolean }> {
    try {
      const res = await apiClient.get<{ google?: boolean; passwordResetEmail?: boolean }>(
        "/api/auth-config",
      );
      return {
        google: Boolean(res?.google),
        passwordResetEmail: Boolean(res?.passwordResetEmail),
      };
    } catch {
      return { google: false, passwordResetEmail: false };
    }
  },

  async signInWithGoogle(callbackPath = "/"): Promise<void> {
    const safePath = callbackPath.startsWith("/") ? callbackPath : "/";
    const origin = window.location.origin;
    const res = await apiClient.post<{ url?: string; redirect?: boolean }>(
      "/api/auth/sign-in/social",
      {
        provider: "google",
        callbackURL: `${origin}${safePath}`,
        errorCallbackURL: `${origin}/login`,
      },
    );
    if (res?.url) {
      window.location.href = res.url;
      return;
    }
    throw new Error("Unable to start Google sign-in.");
  },

  async requestPasswordReset(email: string): Promise<void> {
    await apiClient.post("/api/auth/request-password-reset", {
      email: email.trim(),
      redirectTo: `${window.location.origin}/reset-password`,
    });
  },

  async resetPassword(newPassword: string, token: string): Promise<void> {
    await apiClient.post("/api/auth/reset-password", {
      newPassword,
      token,
    });
  },

  async me(): Promise<User | null> {
    return this.getCurrentUser();
  },

  getDirectoryUsers(): User[] {
    return [];
  },

  async switchPersona(_userId: string): Promise<User> {
    throw new Error("Switch persona is not available in live mode.");
  },
};
