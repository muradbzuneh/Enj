import { apiClient } from "@/lib/api/client";
import type { SidebarItemConfig, SidebarStats } from "@/lib/guest-auth";
import type { Post } from "@/types";

interface BackendPost {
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
  isFollowingAuthor?: boolean;
}

function normalizePost(data: BackendPost): Post {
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
    isBookmarked: data.isBookmarked ?? false,
    viewCount: data.viewCount ?? 0,
    isFollowingAuthor: data.isFollowingAuthor ?? false,
  };
}

function extractPosts(res: unknown): Post[] {
  if (!res || typeof res !== "object") return [];
  const record = res as Record<string, unknown>;
  const data = record["data"];
  if (Array.isArray(data)) return data.map(normalizePost);
  return [];
}

function extractPagination(res: unknown, fallbackPage: number, fallbackLimit: number) {
  if (!res || typeof res !== "object") {
    return { page: fallbackPage, limit: fallbackLimit, hasMore: false, guestLimited: false };
  }
  const record = res as Record<string, unknown>;
  const p = record["pagination"] as Record<string, unknown> | undefined;
  const page = (p?.["page"] as number) ?? fallbackPage;
  const limit = (p?.["limit"] as number) ?? fallbackLimit;
  const total = p?.["total"] as number | undefined;
  const hasNext = (p?.["hasNextPage"] as boolean) ?? (total !== undefined ? page * limit < total : false);
  const guestLimited = Boolean(p?.["guestLimited"]);
  const previewLimit = p?.["previewLimit"] as number | undefined;
  return { page, limit, hasMore: hasNext, total, guestLimited, previewLimit };
}

export type FeedFilter = "all" | "following";
export type FeedMedia = "all" | "only";

type SidebarResponse = { items: SidebarItemConfig[]; stats: SidebarStats };
const inflightFeed = new Map<string, Promise<{ posts: Post[]; items: Post[]; pagination: ReturnType<typeof extractPagination> }>>();
let inflightSidebar: { key: string; promise: Promise<SidebarResponse> } | null = null;
let cachedSidebar: { key: string; data: SidebarResponse; expiresAt: number } | null = null;

export const feedService = {
  /**
   * `filter="all"` returns every post on the platform ("For You" tab).
   * `filter="following"` returns only posts from people the user follows.
   * `media="only"` restricts the result to posts that carry an image/video.
   */
  async getPersonalized(
    pageOrOpts:
      | number
      | { page?: number; limit?: number; filter?: FeedFilter; media?: FeedMedia },
    limit?: number,
    filter: FeedFilter = "all",
  ): Promise<{ posts: Post[]; items: Post[]; pagination: ReturnType<typeof extractPagination> }> {
    const page = typeof pageOrOpts === "number" ? pageOrOpts : (pageOrOpts.page ?? 1);
    const effectiveLimit = typeof pageOrOpts === "number" ? (limit ?? 20) : (pageOrOpts.limit ?? 20);
    const effectiveFilter =
      typeof pageOrOpts === "number" ? filter : (pageOrOpts.filter ?? filter);
    const effectiveMedia =
      typeof pageOrOpts === "number" ? "all" : (pageOrOpts.media ?? "all");

    const key = `feed:${page}:${effectiveLimit}:${effectiveFilter}:${effectiveMedia}`;
    const existing = inflightFeed.get(key);
    if (existing) return existing;

    const promise = (async () => {
      const res = await apiClient.get("/api/feed", {
        page,
        limit: effectiveLimit,
        filter: effectiveFilter,
        media: effectiveMedia,
      });
      const posts = extractPosts(res);
      const pagination = extractPagination(res, page, effectiveLimit);
      return { posts, items: posts, pagination };
    })().finally(() => {
      inflightFeed.delete(key);
    });

    inflightFeed.set(key, promise);
    return promise;
  },

  async getTrending(
    pageOrOpts: number | { page?: number; limit?: number },
    limit?: number,
  ): Promise<{ posts: Post[]; items: Post[]; pagination: ReturnType<typeof extractPagination> }> {
    const page = typeof pageOrOpts === "number" ? pageOrOpts : (pageOrOpts.page ?? 1);
    const effectiveLimit = typeof pageOrOpts === "number" ? (limit ?? 20) : (pageOrOpts.limit ?? 20);
    const res = await apiClient.get("/api/posts/trending", { page, limit: effectiveLimit });
    const posts = extractPosts(res);
    const pagination = extractPagination(res, page, effectiveLimit);
    return { posts, items: posts, pagination };
  },

  async getLiked(
    pageOrOpts: number | { page?: number; limit?: number },
    limit?: number,
  ): Promise<{ posts: Post[]; items: Post[]; pagination: ReturnType<typeof extractPagination> }> {
    const page = typeof pageOrOpts === "number" ? pageOrOpts : (pageOrOpts.page ?? 1);
    const effectiveLimit = typeof pageOrOpts === "number" ? (limit ?? 20) : (pageOrOpts.limit ?? 20);
    const res = await apiClient.get("/api/posts/liked", { page, limit: effectiveLimit });
    const posts = extractPosts(res);
    const pagination = extractPagination(res, page, effectiveLimit);
    return { posts, items: posts, pagination };
  },

  async getSidebarConfig(viewerKey = "guest"): Promise<SidebarResponse> {
    if (cachedSidebar && cachedSidebar.key === viewerKey && Date.now() < cachedSidebar.expiresAt) {
      return cachedSidebar.data;
    }
    if (inflightSidebar && inflightSidebar.key === viewerKey) {
      return inflightSidebar.promise;
    }

    const promise = (async () => {
      const res = await apiClient.get<{
        data?: { items?: SidebarItemConfig[]; stats?: SidebarStats };
      }>("/api/sidebar");
      const data: SidebarResponse = {
        items: res?.data?.items ?? [],
        stats: res?.data?.stats ?? {
          totalPosts: 0,
          totalReels: 0,
          totalCreators: 0,
          savedCount: 0,
          unreadMessages: 0,
        },
      };
      cachedSidebar = { key: viewerKey, data, expiresAt: Date.now() + 15_000 };
      return data;
    })().finally(() => {
      if (inflightSidebar?.key === viewerKey) {
        inflightSidebar = null;
      }
    });

    inflightSidebar = { key: viewerKey, promise };
    return promise;
  },
};


