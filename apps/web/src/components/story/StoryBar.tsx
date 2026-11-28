/**
 * StoryBar Component
 * Combines Telegram/Instagram segmented story progress rings with TikTok-style media indicators
 * in a clean horizontal creator tray.
 */

import React, { useMemo, useId } from 'react';
import { Avatar } from '../ui/Avatar';
import { Plus, Eye, Play } from '@/components/ui/icons';
import { useAuth } from '../../context/AuthContext';
import { isVideoMediaUrl } from '../../lib/resolveMediaUrl';
import type { Story } from '../../types';

export interface StoryBarProps {
  stories: Story[];
  onOpenStory: (story: Story, index: number) => void;
  onOpenCreateStory: () => void;
}

interface AuthorStoryGroup {
  authorId: string;
  author: Story['author'];
  representative: Story;
  targetIndex: number;
  segments: boolean[];
  hasUnviewed: boolean;
  hasVideo: boolean;
  maxViews: number;
}

const StorySegmentedRing: React.FC<{
  segments: boolean[];
  size?: number;
}> = ({ segments, size = 68 }) => {
  const gradId = useId();
  const visibleSegments = segments.length > 12 ? segments.slice(0, 12) : segments;
  const count = visibleSegments.length;
  const strokeWidth = 2.5;
  const radius = (size - strokeWidth) / 2 - 1;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="absolute inset-0 pointer-events-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#FF3366" />
          <stop offset="55%" stopColor="#FF6B4A" />
          <stop offset="100%" stopColor="#FFAA00" />
        </linearGradient>
      </defs>

      {count <= 1 ? (
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          stroke={visibleSegments[0] ? undefined : `url(#${gradId})`}
          className={visibleSegments[0] ? 'stroke-slate-300 dark:stroke-[#383e4a]' : undefined}
        />
      ) : (
        visibleSegments.map((isViewed, idx) => {
          const gap = count >= 8 ? 4.2 : 5.5;
          const segLen = Math.max(4, (circumference - count * gap) / count);
          const offset = -(idx * (segLen + gap));

          return (
            <circle
              key={idx}
              cx={center}
              cy={center}
              r={radius}
              fill="none"
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={`${segLen} ${circumference - segLen}`}
              strokeDashoffset={offset}
              transform={`rotate(-90 ${center} ${center})`}
              stroke={isViewed ? undefined : `url(#${gradId})`}
              className={isViewed ? 'stroke-slate-300 dark:stroke-[#383e4a]' : undefined}
            />
          );
        })
      )}
    </svg>
  );
};

export const StoryBar: React.FC<StoryBarProps> = ({
  stories,
  onOpenStory,
  onOpenCreateStory,
}) => {
  const { user } = useAuth();

  const { myGroup, otherGroups } = useMemo(() => {
    const groupsMap = new Map<
      string,
      {
        authorId: string;
        author: Story['author'];
        items: Array<{ story: Story; index: number }>;
      }
    >();

    stories.forEach((story, index) => {
      const existing = groupsMap.get(story.authorId);
      if (existing) {
        existing.items.push({ story, index });
      } else {
        groupsMap.set(story.authorId, {
          authorId: story.authorId,
          author: story.author,
          items: [{ story, index }],
        });
      }
    });

    const toAuthorGroup = (entry: {
      authorId: string;
      author: Story['author'];
      items: Array<{ story: Story; index: number }>;
    }): AuthorStoryGroup => {
      const firstUnviewed = entry.items.find((x) => !x.story.isViewed);
      const chosen = firstUnviewed ?? entry.items[0];
      const segments = entry.items.map((x) => Boolean(x.story.isViewed));
      const maxViews = entry.items.reduce(
        (acc, x) => Math.max(acc, x.story.viewCount ?? 0),
        0,
      );

      return {
        authorId: entry.authorId,
        author: entry.author,
        representative: chosen.story,
        targetIndex: chosen.index,
        segments,
        hasUnviewed: segments.some((viewed) => !viewed),
        hasVideo: isVideoMediaUrl(chosen.story.mediaUrl),
        maxViews,
      };
    };

    let own: AuthorStoryGroup | null = null;
    const others: AuthorStoryGroup[] = [];

    for (const entry of groupsMap.values()) {
      const built = toAuthorGroup(entry);
      if (user && entry.authorId === user.id) {
        own = built;
      } else {
        others.push(built);
      }
    }

    // Unviewed creators first, preserving original feed order within each bucket
    others.sort((a, b) => Number(b.hasUnviewed) - Number(a.hasUnviewed));

    return { myGroup: own, otherGroups: others };
  }, [stories, user]);

  return (
    <section
      aria-label="Stories"
      className="bg-white dark:bg-[#15181e] border border-slate-200/80 dark:border-[#242933] rounded-2xl px-3.5 py-3 shadow-xs transition-colors"
    >
      <div className="flex items-start gap-3.5 overflow-x-auto no-scrollbar py-0.5">
        {/* Your Story Slot */}
        <div className="flex flex-col items-center gap-1.5 shrink-0 w-[72px]">
          <div className="relative w-[68px] h-[68px] flex items-center justify-center">
            {myGroup ? (
              <>
                <StorySegmentedRing segments={myGroup.segments} size={68} />
                <button
                  type="button"
                  onClick={() => onOpenStory(myGroup.representative, myGroup.targetIndex)}
                  aria-label="View your story"
                  className="w-[58px] h-[58px] rounded-full p-[2px] bg-white dark:bg-[#15181e] cursor-pointer transition-transform active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3366]"
                >
                  <Avatar
                    src={user?.image ?? myGroup.author.image}
                    name={user?.name ?? myGroup.author.name}
                    size="lg"
                    className="!w-full !h-full"
                  />
                </button>

                {/* Quick Add Story (+) */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenCreateStory();
                  }}
                  title="Add another story"
                  aria-label="Add another story"
                  className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[#FF3366] hover:bg-[#e11d48] text-white border-2 border-white dark:border-[#15181e] flex items-center justify-center shadow-sm transition-transform hover:scale-105 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                </button>

                {/* View Count Pill when viewed */}
                {myGroup.maxViews > 0 && (
                  <span className="absolute -top-1 -right-1 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-slate-900/85 dark:bg-[#222731] text-white text-[9px] font-semibold border border-white/15 shadow-sm pointer-events-none">
                    <Eye className="w-2.5 h-2.5 text-slate-300" />
                    {myGroup.maxViews}
                  </span>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={onOpenCreateStory}
                aria-label="Add story"
                className="group relative w-[64px] h-[64px] rounded-full border border-dashed border-slate-300 dark:border-[#343b48] hover:border-[#FF3366]/70 dark:hover:border-[#FF3366]/70 p-[3px] flex items-center justify-center cursor-pointer transition-all active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3366]"
              >
                <Avatar
                  src={user?.image}
                  name={user?.name || 'You'}
                  size="lg"
                  className="!w-full !h-full opacity-90 group-hover:opacity-100 transition-opacity"
                />
                <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[#FF3366] group-hover:bg-[#e11d48] text-white border-2 border-white dark:border-[#15181e] flex items-center justify-center shadow-sm transition-transform group-hover:scale-105">
                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                </span>
              </button>
            )}
          </div>

          <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300 truncate max-w-[70px] text-center leading-tight">
            Your story
          </span>
        </div>

        {/* Creator Story Slots */}
        {otherGroups.map((group) => (
          <button
            key={group.authorId}
            type="button"
            onClick={() => onOpenStory(group.representative, group.targetIndex)}
            className="group flex flex-col items-center gap-1.5 shrink-0 w-[72px] cursor-pointer focus:outline-none"
          >
            <div className="relative w-[68px] h-[68px] flex items-center justify-center">
              <StorySegmentedRing segments={group.segments} size={68} />
              <div className="w-[58px] h-[58px] rounded-full p-[2px] bg-white dark:bg-[#15181e] transition-transform duration-150 group-hover:scale-[1.03] group-active:scale-95">
                <Avatar
                  src={group.author.image}
                  name={group.author.name}
                  size="lg"
                  className="!w-full !h-full"
                />
              </div>

              {group.hasVideo ? (
                <span
                  title="Video story"
                  className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-slate-900 dark:bg-[#222731] text-white border-2 border-white dark:border-[#15181e] flex items-center justify-center shadow-sm"
                >
                  <Play filled className="w-2.5 h-2.5 text-[#FF3366] translate-x-[0.5px]" />
                </span>
              ) : group.representative.moodEmoji ? (
                <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-white dark:bg-[#20242d] border border-slate-200 dark:border-[#323846] flex items-center justify-center text-[11px] leading-none shadow-xs">
                  {group.representative.moodEmoji}
                </span>
              ) : null}
            </div>

            <span
              className={`text-[11px] truncate max-w-[70px] text-center leading-tight transition-colors ${
                group.hasUnviewed
                  ? 'font-semibold text-slate-900 dark:text-zinc-100'
                  : 'font-medium text-slate-500 dark:text-zinc-400'
              }`}
            >
              {group.author.username || group.author.name.split(' ')[0]}
            </span>
          </button>
        ))}

        {/* Clean Empty State Prompt when no other stories exist */}
        {stories.length === 0 && (
          <div className="flex items-center self-center pl-2 pr-4 py-2">
            <div className="flex flex-col gap-0.5">
              <p className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
                No active stories right now
              </p>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                Share a photo, short clip, or quick update for the next 24h.
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
