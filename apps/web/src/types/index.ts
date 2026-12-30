/**
 * Centralized TypeScript definitions for the ENJ social media platform frontend.
 * Strictly aligned with backend Prisma models and Better Auth session schema.
 */

export interface User {
  id: string;
  email: string;
  name: string;
  username: string | null;
  image?: string | null;
  bannerUrl?: string | null;
  bio?: string | null;
  website?: string | null;
  location?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export type AudienceSetting = "everyone" | "followers" | "no_one";
export type AiChatbotTone = "growth" | "creative" | "analytical" | "friendly";

export interface UserSettingsData {
  id: string;
  userId: string;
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
}

export interface UserEngagementInsights {
  userId: string;
  displayName: string;
  username: string | null;
  hasBio: boolean;
  followerCount: number;
  followingCount: number;
  postCount: number;
  totalImpressions: number;
  totalLikes: number;
  totalComments: number;
  totalBookmarks: number;
  totalInteractions: number;
  engagementRate: number;
  avgImpressionsPerPost: number;
  mediaPostsCount: number;
  textPostsCount: number;
  mediaAvgImpressions: number;
  textAvgImpressions: number;
  activeStoriesCount: number;
  topPost: {
    id: string;
    contentPreview: string;
    impressions: number;
    likes: number;
    comments: number;
    bookmarks: number;
    hasMedia: boolean;
    createdAt: string;
  } | null;
  topUserHashtags: string[];
  trendingHashtags: string[];
  growthScore: number;
  recommendations: string[];
}

export interface AiChatMessageItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  metadata?: {
    suggestedPostDraft?: string | null;
    actionType?: string;
    quickPrompts?: string[];
  } | null;
  createdAt: string;
}

export interface BlockedAccountItem {
  id: string;
  createdAt: string;
  user: {
    id: string;
    name: string;
    username: string | null;
    image?: string | null;
    bio?: string | null;
  };
}

export interface ActiveSessionItem {
  id: string;
  createdAt: string;
  expiresAt: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  device: string;
  current: boolean;
}

export interface Profile {
  id: string;
  username: string | null;
  name: string;
  bio?: string | null;
  image?: string | null;
  bannerUrl?: string | null;
  website?: string | null;
  location?: string | null;
  postCount: number;
  followerCount: number;
  followingCount: number;
  isFollowing?: boolean;
  isOwnProfile?: boolean;
  createdAt?: string;
  /** Last time the user was seen online. */
  lastSeenAt?: string | null;
}

export interface PostAuthor {
  id: string;
  name: string;
  username: string | null;
  image?: string | null;
}

export interface Post {
  id: string;
  content: string;
  authorId: string;
  createdAt: string;
  updatedAt?: string;
  author: PostAuthor;
  likesCount: number;
  commentsCount: number;
  isLiked?: boolean;
  isBookmarked?: boolean;
  /** True when the signed-in user already follows the author. */
  isFollowingAuthor?: boolean;
  /** How many times the post has been viewed. */
  viewCount?: number;
  mediaUrl?: string | null;
}

export interface Comment {
  id: string;
  content: string;
  postId: string;
  authorId: string;
  createdAt: string;
  updatedAt?: string;
  author: PostAuthor;
}

export interface FollowUserItem {
  id: string;
  username: string | null;
  name: string;
  image?: string | null;
  bio?: string | null;
  isFollowing?: boolean;
  followerCount?: number;
  postCount?: number;
}

export interface Pagination {
  page: number;
  limit: number;
  total?: number;
  hasMore: boolean;
}

export interface FeedResponse {
  posts: Post[];
  pagination?: Pagination;
}

export interface CommentsResponse {
  comments: Comment[];
  pagination?: Pagination;
}

export interface ApiError {
  status: number;
  message: string;
  code?: string;
  errors?: Record<string, string[]>;
  fieldErrors?: Record<string, string>;
}

export interface SessionResponse {
  user: User | null;
  session?: {
    id: string;
    userId: string;
    expiresAt: string;
  } | null;
}

export interface Story {
  id: string;
  authorId: string;
  author: PostAuthor;
  mediaUrl?: string | null;
  textContent?: string;
  gradient: string;
  moodEmoji?: string;
  createdAt: string;
  expiresAt: string;
  isViewed?: boolean;
  viewCount?: number;
}
export interface CreateStoryInput {
  textContent?: string;
  mediaUrl?: string | null;
  gradient: string;
  moodEmoji?: string;
}

export interface Notification {
  id: string;
  type: 'like' | 'comment' | 'follow' | 'system';
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  actor?: {
    id: string;
    username: string;
    name: string;
    image?: string | null;
  };
  post?: {
    id: string;
    content: string;
    authorId: string;
    createdAt: string;
    likesCount: number;
    commentsCount: number;
    isLiked?: boolean;
    mediaUrl?: string | null;
  };
  followStatus?: {
    isFollowing: boolean;
    followerId: string;
  };
}

