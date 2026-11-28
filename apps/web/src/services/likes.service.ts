import { apiClient } from "@/lib/api/client";

interface LikeResponse {
  data?: {
    likesCount?: number;
    isLiked?: boolean;
  };
}

export const likesService = {
  async like(postId: string): Promise<{ likesCount: number; isLiked: boolean }> {
    const res = await apiClient.post<LikeResponse>(`/api/posts/${postId}/like`);
    return {
      likesCount: res.data?.likesCount ?? 0,
      isLiked: res.data?.isLiked ?? true,
    };
  },

  async unlike(postId: string): Promise<{ likesCount: number; isLiked: boolean }> {
    const res = await apiClient.delete<LikeResponse>(`/api/posts/${postId}/like`);
    return {
      likesCount: res.data?.likesCount ?? 0,
      isLiked: res.data?.isLiked ?? false,
    };
  },

  async list(postId: string): Promise<unknown[]> {
    const res = await apiClient.get<{ data: unknown[] }>(`/api/posts/${postId}/likes`);
    return Array.isArray(res.data) ? res.data : [];
  },
};
