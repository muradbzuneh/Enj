import React, { useState, useEffect, useRef, useCallback } from 'react';
import { X, ChevronLeft, ChevronRight, Send, Trash2, Eye } from '@/components/ui/icons';
import { Avatar } from '../ui/Avatar';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../services/api';
import { resolveMediaUrl, isVideoMediaUrl } from '../../lib/resolveMediaUrl';
import { MediaImage } from '../post/MediaImage';
import type { Story } from '../../types';

export interface StoryViewerModalProps {
  isOpen: boolean;
  stories: Story[];
  initialIndex?: number;
  onClose: () => void;
  onStoryDeleted?: (storyId: string) => void;
}

const STORY_DURATION_MS = 5000;
const REACTION_EMOJIS = ['❤️', '🔥', '👏', '😂', '😮', '💯'];
const SWIPE_THRESHOLD = 50;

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
  const [replyText, setReplyText] = useState('');
  const [floatingEmojis, setFloatingEmojis] = useState<{ id: number; emoji: string; x: number }[]>([]);
  const [reactionCount, setReactionCount] = useState(0);
  const [showInsights, setShowInsights] = useState(false);
  const [viewers, setViewers] = useState<Array<{
    id: string;
    name: string;
    username: string | null;
    image?: string | null;
    viewedAt: string;
  }>>([]);
  const [reactions, setReactions] = useState<Array<{
    id: string;
    content: string;
    createdAt: string;
    author: { id: string; name: string; username: string | null; image?: string | null };
  }>>([]);

  const touchStartX = useRef(0);
  const touchStartY = useRef(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const currentStory = stories[currentIndex];

  const goToNext = useCallback(() => {
    if (currentIndex < stories.length - 1) {
      setCurrentIndex((prev) => prev + 1);
      setProgress(0);
    } else {
      onClose();
    }
  }, [currentIndex, stories.length, onClose]);

  const goToPrev = useCallback(() => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
      setProgress(0);
    }
  }, [currentIndex]);

  useEffect(() => {
    setCurrentIndex(initialIndex);
    setProgress(0);
    setShowInsights(false);
  }, [initialIndex, isOpen]);

  useEffect(() => {
    if (isOpen && currentStory) {
      setShowInsights(false);
      if (user) {
        api.stories.markViewed(currentStory.id).catch(() => {});
      }
      api.stories
        .getReactions(currentStory.id)
        .then((r) => {
          setReactions(r);
          setReactionCount(r.length);
        })
        .catch(() => {});
      if (user?.id === currentStory.authorId) {
        api.stories.getViews(currentStory.id).then(setViewers).catch(() => setViewers([]));
      } else {
        setViewers([]);
      }
    }
  }, [isOpen, currentStory?.id, user, currentStory?.authorId]);

  useEffect(() => {
    if (!isOpen || isPaused || showInsights || !currentStory) return;

    const interval = 50;
    const step = (interval / STORY_DURATION_MS) * 100;

    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev + step >= 100) {
          if (currentIndex < stories.length - 1) {
            setCurrentIndex((curr) => curr + 1);
            return 0;
          } else {
            onClose();
            return 100;
          }
        }
        return prev + step;
      });
    }, interval);

    return () => clearInterval(timer);
  }, [isOpen, isPaused, currentIndex, stories.length, onClose, currentStory]);

  if (!isOpen || !currentStory) return null;

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
    setIsPaused(true);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const deltaX = e.changedTouches[0].clientX - touchStartX.current;
    const deltaY = e.changedTouches[0].clientY - touchStartY.current;

    if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > SWIPE_THRESHOLD) {
      if (deltaX < 0) {
        goToNext();
      } else {
        goToPrev();
      }
    }

    setIsPaused(false);
  };

  const handleReact = async (emoji: string) => {
    if (!requireAuth('story-react')) return;
    const id = Date.now();
    const x = Math.random() * 60 + 20;
    setFloatingEmojis((prev) => [...prev, { id, emoji, x }]);
    setReactionCount((prev) => prev + 1);
    try {
      await api.stories.addReaction(currentStory.id, emoji);
    } catch {}
    setTimeout(() => {
      setFloatingEmojis((prev) => prev.filter((item) => item.id !== id));
    }, 1500);
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireAuth('story-react')) return;
    if (!replyText.trim()) return;
    try {
      await api.stories.addReaction(currentStory.id, replyText.trim());
      setReactionCount((prev) => prev + 1);
      showToast('Reply sent', 'success');
    } catch {
      showToast('Failed to send reply', 'error');
    }
    setReplyText('');
  };

  const handleDeleteStory = async () => {
    try {
      await api.stories.delete(currentStory.id);
      showToast('Story deleted', 'info');
      onStoryDeleted?.(currentStory.id);
      if (stories.length <= 1) {
        onClose();
      } else {
        goToNext();
      }
    } catch (err: any) {
      showToast('Failed to delete story', 'error');
    }
  };

  const isOwnStory = user?.id === currentStory.authorId;

  const timeDiffHours = Math.max(
    1,
    Math.round((Date.now() - new Date(currentStory.createdAt).getTime()) / (1000 * 60 * 60))
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center sm:p-6 bg-black/95 sm:bg-black/90 sm:backdrop-blur-md select-none animate-in fade-in duration-200"
      onClick={onClose}
    >
      {/* Floating Reaction Emojis */}
      <div className="absolute inset-0 pointer-events-none z-[60] overflow-hidden">
        {floatingEmojis.map((item) => (
          <div
            key={item.id}
            style={{ left: `${item.x}%`, bottom: '20%' }}
            className="absolute text-5xl animate-bounce"
          >
            {item.emoji}
          </div>
        ))}
      </div>

      {/* Main Container — full screen on mobile, card on desktop */}
      <div
        ref={containerRef}
        className="relative w-full h-full sm:w-full sm:max-w-sm sm:h-[85vh] sm:max-h-[700px] sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col justify-between"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onMouseDown={() => setIsPaused(true)}
        onMouseUp={() => setIsPaused(false)}
      >
        {/* Background gradient or image */}
        <div className={`absolute inset-0 bg-gradient-to-br ${currentStory.gradient} -z-10`} />

        {currentStory.mediaUrl && (
          isVideoMediaUrl(currentStory.mediaUrl) ? (
            <video
              src={resolveMediaUrl(currentStory.mediaUrl)}
              className="absolute inset-0 w-full h-full object-cover -z-[5]"
              autoPlay
              loop
              muted
              playsInline
            />
          ) : (
            <MediaImage
              src={resolveMediaUrl(currentStory.mediaUrl)}
              alt=""
              className="absolute inset-0 w-full h-full object-cover -z-[5]"
            />
          )
        )}

        <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/70 pointer-events-none -z-[3]" />

        {/* Top Segmented Progress Bar */}
        <div className="relative z-20 p-3 pt-3 flex items-center gap-1">
          {stories.map((s, idx) => {
            let widthPercent = 0;
            if (idx < currentIndex) widthPercent = 100;
            else if (idx === currentIndex) widthPercent = progress;

            return (
              <div
                key={s.id}
                className="flex-1 h-[2px] bg-white/30 rounded-full overflow-hidden"
              >
                <div
                  className="h-full bg-white transition-all duration-75 ease-linear"
                  style={{ width: `${widthPercent}%` }}
                />
              </div>
            );
          })}
        </div>

        {/* Author Header */}
        <div className="relative z-20 px-4 flex items-center justify-between text-white">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar src={currentStory.author.image} name={currentStory.author.name} size="sm" />
            <div className="min-w-0">
              <span className="text-[13px] font-bold truncate leading-tight block">
                {currentStory.author.name}
              </span>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-white/60 leading-tight">
                  {timeDiffHours}h ago
                </span>
                {isOwnStory && (
                  <button
                    type="button"
                    onClick={() => setShowInsights((prev) => !prev)}
                    className="text-[10px] text-white/80 hover:text-white leading-tight flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
                    title="View story viewers and replies"
                  >
                    <Eye className="w-3 h-3" />
                    <span>{Math.max(currentStory.viewCount ?? 0, viewers.length)}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {isOwnStory && (
              <button
                type="button"
                onClick={handleDeleteStory}
                className="p-2 rounded-full hover:bg-white/20 text-rose-300 hover:text-white transition-colors cursor-pointer"
                aria-label="Delete your story"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full hover:bg-white/20 text-white transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Center Content & Tap Zones */}
        <div className="relative z-20 flex-1 flex items-center justify-center px-12 text-center text-white">
          {/* Tap navigation hotzones */}
          <div
            className="absolute left-0 top-0 bottom-0 w-1/3 cursor-pointer"
            onClick={goToPrev}
          />
          <div
            className="absolute right-0 top-0 bottom-0 w-1/3 cursor-pointer"
            onClick={goToNext}
          />

          {/* Story Content */}
          <div className="relative z-10 max-w-[260px] pointer-events-none">
            {currentStory.moodEmoji && (
              <div className="text-5xl mb-4 drop-shadow-lg">{currentStory.moodEmoji}</div>
            )}
            {currentStory.textContent && (
              <p
                className={`font-bold drop-shadow-lg ${
                  currentStory.textContent.length < 60
                    ? 'text-2xl sm:text-3xl leading-tight'
                    : 'text-base sm:text-lg leading-relaxed'
                }`}
              >
                {currentStory.textContent}
              </p>
            )}
          </div>
        </div>

        {/* Bottom Reaction & Reply Bar */}
        <div className="relative z-20 p-4 pt-2 bg-gradient-to-t from-black/80 via-black/30 to-transparent space-y-3">
          {/* Reaction Quick Bar */}
          <div className="flex items-center justify-center gap-3">
            {REACTION_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => handleReact(emoji)}
                className="text-2xl hover:scale-125 active:scale-90 transition-transform cursor-pointer p-1"
              >
                {emoji}
              </button>
            ))}
          </div>

          {reactionCount > 0 && (
            <button
              type="button"
              onClick={() => isOwnStory && setShowInsights((prev) => !prev)}
              className={`block mx-auto text-center text-[11px] text-white/70 ${isOwnStory ? 'hover:text-white cursor-pointer underline-offset-2 hover:underline' : ''}`}
            >
              {reactionCount} {reactionCount === 1 ? 'reaction' : 'reactions'}
            </button>
          )}

          {/* Text Reply Input */}
          <form onSubmit={handleSendReply} className="flex items-center gap-2">
            <input
              type="text"
              placeholder={`Reply to ${currentStory.author.name.split(' ')[0]}...`}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              onFocus={() => setIsPaused(true)}
              onBlur={() => setIsPaused(false)}
              className="flex-1 text-sm rounded-full border border-white/30 bg-white/10 px-4 py-2.5 text-white placeholder:text-white/50 focus:outline-none focus:border-white/60 backdrop-blur-sm"
            />
            <button
              type="submit"
              disabled={!replyText.trim()}
              className="w-9 h-9 rounded-full bg-white text-black flex items-center justify-center hover:bg-white/90 active:scale-95 disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Author Story Insights Drawer (Viewers & Replies) */}
        {isOwnStory && showInsights && (
          <div
            className="absolute inset-x-0 bottom-0 top-16 z-30 bg-black/85 backdrop-blur-md p-4 flex flex-col text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-white/15">
              <span className="text-xs font-bold uppercase tracking-wider text-white/80">
                Viewers ({viewers.length}) · Replies ({reactions.length})
              </span>
              <button
                type="button"
                onClick={() => setShowInsights(false)}
                className="p-1 rounded-full hover:bg-white/15 cursor-pointer"
                aria-label="Close insights"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-3 space-y-4">
              <div>
                <p className="text-[11px] font-semibold text-white/60 mb-2">Viewed by</p>
                {viewers.length === 0 ? (
                  <p className="text-xs text-white/40">No viewers yet.</p>
                ) : (
                  <div className="space-y-2">
                    {viewers.map((viewer) => (
                      <div key={viewer.id} className="flex items-center gap-2.5">
                        <Avatar src={viewer.image} name={viewer.name} size="xs" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold truncate">{viewer.name}</p>
                          {viewer.username && (
                            <p className="text-[10px] text-white/50 truncate">@{viewer.username}</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {reactions.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold text-white/60 mb-2">Replies & Reactions</p>
                  <div className="space-y-2">
                    {reactions.map((r) => (
                      <div key={r.id} className="flex items-start gap-2.5 bg-white/10 rounded-xl p-2">
                        <Avatar src={r.author.image} name={r.author.name} size="xs" />
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-semibold truncate">{r.author.name}</p>
                          <p className="text-xs text-white/90 break-words">{r.content}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Desktop Navigation Arrows */}
        {currentIndex > 0 && (
          <button
            type="button"
            onClick={goToPrev}
            className="hidden sm:flex absolute -left-14 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md text-white items-center justify-center cursor-pointer transition-all"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}
        {currentIndex < stories.length - 1 && (
          <button
            type="button"
            onClick={goToNext}
            className="hidden sm:flex absolute -right-14 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md text-white items-center justify-center cursor-pointer transition-all"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>
    </div>
  );
};
