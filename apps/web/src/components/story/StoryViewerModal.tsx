/**
 * StoryViewerModal Component
 * Telegram + Instagram + TikTok hybrid story player featuring:
 * - Per-author segmented progress bars synced to image timer or video duration
 * - Desktop adjacent prev/next story peek previews
 * - Play/Pause, Hold-to-Pause, Video Mute/Unmute, Share link, Inline Delete Confirm
 * - Bottom caption overlay for media (never blocking center subjects)
 * - Quick emoji bursts, reply composer, and slide-up Viewers & Replies sheet
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Eye,
  Send,
  Trash2,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Share2,
} from '@/components/ui/icons';
import { Avatar } from '../ui/Avatar';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../services/api';
import { isVideoMediaUrl, resolveMediaUrl } from '../../lib/resolveMediaUrl';
import { QUICK_REACTIONS, formatStoryTime } from './storyTheme';
import type { Story } from '../../types';

export interface StoryViewerModalProps {
  isOpen: boolean;
  stories: Story[];
  initialIndex?: number;
  onClose: () => void;
  onStoryDeleted?: (storyId: string) => void;
}

interface StoryReactionItem {
  id: string;
  content: string;
  createdAt: string;
  author: { id: string; name: string; username: string | null; image?: string | null };
}

interface StoryViewerItem {
  id: string;
  name: string;
  username: string | null;
  image?: string | null;
  viewedAt: string;
}

const IMAGE_STORY_DURATION_MS = 5000;

const StoryPeekCard: React.FC<{
  story: Story;
  direction: 'Previous' | 'Next';
  onClick: () => void;
}> = ({ story, direction, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={`${direction} story by ${story.author.name}`}
    className="hidden lg:flex relative w-[164px] h-[292px] rounded-2xl overflow-hidden border border-white/10 bg-[#14171f] opacity-55 hover:opacity-85 hover:scale-[1.02] transition-all cursor-pointer shrink-0 group"
  >
    {story.mediaUrl ? (
      isVideoMediaUrl(story.mediaUrl) ? (
        <video
          src={resolveMediaUrl(story.mediaUrl)}
          muted
          playsInline
          className="w-full h-full object-cover blur-[1px] brightness-75"
        />
      ) : (
        <img
          src={resolveMediaUrl(story.mediaUrl)}
          alt=""
          className="w-full h-full object-cover blur-[1px] brightness-75"
        />
      )
    ) : (
      <div
        className={`w-full h-full bg-gradient-to-br ${story.gradient || 'from-zinc-900 to-black'} opacity-85`}
      />
    )}
    <div className="absolute inset-0 bg-black/45 flex flex-col items-center justify-center gap-2 p-3">
      <Avatar src={story.author.image} name={story.author.name} size="md" />
      <span className="text-xs font-semibold text-white truncate max-w-full">
        {story.author.username || story.author.name}
      </span>
    </div>
  </button>
);

export const StoryViewerModal: React.FC<StoryViewerModalProps> = ({
  isOpen,
  stories,
  initialIndex = 0,
  onClose,
  onStoryDeleted,
}) => {
  const { user, requireAuth } = useAuth();
  const { showToast } = useToast();

  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [progress, setProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isHolding, setIsHolding] = useState(false);
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [showInsights, setShowInsights] = useState(false);
  const [insightsTab, setInsightsTab] = useState<'viewers' | 'replies'>('viewers');
  const [viewsList, setViewsList] = useState<StoryViewerItem[]>([]);
  const [reactions, setReactions] = useState<StoryReactionItem[]>([]);
  const [replyText, setReplyText] = useState('');
  const [isSendingReply, setIsSendingReply] = useState(false);
  const [floatingBursts, setFloatingBursts] = useState<Array<{ id: number; emoji: string; xOffset: number }>>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const holdActivatedRef = useRef(false);
  const markedViewedRef = useRef<Set<string>>(new Set());

  // Sync initial index when opened
  useEffect(() => {
    if (isOpen) {
      const clamped = Math.max(0, Math.min(initialIndex, Math.max(0, stories.length - 1)));
      setCurrentIndex(clamped);
      setProgress(0);
      setIsPaused(false);
      setIsHolding(false);
      setShowInsights(false);
      setConfirmDelete(false);
      setReplyText('');
    }
  }, [isOpen, initialIndex, stories.length]);

  // Clamp index if stories shrink after delete
  useEffect(() => {
    if (isOpen && stories.length > 0 && currentIndex >= stories.length) {
      setCurrentIndex(stories.length - 1);
      setProgress(0);
    }
  }, [isOpen, stories.length, currentIndex]);

  // Lock body scroll while viewer is open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  const safeIndex = Math.max(0, Math.min(currentIndex, Math.max(0, stories.length - 1)));
  const currentStory = stories[safeIndex];
  const prevStory = safeIndex > 0 ? stories[safeIndex - 1] : null;
  const nextStory = safeIndex < stories.length - 1 ? stories[safeIndex + 1] : null;

  const isOwnStory = Boolean(user && currentStory && user.id === currentStory.authorId);
  const isVideo = Boolean(currentStory && isVideoMediaUrl(currentStory.mediaUrl));
  const effectivePaused =
    isPaused || isHolding || isInputFocused || showInsights || confirmDelete || isDeleting;

  // Compute progress segments scoped to the active creator's streak (IG/TG style)
  const { authorSegments, authorSegmentIndex } = useMemo(() => {
    if (!currentStory) return { authorSegments: [] as Story[], authorSegmentIndex: 0 };
    const sameAuthor: Array<{ story: Story; globalIdx: number }> = [];
    stories.forEach((s, idx) => {
      if (s.authorId === currentStory.authorId) {
        sameAuthor.push({ story: s, globalIdx: idx });
      }
    });
    const localIdx = sameAuthor.findIndex((item) => item.globalIdx === safeIndex);
    return {
      authorSegments: sameAuthor.map((item) => item.story),
      authorSegmentIndex: localIdx >= 0 ? localIdx : 0,
    };
  }, [stories, currentStory, safeIndex]);

  const goNext = useCallback(() => {
    setConfirmDelete(false);
    setShowInsights(false);
    if (safeIndex < stories.length - 1) {
      setCurrentIndex((prev) => Math.min(stories.length - 1, prev + 1));
      setProgress(0);
    } else {
      onClose();
    }
  }, [safeIndex, stories.length, onClose]);

  const goPrev = useCallback(() => {
    setConfirmDelete(false);
    setShowInsights(false);
    if (safeIndex > 0) {
      setCurrentIndex((prev) => Math.max(0, prev - 1));
      setProgress(0);
    } else {
      setProgress(0);
      if (videoRef.current) videoRef.current.currentTime = 0;
    }
  }, [safeIndex]);

  // Mark viewed & fetch reactions/views for the active story
  useEffect(() => {
    if (!isOpen || !currentStory) return;
    let active = true;

    if (!currentStory.isViewed && !markedViewedRef.current.has(currentStory.id)) {
      markedViewedRef.current.add(currentStory.id);
      api.stories.markViewed(currentStory.id).catch(() => {});
    }

    api.stories
      .getReactions(currentStory.id)
      .then((data) => {
        if (active) setReactions(data);
      })
      .catch(() => {
        if (active) setReactions([]);
      });

    if (isOwnStory) {
      api.stories
        .getViews(currentStory.id)
        .then((data) => {
          if (active) setViewsList(data);
        })
        .catch(() => {
          if (active) setViewsList([]);
        });
    } else {
      setViewsList([]);
    }

    return () => {
      active = false;
    };
  }, [isOpen, currentStory?.id, isOwnStory]);

  // Auto-advance timer for photo / text stories (video advances via video events)
  useEffect(() => {
    if (!isOpen || !currentStory || isVideo || effectivePaused) return;

    const stepMs = 50;
    const increment = (stepMs / IMAGE_STORY_DURATION_MS) * 100;

    const timer = window.setInterval(() => {
      setProgress((prev) => {
        if (prev + increment >= 100) {
          window.clearInterval(timer);
          return 100;
        }
        return prev + increment;
      });
    }, stepMs);

    return () => window.clearInterval(timer);
  }, [isOpen, currentStory?.id, isVideo, effectivePaused]);

  // Trigger next when image/text progress completes
  useEffect(() => {
    if (isOpen && !isVideo && progress >= 100) {
      goNext();
    }
  }, [isOpen, isVideo, progress, goNext]);

  // Sync HTML5 video play/pause & mute state
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !isVideo || !isOpen) return;
    vid.muted = isMuted;
    if (effectivePaused) {
      vid.pause();
    } else {
      vid.play().catch(() => {});
    }
  }, [effectivePaused, isMuted, isVideo, isOpen, currentStory?.id]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        Boolean(target?.isContentEditable);

      if (e.key === 'Escape') {
        if (confirmDelete) {
          setConfirmDelete(false);
        } else if (showInsights) {
          setShowInsights(false);
        } else {
          onClose();
        }
        return;
      }

      if (isTyping) return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPaused((p) => !p);
      } else if (e.key.toLowerCase() === 'm' && isVideo) {
        setIsMuted((m) => !m);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, confirmDelete, showInsights, isVideo, goNext, goPrev, onClose]);

  if (!isOpen || !currentStory) return null;

  const spawnBurst = (emoji: string) => {
    const id = Date.now() + Math.random();
    const xOffset = Math.round((Math.random() - 0.5) * 32);
    setFloatingBursts((prev) => [...prev.slice(-5), { id, emoji, xOffset }]);
    window.setTimeout(() => {
      setFloatingBursts((prev) => prev.filter((item) => item.id !== id));
    }, 980);
  };

  const handleQuickReact = async (emoji: string) => {
    if (!requireAuth('story-react')) return;
    spawnBurst(emoji);
    try {
      await api.stories.addReaction(currentStory.id, emoji);
      const updated = await api.stories.getReactions(currentStory.id);
      setReactions(updated);
    } catch {
      showToast('Failed to send reaction.', 'error');
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || isSendingReply) return;
    if (!requireAuth('story-react')) return;

    setIsSendingReply(true);
    const message = replyText.trim();
    try {
      await api.stories.addReaction(currentStory.id, message);
      setReplyText('');
      const updated = await api.stories.getReactions(currentStory.id);
      setReactions(updated);
      showToast(`Sent reply to @${currentStory.author.username || currentStory.author.name}`, 'success');
    } catch {
      showToast('Could not send reply.', 'error');
    } finally {
      setIsSendingReply(false);
    }
  };

  const handleShareStory = async () => {
    const handle = currentStory.author.username || currentStory.author.id;
    const shareUrl = `${window.location.origin}/profile/${handle}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${currentStory.author.name} on ENJ`,
          url: shareUrl,
        });
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      showToast('Story profile link copied.', 'success');
    } catch {
      // Ignore user-cancelled share dialog
    }
  };

  const handleDeleteConfirmed = async () => {
    if (isDeleting) return;
    setIsDeleting(true);
    try {
      await api.stories.delete(currentStory.id);
      onStoryDeleted?.(currentStory.id);
      showToast('Story deleted.', 'success');
      if (stories.length <= 1) {
        onClose();
      } else if (safeIndex >= stories.length - 1) {
        setCurrentIndex((prev) => Math.max(0, prev - 1));
      }
      setConfirmDelete(false);
    } catch {
      showToast('Could not delete story.', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  // Hold-to-pause / tap-to-step gesture handlers on stage
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, input, textarea, a')) return;
    holdActivatedRef.current = false;
    holdTimerRef.current = window.setTimeout(() => {
      holdActivatedRef.current = true;
      setIsHolding(true);
    }, 160);
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (holdActivatedRef.current) {
      setIsHolding(false);
      holdActivatedRef.current = false;
      return;
    }
    if ((e.target as HTMLElement).closest('button, input, textarea, a')) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const clickRatio = (e.clientX - rect.left) / rect.width;
    if (clickRatio < 0.32) {
      goPrev();
    } else {
      goNext();
    }
  };

  const handleStagePointerCancel = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setIsHolding(false);
    holdActivatedRef.current = false;
  };

  const resolvedMedia = currentStory.mediaUrl ? resolveMediaUrl(currentStory.mediaUrl) : '';
  const totalViewers = viewsList.length > 0 ? viewsList.length : currentStory.viewCount ?? 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/92 backdrop-blur-md select-none"
      role="dialog"
      aria-modal="true"
      aria-label={`Story by ${currentStory.author.name}`}
    >
      {/* Top-Right Modal Close Button (Desktop backdrop) */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close stories"
        className="hidden lg:flex fixed top-5 right-6 z-40 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center transition-colors cursor-pointer"
      >
        <X className="w-5 h-5" />
      </button>

      {/* Main Carousel Stage with Desktop Peek Previews */}
      <div className="relative w-full h-full flex items-center justify-center gap-6 px-2 sm:px-6">
        {/* Desktop Left Peek Card */}
        {prevStory && <StoryPeekCard story={prevStory} direction="Previous" onClick={goPrev} />}

        {/* Prev Arrow */}
        <button
          type="button"
          onClick={goPrev}
          disabled={safeIndex === 0}
          aria-label="Previous story"
          className="hidden md:flex w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center transition-all cursor-pointer disabled:opacity-20 disabled:cursor-default shrink-0"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        {/* Center 9:16 Active Story Frame */}
        <div
          onPointerDown={handleStagePointerDown}
          onPointerUp={handleStagePointerUp}
          onPointerCancel={handleStagePointerCancel}
          className={`relative w-full max-w-[420px] h-full sm:h-[88vh] sm:max-h-[780px] sm:rounded-[24px] overflow-hidden shadow-2xl border border-white/10 flex flex-col justify-between bg-gradient-to-br ${
            currentStory.gradient || 'from-[#0f172a] via-[#1e293b] to-[#090d16]'
          }`}
        >
          {/* Media Background Layer */}
          {resolvedMedia && (
            <>
              {isVideo ? (
                <video
                  ref={videoRef}
                  src={resolvedMedia}
                  autoPlay
                  playsInline
                  muted={isMuted}
                  onTimeUpdate={(e) => {
                    const vid = e.currentTarget;
                    if (vid.duration && Number.isFinite(vid.duration)) {
                      setProgress(Math.min(99.5, (vid.currentTime / vid.duration) * 100));
                    }
                  }}
                  onEnded={goNext}
                  className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                />
              ) : (
                <img
                  src={resolvedMedia}
                  alt={currentStory.textContent || `Story by ${currentStory.author.name}`}
                  className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                />
              )}
              <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/75 via-black/30 to-transparent pointer-events-none" />
              <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/85 via-black/45 to-transparent pointer-events-none" />
            </>
          )}

          {/* Top Bar: Segmented Streak Progress + Creator Info + Player Controls */}
          <div className="relative z-20 px-3.5 pt-3 flex flex-col gap-2.5">
            {/* Segmented Bars for Current Author */}
            <div className="flex items-center gap-1">
              {authorSegments.map((seg, idx) => {
                const widthPct =
                  idx < authorSegmentIndex ? 100 : idx === authorSegmentIndex ? progress : 0;
                return (
                  <div
                    key={seg.id}
                    className="h-[2.5px] flex-1 rounded-full bg-white/25 overflow-hidden"
                  >
                    <div
                      className="h-full bg-white rounded-full transition-[width] duration-75 ease-linear"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                );
              })}
            </div>

            {/* Creator & Actions Row */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar
                  src={currentStory.author.image}
                  name={currentStory.author.name}
                  size="sm"
                  className="ring-1 ring-white/25"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[13px] font-bold text-white truncate drop-shadow-sm">
                      {currentStory.author.name}
                    </span>
                    <span className="text-[11px] font-medium text-white/70 shrink-0">
                      {formatStoryTime(currentStory.createdAt)}
                    </span>
                  </div>
                  {currentStory.author.username && (
                    <p className="text-[11px] text-white/65 truncate">
                      @{currentStory.author.username}
                    </p>
                  )}
                </div>
                {currentStory.moodEmoji && (
                  <span className="text-sm leading-none px-1.5 py-0.5 rounded-full bg-black/35 backdrop-blur-sm border border-white/15 shrink-0">
                    {currentStory.moodEmoji}
                  </span>
                )}
              </div>

              {/* Player Controls */}
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsPaused((p) => !p)}
                  aria-label={effectivePaused ? 'Play story' : 'Pause story'}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-white/90 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
                >
                  {effectivePaused ? <Play filled className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                </button>

                {isVideo && (
                  <button
                    type="button"
                    onClick={() => setIsMuted((m) => !m)}
                    aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-white/90 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
                  >
                    {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleShareStory}
                  aria-label="Share story"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-white/90 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                </button>

                {isOwnStory && !confirmDelete && (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    aria-label="Delete story"
                    className="w-8 h-8 rounded-full flex items-center justify-center text-white/80 hover:text-rose-400 hover:bg-rose-500/15 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close story viewer"
                  className="lg:hidden w-8 h-8 rounded-full flex items-center justify-center text-white/90 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Inline Delete Confirmation Pill */}
            {confirmDelete && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-black/80 backdrop-blur-md border border-rose-500/40 text-xs">
                <span className="font-medium text-white">Delete this story?</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    disabled={isDeleting}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-200 font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteConfirmed}
                    disabled={isDeleting}
                    className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {isDeleting ? 'Deleting...' : 'Delete'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Center Canvas: Text-Only Story Typography */}
          {!resolvedMedia && currentStory.textContent && (
            <div className="relative z-10 flex-1 flex items-center justify-center px-7 py-6 text-center pointer-events-none">
              <p className="text-2xl sm:text-[26px] font-bold leading-snug tracking-tight text-white break-words whitespace-pre-wrap drop-shadow-sm">
                {currentStory.textContent}
              </p>
            </div>
          )}

          {/* Smooth Floating Emoji Reaction Bursts */}
          <div className="pointer-events-none fixed sm:absolute bottom-24 right-8 z-30">
            {floatingBursts.map((burst) => (
              <span
                key={burst.id}
                style={{ marginLeft: `${burst.xOffset}px` }}
                className="block text-3xl animate-story-reaction select-none"
              >
                {burst.emoji}
              </span>
            ))}
          </div>

          {/* Bottom Section: Media Bottom Caption + Action Dock */}
          <div className="relative z-20 px-3.5 pb-3.5 pt-2 flex flex-col gap-2.5">
            {/* Telegram / TikTok Bottom Caption when Media is Attached */}
            {resolvedMedia && currentStory.textContent && (
              <div className="px-3.5 py-2.5 rounded-xl bg-black/50 backdrop-blur-md border border-white/10 pointer-events-none">
                <p className="text-[13px] font-medium text-white leading-snug break-words whitespace-pre-wrap">
                  {currentStory.textContent}
                </p>
              </div>
            )}

            {isOwnStory ? (
              /* Author Footer: Viewers & Replies Pill */
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowInsights(true)}
                  className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/15 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  {viewsList.length > 0 && (
                    <span className="flex -space-x-1.5">
                      {viewsList.slice(0, 3).map((viewer) => (
                        <Avatar
                          key={viewer.id}
                          src={viewer.image}
                          name={viewer.name}
                          size="xs"
                          className="!w-5 !h-5 ring-1 ring-black"
                        />
                      ))}
                    </span>
                  )}
                  <Eye className="w-4 h-4 text-zinc-200" />
                  <span>
                    {totalViewers} {totalViewers === 1 ? 'view' : 'views'}
                  </span>
                  {reactions.length > 0 && (
                    <span className="text-zinc-300 border-l border-white/20 pl-2">
                      {reactions.length} {reactions.length === 1 ? 'reply' : 'replies'}
                    </span>
                  )}
                </button>
              </div>
            ) : (
              /* Viewer Footer: Quick Reactions + Reply Input */
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between px-1">
                  {QUICK_REACTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleQuickReact(emoji)}
                      aria-label={`React with ${emoji}`}
                      className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 hover:scale-115 active:scale-95 flex items-center justify-center text-lg transition-all cursor-pointer"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleSendReply} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={replyText}
                    onFocus={() => setIsInputFocused(true)}
                    onBlur={() => setIsInputFocused(false)}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={`Reply to ${currentStory.author.username ? `@${currentStory.author.username}` : currentStory.author.name}...`}
                    maxLength={180}
                    className="flex-1 h-10 px-4 rounded-full bg-black/50 backdrop-blur-md border border-white/20 focus:border-[#FF3366] text-xs text-white placeholder:text-white/60 outline-none transition-colors"
                  />
                  {replyText.trim() && (
                    <button
                      type="submit"
                      disabled={isSendingReply}
                      aria-label="Send reply"
                      className="w-10 h-10 rounded-full bg-[#FF3366] hover:bg-[#e11d48] text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  )}
                </form>
              </div>
            )}
          </div>

          {/* Author Slide-Up Sheet: Viewers & Replies */}
          {isOwnStory && showInsights && (
            <div className="absolute inset-0 z-30 bg-[#111318]/96 backdrop-blur-md flex flex-col">
              <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setInsightsTab('viewers')}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      insightsTab === 'viewers'
                        ? 'bg-white text-slate-900'
                        : 'text-zinc-400 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    Seen by ({viewsList.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setInsightsTab('replies')}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      insightsTab === 'replies'
                        ? 'bg-white text-slate-900'
                        : 'text-zinc-400 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    Replies ({reactions.length})
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowInsights(false)}
                  aria-label="Close viewers sheet"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
                {insightsTab === 'viewers' ? (
                  viewsList.length === 0 ? (
                    <div className="h-44 flex flex-col items-center justify-center text-center text-zinc-500">
                      <Eye className="w-7 h-7 mb-2 opacity-60" />
                      <p className="text-xs font-medium text-zinc-300">No viewers yet</p>
                      <p className="text-[11px] text-zinc-500 mt-0.5">
                        People who open your story will appear here.
                      </p>
                    </div>
                  ) : (
                    viewsList.map((viewer) => (
                      <div
                        key={viewer.id}
                        className="flex items-center justify-between gap-3 py-1.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar src={viewer.image} name={viewer.name} size="sm" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">
                              {viewer.name}
                            </p>
                            {viewer.username && (
                              <p className="text-[11px] text-zinc-400 truncate">
                                @{viewer.username}
                              </p>
                            )}
                          </div>
                        </div>
                        <span className="text-[11px] text-zinc-500 shrink-0">
                          {formatStoryTime(viewer.viewedAt)}
                        </span>
                      </div>
                    ))
                  )
                ) : reactions.length === 0 ? (
                  <div className="h-44 flex flex-col items-center justify-center text-center text-zinc-500">
                    <p className="text-xs font-medium text-zinc-300">No replies yet</p>
                    <p className="text-[11px] text-zinc-500 mt-0.5">
                      Quick reactions and replies to this story show up here.
                    </p>
                  </div>
                ) : (
                  reactions.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-3 p-2.5 rounded-xl bg-white/[0.04] border border-white/5"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <Avatar src={item.author.image} name={item.author.name} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-white truncate">
                              {item.author.name}
                            </span>
                            <span className="text-[10px] text-zinc-500">
                              {formatStoryTime(item.createdAt)}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-200 mt-0.5 break-words">
                            {item.content}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Next Arrow */}
        <button
          type="button"
          onClick={goNext}
          disabled={safeIndex >= stories.length - 1}
          aria-label="Next story"
          className="hidden md:flex w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center transition-all cursor-pointer disabled:opacity-20 disabled:cursor-default shrink-0"
        >
          <ChevronRight className="w-5 h-5" />
        </button>

        {/* Desktop Right Peek Card */}
        {nextStory && <StoryPeekCard story={nextStory} direction="Next" onClick={goNext} />}
      </div>
    </div>
  );
};
