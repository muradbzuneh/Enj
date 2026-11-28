import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Heart,
  MessageCircle,
  Share2,
  Bookmark,
  RefreshCw,
  ChevronUp,
  ChevronDown,
  Video,
  Volume2,
  VolumeX,
  Plus,
  Check,
  Music2,
  Lock,
} from '@/components/ui/icons';
import { Avatar } from '../../components/ui/Avatar';
import { VideoPlayer } from '../../components/post/VideoPlayer';
import { MediaImage } from '../../components/post/MediaImage';
import { ShareDialog } from '../../components/post/ShareDialog';
import { FollowButton } from '../../components/profile/FollowButton';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { resolveMediaUrl, isVideoMediaUrl } from '../../lib/resolveMediaUrl';
import { api } from '../../services/api';
import type { Post } from '../../types';

export interface ReelsPageProps {
  onProfileClick: (identifier: string | null) => void;
  onCommentClick?: (post: Post) => void;
  updatedPost?: Post | null;
}

function isVideoPost(post: Post): boolean {
  return isVideoMediaUrl(post.mediaUrl);
}

function formatCompactCount(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(count);
}

export const ReelsPage: React.FC<ReelsPageProps> = ({
  onProfileClick,
  onCommentClick,
  updatedPost,
}) => {
  const { user, requireAuth, openAuthPrompt } = useAuth();
  const { showToast } = useToast();
  const [posts, setPosts] = useState<Post[]>([]);
  const [guestLimited, setGuestLimited] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [likeAnimating, setLikeAnimating] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [doubleTapLike, setDoubleTapLike] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [expandedCaption, setExpandedCaption] = useState(false);
  const [followBusyId, setFollowBusyId] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const touchStartY = useRef(0);
  const lastTap = useRef(0);
  const wheelLockRef = useRef(0);
  const pageRef = useRef(1);
  const hasMoreRef = useRef(true);

  const fetchPosts = useCallback(
    async (page = 1, append = false) => {
      if (append) setIsLoadingMore(true);
      else setIsLoading(true);
      setError(null);
      try {
        const res = await api.feed.getPersonalized({
          page,
          limit: user ? 12 : 5,
          filter: 'all',
          media: 'only',
        });
        const incoming = res.posts || [];

        if (append) {
          setPosts((prev) => {
            const seen = new Set(prev.map((p) => p.id));
            return [...prev, ...incoming.filter((p) => !seen.has(p.id))];
          });
        } else {
          setPosts(incoming);
          setCurrentIndex(0);
        }

        hasMoreRef.current = res.pagination.hasMore;
        setGuestLimited(Boolean(res.pagination.guestLimited));
        pageRef.current = page;
      } catch (err: any) {
        if (!append) setError(err?.message || 'Failed to load reels');
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
      }
    },
    [user],
  );

  useEffect(() => {
    fetchPosts(1, false);
  }, [fetchPosts]);

  // If guest clicked a specific reel from Home Preview (?reel=<id>), focus it immediately.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reelId = params.get('reel');
    if (reelId && posts.length > 0) {
      const idx = posts.findIndex((p) => p.id === reelId);
      if (idx >= 0) setCurrentIndex(idx);
    }
  }, [posts]);

  useEffect(() => {
    setExpandedCaption(false);
  }, [currentIndex]);

  useEffect(() => {
    if (!updatedPost) return;
    setPosts((prev) =>
      prev.map((p) => (p.id === updatedPost.id ? { ...p, ...updatedPost } : p)),
    );
  }, [updatedPost]);

  const loadMore = useCallback(() => {
    if (!isLoadingMore && hasMoreRef.current && user) {
      fetchPosts(pageRef.current + 1, true);
    }
  }, [fetchPosts, isLoadingMore, user]);

  useEffect(() => {
    if (posts.length > 0 && currentIndex >= posts.length - 3 && hasMoreRef.current && user) {
      loadMore();
    }
  }, [currentIndex, posts.length, loadMore, user]);

  const currentPost = posts[currentIndex];

  const goTo = useCallback(
    (dir: 'next' | 'prev') => {
      setCurrentIndex((prev) => {
        const next = dir === 'next' ? prev + 1 : prev - 1;
        return Math.max(0, Math.min(next, posts.length - 1));
      });
    },
    [posts.length],
  );

  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      if (Math.abs(e.deltaY) < 28) return;
      const now = Date.now();
      if (now - wheelLockRef.current < 320) return;
      wheelLockRef.current = now;
      goTo(e.deltaY > 0 ? 'next' : 'prev');
    },
    [goTo],
  );

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const delta = touchStartY.current - e.changedTouches[0].clientY;
    if (Math.abs(delta) > 45) {
      goTo(delta > 0 ? 'next' : 'prev');
    }
  };

  const handleLike = async () => {
    if (!currentPost) return;
    if (!requireAuth('like')) return;
    setLikeAnimating(true);
    const wasLiked = currentPost.isLiked;
    const prevCount = currentPost.likesCount;

    setPosts((prev) =>
      prev.map((p, i) =>
        i !== currentIndex
          ? p
          : { ...p, isLiked: !wasLiked, likesCount: wasLiked ? prevCount - 1 : prevCount + 1 },
      ),
    );

    try {
      if (wasLiked) await api.likes.unlike(currentPost.id);
      else await api.likes.like(currentPost.id);
    } catch {
      setPosts((prev) =>
        prev.map((p, i) =>
          i !== currentIndex
            ? p
            : { ...p, isLiked: wasLiked, likesCount: prevCount },
        ),
      );
    } finally {
      setTimeout(() => setLikeAnimating(false), 300);
    }
  };

  const handleDoubleTap = () => {
    const now = Date.now();
    if (now - lastTap.current < 280) {
      if (!requireAuth('like')) {
        lastTap.current = now;
        return;
      }
      if (currentPost && !currentPost.isLiked) {
        void handleLike();
      }
      setDoubleTapLike(true);
      setTimeout(() => setDoubleTapLike(false), 750);
    }
    lastTap.current = now;
  };

  const handleBookmark = async () => {
    if (!currentPost) return;
    if (!requireAuth('bookmark')) return;
    const wasBookmarked = currentPost.isBookmarked;

    setPosts((prev) =>
      prev.map((p, i) => (i !== currentIndex ? p : { ...p, isBookmarked: !wasBookmarked })),
    );

    try {
      await api.bookmarks.toggle(currentPost.id);
    } catch {
      setPosts((prev) =>
        prev.map((p, i) => (i !== currentIndex ? p : { ...p, isBookmarked: wasBookmarked })),
      );
    }
  };

  const handleAvatarFollowBadge = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentPost) return;
    if (!requireAuth('follow')) return;
    if (followBusyId || user?.id === currentPost.authorId) return;

    const targetAuthorId = currentPost.authorId;
    const wasFollowing = Boolean(currentPost.isFollowingAuthor);
    const nextFollowing = !wasFollowing;
    setFollowBusyId(targetAuthorId);

    setPosts((prev) =>
      prev.map((p) =>
        p.authorId === targetAuthorId ? { ...p, isFollowingAuthor: nextFollowing } : p,
      ),
    );

    try {
      if (nextFollowing) await api.users.follow(targetAuthorId);
      else await api.users.unfollow(targetAuthorId);
    } catch (err: any) {
      setPosts((prev) =>
        prev.map((p) =>
          p.authorId === targetAuthorId ? { ...p, isFollowingAuthor: wasFollowing } : p,
        ),
      );
      showToast(err?.message || 'Unable to update follow status', 'error');
    } finally {
      setFollowBusyId(null);
    }
  };

  // Preload next reel image so advancing feels instant
  useEffect(() => {
    const nextPost = posts[currentIndex + 1];
    if (!nextPost?.mediaUrl || isVideoMediaUrl(nextPost.mediaUrl)) return;
    const img = new Image();
    img.src = resolveMediaUrl(nextPost.mediaUrl);
  }, [currentIndex, posts]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowDown' || e.key === 'j') goTo('next');
      if (e.key === 'ArrowUp' || e.key === 'k') goTo('prev');
      if (e.key === 'm' || e.key === 'M') {
        setIsMuted((prev) => !prev);
      }
      if (e.key === ' ') {
        const videoEl = containerRef.current?.querySelector('video');
        if (videoEl) {
          e.preventDefault();
          if (videoEl.paused) videoEl.play().catch(() => {});
          else videoEl.pause();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [goTo]);

  const toggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsMuted((prev) => !prev);
  };

  if (isLoading) {
    return (
      <div className="max-w-[440px] mx-auto py-2">
        <div className="aspect-[9/16] w-full max-h-[82vh] rounded-3xl bg-slate-100 dark:bg-[#1a1d23] flex items-center justify-center">
          <RefreshCw className="w-6 h-6 text-slate-400 animate-spin" />
        </div>
      </div>
    );
  }

  if (error || posts.length === 0) {
    return (
      <div className="max-w-[440px] mx-auto py-2">
        <div className="aspect-[9/16] w-full max-h-[82vh] rounded-3xl bg-white dark:bg-[#1a1d23] border border-slate-200/80 dark:border-[#2d333b] flex flex-col items-center justify-center p-8 text-center">
          <Video className="w-8 h-8 text-slate-300 dark:text-zinc-600 mb-3" />
          <p className="text-sm font-medium text-slate-900 dark:text-[#f3f4f6]">
            No reels yet
          </p>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
            Publish a post with a photo or video and it appears here in full-screen Reels.
          </p>
          <button
            type="button"
            onClick={() => fetchPosts(1, false)}
            className="mt-4 text-xs text-[#FF3366] font-semibold hover:underline cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const video = isVideoPost(currentPost);
  const showGuestEndBanner = !user && guestLimited && currentIndex === posts.length - 1;

  return (
    <div className="max-w-[520px] mx-auto py-1 select-none flex items-center justify-center gap-4">
      {/* Main IG + TikTok Vertical Reel Stage */}
      <div className="w-full max-w-[420px]">
        <div
          ref={containerRef}
          className="relative aspect-[9/16] w-full max-h-[80vh] sm:max-h-[84vh] rounded-[28px] overflow-hidden bg-black shadow-2xl border border-black/10 dark:border-white/10"
          onWheel={handleWheel}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onClick={handleDoubleTap}
        >
          {/* Active Reel Media */}
          {video ? (
            <VideoPlayer
              src={resolveMediaUrl(currentPost.mediaUrl!)}
              className="w-full h-full"
              autoPlay
              muted={isMuted}
              variant="reel"
            />
          ) : (
            <MediaImage
              src={resolveMediaUrl(currentPost.mediaUrl!)}
              alt={currentPost.content}
              className="w-full h-full object-cover"
            />
          )}

          {/* Top & bottom readability vignettes */}
          <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/70 via-black/25 to-transparent pointer-events-none z-10" />
          <div className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-black/90 via-black/45 to-transparent pointer-events-none z-10" />

          {/* IG + TikTok Top Overlay Bar */}
          <div className="absolute top-3.5 left-4 right-4 flex items-center justify-between gap-2 z-20">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/40 backdrop-blur-md text-white text-xs font-bold tracking-tight border border-white/15">
                <span className="w-1.5 h-1.5 rounded-full bg-[#FF3366]" />
                Reels
              </span>

              {!user && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openAuthPrompt('reels-limit');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/15 text-white text-[10px] font-semibold hover:bg-[#FF3366] transition-colors cursor-pointer"
                >
                  <Lock className="w-2.5 h-2.5" />
                  <span>Preview</span>
                </button>
              )}
            </div>

            {video && (
              <button
                type="button"
                onClick={toggleMute}
                className="flex items-center gap-1.5 px-2.5 h-8 rounded-full bg-black/45 backdrop-blur-md text-white/95 hover:text-white border border-white/15 transition-colors cursor-pointer"
                aria-label={isMuted ? 'Unmute' : 'Mute'}
                title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
              >
                {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span className="text-[10px] font-semibold hidden sm:inline">
                  {isMuted ? 'Muted' : 'Sound'}
                </span>
              </button>
            )}
          </div>

          {/* Double-tap heart burst */}
          {doubleTapLike && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-50">
              <Heart className="w-24 h-24 fill-[#FF3366] text-white drop-shadow-2xl animate-ping" />
            </div>
          )}

          {/* IG + TikTok Right-Side Vertical Action Rail (No Comments) */}
          <div className="absolute right-3 bottom-7 flex flex-col items-center gap-4 z-20">
            {/* Creator Avatar + Inline Follow Badge (TikTok signature) */}
            <div className="relative mb-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onProfileClick(currentPost.author.username || currentPost.author.id);
                }}
                className="rounded-full p-0.5 bg-gradient-to-tr from-[#FF3366] to-[#FFAA00] cursor-pointer block"
                aria-label={`View ${currentPost.author.name} profile`}
              >
                <Avatar
                  src={currentPost.author.image}
                  name={currentPost.author.name || '?'}
                  size="md"
                  className="w-11 h-11 border-2 border-black"
                />
              </button>

              {(!user || user.id !== currentPost.authorId) && (
                <button
                  type="button"
                  onClick={handleAvatarFollowBadge}
                  aria-label={currentPost.isFollowingAuthor ? 'Following' : 'Follow creator'}
                  className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-5 h-5 rounded-full flex items-center justify-center border-2 border-black shadow-md transition-all cursor-pointer ${
                    currentPost.isFollowingAuthor
                      ? 'bg-emerald-500 text-white'
                      : 'bg-[#FF3366] hover:scale-110 text-white'
                  }`}
                >
                  {currentPost.isFollowingAuthor ? (
                    <Check className="w-3 h-3 stroke-[3]" />
                  ) : (
                    <Plus className="w-3 h-3 stroke-[3]" />
                  )}
                </button>
              )}
            </div>

            {/* Like */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void handleLike();
              }}
              className="flex flex-col items-center gap-1 group cursor-pointer"
              aria-label="Like"
            >
              <div
                className={`w-11 h-11 rounded-full bg-black/40 backdrop-blur-md border border-white/10 flex items-center justify-center transition-transform group-hover:scale-110 ${
                  likeAnimating ? 'scale-125' : ''
                }`}
              >
                <Heart
                  className={`w-5 h-5 transition-colors ${
                    currentPost.isLiked ? 'fill-[#FF3366] text-[#FF3366]' : 'text-white'
                  }`}
                />
              </div>
              <span className="text-[11px] text-white font-semibold drop-shadow tabular-nums">
                {formatCompactCount(currentPost.likesCount)}
              </span>
            </button>

            {/* Comment */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCommentClick?.(currentPost);
              }}
              className="flex flex-col items-center gap-1 group cursor-pointer"
              aria-label="Comments"
            >
              <div className="w-11 h-11 rounded-full bg-black/40 backdrop-blur-md border border-white/10 flex items-center justify-center transition-transform group-hover:scale-110">
                <MessageCircle className="w-5 h-5 text-white" />
              </div>
              <span className="text-[11px] text-white font-semibold drop-shadow tabular-nums">
                {formatCompactCount(currentPost.commentsCount)}
              </span>
            </button>

            {/* Bookmark / Save */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void handleBookmark();
              }}
              className="flex flex-col items-center gap-1 group cursor-pointer"
              aria-label="Save reel"
            >
              <div className="w-11 h-11 rounded-full bg-black/40 backdrop-blur-md border border-white/10 flex items-center justify-center transition-transform group-hover:scale-110">
                <Bookmark
                  className={`w-5 h-5 transition-colors ${
                    currentPost.isBookmarked ? 'fill-[#FFAA00] text-[#FFAA00]' : 'text-white'
                  }`}
                />
              </div>
              <span className="text-[11px] text-white font-semibold drop-shadow">
                {currentPost.isBookmarked ? 'Saved' : 'Save'}
              </span>
            </button>

            {/* Share */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsShareOpen(true);
              }}
              className="flex flex-col items-center gap-1 group cursor-pointer"
              aria-label="Share reel"
            >
              <div className="w-11 h-11 rounded-full bg-black/40 backdrop-blur-md border border-white/10 flex items-center justify-center transition-transform group-hover:scale-110">
                <Share2 className="w-5 h-5 text-white" />
              </div>
              <span className="text-[11px] text-white font-semibold drop-shadow">Share</span>
            </button>
          </div>

          {/* IG + TikTok Bottom-Left Creator, Caption & Audio Pill */}
          <div className="absolute left-4 right-18 bottom-5 z-20 space-y-2.5">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onProfileClick(currentPost.author.username || currentPost.author.id);
                }}
                className="text-left group cursor-pointer"
              >
                <span className="text-sm font-bold text-white drop-shadow group-hover:underline">
                  @{currentPost.author.username || currentPost.author.name || 'creator'}
                </span>
              </button>

              {(!user || user.id !== currentPost.authorId) && (
                <div onClick={(e) => e.stopPropagation()}>
                  <FollowButton
                    userId={currentPost.authorId}
                    initialIsFollowing={currentPost.isFollowingAuthor}
                    onFollowChange={(next) => {
                      setPosts((prev) =>
                        prev.map((p) =>
                          p.authorId === currentPost.authorId
                            ? { ...p, isFollowingAuthor: next }
                            : p,
                        ),
                      );
                    }}
                    size="sm"
                    variant="compact"
                  />
                </div>
              )}
            </div>

            {currentPost.content && (
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  if (currentPost.content.length > 90) {
                    setExpandedCaption((prev) => !prev);
                  }
                }}
                className={currentPost.content.length > 90 ? 'cursor-pointer' : ''}
              >
                <p
                  className={`text-xs sm:text-sm text-white/95 leading-snug drop-shadow ${
                    expandedCaption ? '' : 'line-clamp-2'
                  }`}
                >
                  {currentPost.content}
                </p>
                {currentPost.content.length > 90 && (
                  <span className="text-[11px] font-bold text-white/75 hover:text-white">
                    {expandedCaption ? 'Show less' : '... more'}
                  </span>
                )}
              </div>
            )}

            {/* Original Audio / Reel Format Ticker */}
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-black/40 backdrop-blur-md border border-white/10 text-[11px] font-medium text-white/90 max-w-full">
              <Music2 className={`w-3 h-3 text-[#FFAA00] shrink-0 ${video ? 'animate-spin' : ''}`} />
              <span className="truncate">
                {video ? 'Original Audio' : 'Photo Reel'} · {currentPost.author.name || currentPost.author.username || 'Creator'}
              </span>
            </div>

            {/* Guest End-of-Preview Conversion Banner */}
            {showGuestEndBanner && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex items-center justify-between gap-2 rounded-2xl bg-black/75 backdrop-blur-md border border-white/20 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-white truncate">
                    Keep watching Reels
                  </p>
                  <p className="text-[10px] text-white/75 truncate">
                    Sign in free for unlimited Reels & live updates
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openAuthPrompt('reels-limit')}
                  className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FF3366] hover:bg-[#EE2055] text-white text-[11px] font-semibold cursor-pointer transition-colors"
                >
                  <span>Sign in</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Desktop Vertical Rail Stepper (clean Prev/Next arrows only, no dot strip) */}
      <div className="hidden sm:flex flex-col items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={() => goTo('prev')}
          disabled={currentIndex === 0}
          className="w-10 h-10 rounded-full bg-white dark:bg-[#1a1d23] border border-slate-200 dark:border-[#2d333b] shadow-sm flex items-center justify-center text-slate-700 dark:text-zinc-200 hover:border-[#FF3366] hover:text-[#FF3366] transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
          aria-label="Previous reel"
          title="Previous (Up arrow / K)"
        >
          <ChevronUp className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => {
            if (showGuestEndBanner) {
              openAuthPrompt('reels-limit');
            } else {
              goTo('next');
            }
          }}
          disabled={!showGuestEndBanner && currentIndex >= posts.length - 1}
          className="w-10 h-10 rounded-full bg-white dark:bg-[#1a1d23] border border-slate-200 dark:border-[#2d333b] shadow-sm flex items-center justify-center text-slate-700 dark:text-zinc-200 hover:border-[#FF3366] hover:text-[#FF3366] transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
          aria-label="Next reel"
          title="Next (Down arrow / J)"
        >
          <ChevronDown className="w-5 h-5" />
        </button>
      </div>

      {/* Share dialog */}
      <ShareDialog
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        postUrl={`${window.location.origin}/reels?reel=${currentPost.id}`}
        postContent={currentPost.content}
      />
    </div>
  );
};
