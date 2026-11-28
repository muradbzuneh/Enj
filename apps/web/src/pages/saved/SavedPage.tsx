/**
 * Saved (Bookmarked) Posts Page for ENJ.
 * Route: /saved
 * Fetches posts bookmarked by the current user via GET /api/bookmarks.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Bookmark, RefreshCw, AlertCircle, LogIn } from '@/components/ui/icons';
import { PostCard } from '../../components/post/PostCard';
import { PostSkeleton } from '../../components/ui/Skeleton';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import type { Post } from '../../types';

export interface SavedPageProps {
  onProfileClick: (username: string | null) => void;
  onCommentClick: (post: Post) => void;
  onEditClick: (post: Post) => void;
  onNavigate: (path: string) => void;
  onHashtagClick?: (tag: string) => void;
}

export const SavedPage: React.FC<SavedPageProps> = ({
  onProfileClick,
  onCommentClick,
  onEditClick,
  onNavigate,
  onHashtagClick,
}) => {
  const { user } = useAuth();
  const [posts, setPosts] = useState<Post[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSavedPosts = useCallback(async () => {
    if (!user) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const res = await api.bookmarks.getSaved(1, 30);
      setPosts(res.posts);
    } catch (err: any) {
      setError(err?.message || 'Failed to load saved posts.');
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchSavedPosts();
  }, [fetchSavedPosts]);

  const handlePostUpdated = (updated: Post) => {
    setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  };

  const handlePostDeleted = (deletedId: string) => {
    setPosts((prev) => prev.filter((p) => p.id !== deletedId));
  };

  if (!user) {
    return (
      <div className="bg-white dark:bg-[#1a1d23] border border-slate-200/80 dark:border-[#2d333b] rounded-2xl p-10 text-center shadow-xs space-y-4 transition-colors">
        <div className="w-12 h-12 rounded-full bg-amber-50 dark:bg-amber-950/40 text-[#FFAA00] flex items-center justify-center mx-auto">
          <Bookmark className="w-6 h-6 fill-current" />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-[#f3f4f6]">
            Sign in to view your saved posts
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 max-w-sm mx-auto">
            Bookmark posts you want to revisit anytime.
          </p>
        </div>
        <Button
          variant="primary"
          size="md"
          onClick={() => onNavigate('/login')}
          className="mx-auto"
        >
          <LogIn className="w-4 h-4 mr-1.5" />
          <span>Sign In</span>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-[#FFAA00] flex items-center justify-center">
            <Bookmark className="w-4 h-4 fill-current" />
          </div>
          <div>
            <h1 className="text-xl font-black tracking-tight text-slate-900 dark:text-[#f3f4f6]">
              Saved Posts
            </h1>
            <p className="text-xs text-slate-500 dark:text-zinc-500">
              Posts you bookmarked for later
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={fetchSavedPosts}
          disabled={isLoading}
          className="gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Refresh</span>
        </Button>
      </div>

      <div className="space-y-4">
        {isLoading ? (
          <div className="space-y-4">
            <PostSkeleton />
            <PostSkeleton />
          </div>
        ) : error ? (
          <div className="bg-white dark:bg-[#1a1d23] border border-rose-200 dark:border-rose-900/40 rounded-2xl p-6 text-center shadow-xs transition-colors">
            <AlertCircle className="w-8 h-8 text-rose-500 mx-auto mb-2" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-[#f3f4f6]">
              Error loading saved posts
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">{error}</p>
            <Button variant="outline" size="sm" onClick={fetchSavedPosts} className="mt-4">
              Try again
            </Button>
          </div>
        ) : posts.length === 0 ? (
          <div className="bg-white dark:bg-[#1a1d23] border border-slate-200/80 dark:border-[#2d333b] rounded-2xl p-12 text-center shadow-xs space-y-3 transition-colors">
            <Bookmark className="w-8 h-8 text-slate-400 dark:text-zinc-600 mx-auto stroke-1" />
            <h3 className="text-base font-bold text-slate-900 dark:text-[#f3f4f6]">
              No saved posts yet
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-sm mx-auto">
              Tap the bookmark icon on any post in your feed or explore page to save it here.
            </p>
            <Button variant="outline" size="sm" onClick={() => onNavigate('/')} className="mt-2">
              Browse Feed
            </Button>
          </div>
        ) : (
          posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              onPostUpdated={handlePostUpdated}
              onPostDeleted={handlePostDeleted}
              onProfileClick={onProfileClick}
              onCommentClick={onCommentClick}
              onEditClick={onEditClick}
              onHashtagClick={onHashtagClick}
            />
          ))
        )}
      </div>
    </div>
  );
};
