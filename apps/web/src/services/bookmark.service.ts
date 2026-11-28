import { apiClient } from "@/lib/api/client";
import type { Post } from "@/types";

interface BackendSavedPost {
  id: string;
  content: string;
  mediaUrl?: string | null;
  authorId: string;
  createdAt: string;
  updatedAt?: string;
  author: { id: string; name: string; username: string | null; image?: string | null };
  _count?: { comments: number; likes: number };
  isLiked?: boolean;
  isBookmarked?: boolean;
  viewCount?: number;
}

function normalizeSavedPost(data: BackendSavedPost): Post {
  return {
    id: data.id,
    content: data.content,
    mediaUrl: data.mediaUrl ?? null,
    authorId: data.authorId,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    author: data.author,
    likesCount: data._count?.likes ?? 0,
    commentsCount: data._count?.comments ?? 0,
    isLiked: data.isLiked ?? false,
    isBookmarked: data.isBookmarked ?? true,
    viewCount: data.viewCount ?? 0,
  };
}

export const bookmarkService = {
  async toggle(postId: string): Promise<{ isBookmarked: boolean }> {
    const res = await apiClient.post<{ data: { isBookmarked: boolean } }>(`/api/posts/${postId}/bookmark`);
    return res.data;
  },

  async check(postIds: string[]): Promise<Record<string, boolean>> {
    if (postIds.length === 0) return {};
    const res = await apiClient.get<{ data: Record<string, boolean> }>("/api/bookmarks/check", {
      postIds: postIds.join(","),
    });
    return res.data || {};
  },

  async getSaved(
    page = 1,
    limit = 20,
  ): Promise<{ posts: Post[]; pagination: { page: number; limit: number; total?: number; hasMore: boolean } }> {
    const res = await apiClient.get<{
      data?: BackendSavedPost[];
      pagination?: { page: number; limit: number; total: number; totalPages: number };
    }>("/api/bookmarks", { page, limit });
    const rows = Array.isArray(res.data) ? res.data : [];
    const total = res.pagination?.total;
    const totalPages = res.pagination?.totalPages;
    return {
      posts: rows.map(normalizeSavedPost),
      pagination: {
        page: res.pagination?.page ?? page,
        limit: res.pagination?.limit ?? limit,
        ...(total !== undefined ? { total } : {}),
        hasMore: totalPages !== undefined ? page < totalPages : rows.length >= limit,
      },
    };
  },
};
