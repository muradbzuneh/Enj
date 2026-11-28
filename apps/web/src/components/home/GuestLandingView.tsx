import React, { useState, useEffect } from 'react';
import {
  Film,
  Play,
  Heart,
  Lock,
  ArrowRight,
  MessageSquare,
  Bookmark,
  Settings,
  User,
  RefreshCw,
} from '@/components/ui/icons';
import { GuestWelcomeCard } from '../auth/GuestWelcomeCard';
import { MediaImage } from '../post/MediaImage';
import { Avatar } from '../ui/Avatar';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { isVideoMediaUrl, resolveMediaUrl } from '../../lib/resolveMediaUrl';
import {
  DEFAULT_SIDEBAR_ITEMS,
  type SidebarIconKey,
  type SidebarItemConfig,
} from '../../lib/guest-auth';
import type { Post } from '../../types';

export interface GuestLandingViewProps {
  onNavigate?: (path: string) => void;
}

const CARD_ICON_MAP: Partial<Record<SidebarIconKey, React.ElementType>> = {
  messages: MessageSquare,
  saved: Bookmark,
  settings: Settings,
  profile: User,
};

export const GuestLandingView: React.FC<GuestLandingViewProps> = ({ onNavigate }) => {
  const { openAuthPrompt } = useAuth();
  const [reels, setReels] = useState<Post[]>([]);
  const [isLoadingReels, setIsLoadingReels] = useState(true);
  const [lockedFeatures, setLockedFeatures] = useState<SidebarItemConfig[]>(
    DEFAULT_SIDEBAR_ITEMS.filter((item) => item.requiresAuth),
  );

  const navigateTo = (path: string) => {
    if (onNavigate) {
      onNavigate(path);
    } else {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  useEffect(() => {
    let active = true;
    setIsLoadingReels(true);

    Promise.all([
      api.feed.getPersonalized({ page: 1, limit: 5, filter: 'all', media: 'only' }),
      api.feed.getSidebarConfig('guest').catch(() => null),
    ])
      .then(([reelsRes, sidebarRes]) => {
        if (!active) return;
        setReels(reelsRes.posts || []);
        if (sidebarRes && sidebarRes.items.length > 0) {
          setLockedFeatures(sidebarRes.items.filter((i) => i.requiresAuth));
        }
      })
      .catch(() => {
        if (active) setReels([]);
      })
      .finally(() => {
        if (active) setIsLoadingReels(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-5">
      <GuestWelcomeCard onNavigate={navigateTo} />

      {/* Limited Reels Preview from Backend DB */}
      <section className="bg-white dark:bg-[#1a1d23] border border-slate-200/80 dark:border-[#2d333b] rounded-2xl p-4 sm:p-5 shadow-xs space-y-4 transition-colors">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#22272e] text-slate-900 dark:text-white flex items-center justify-center">
              <Film className="w-4 h-4" filled />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-[#f3f4f6]">
                  Reels Preview
                </h2>
                <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                  Free preview
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Preview top community Reels — sign in to unlock the full feed.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigateTo('/reels')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF3366] hover:underline cursor-pointer"
          >
            <span>Open Reels</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {isLoadingReels ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="aspect-[9/16] rounded-2xl bg-slate-100 dark:bg-[#121418] flex items-center justify-center"
              >
                <RefreshCw className="w-4 h-4 text-slate-300 dark:text-zinc-600 animate-spin" />
              </div>
            ))}
          </div>
        ) : reels.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-[#2d333b] p-6 text-center space-y-2">
            <p className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
              No Reels published yet
            </p>
            <button
              type="button"
              onClick={() => openAuthPrompt('post')}
              className="text-xs font-semibold text-[#FF3366] hover:underline cursor-pointer"
            >
              Sign in to publish the first Reel
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {reels.map((reel) => {
              const isVideo = isVideoMediaUrl(reel.mediaUrl);
              const mediaSrc = reel.mediaUrl ? resolveMediaUrl(reel.mediaUrl) : '';

              return (
                <button
                  key={reel.id}
                  type="button"
                  onClick={() => navigateTo(`/reels?reel=${encodeURIComponent(reel.id)}`)}
                  className="group relative aspect-[9/16] rounded-2xl overflow-hidden bg-slate-900 border border-slate-200/60 dark:border-[#2d333b] text-left cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#FF3366]"
                >
                  {isVideo ? (
                    <video
                      src={mediaSrc}
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <MediaImage
                      src={mediaSrc}
                      alt={reel.content || 'Reel preview'}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  )}

                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/25" />

                  <div className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/50 backdrop-blur-sm border border-white/20 flex items-center justify-center text-white">
                    {isVideo ? <Play className="w-4 h-4" /> : <Film className="w-3.5 h-3.5" />}
                  </div>

                  <div className="absolute inset-x-2.5 bottom-2.5 space-y-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Avatar
                        src={reel.author.image}
                        name={reel.author.name || '?'}
                        size="sm"
                        className="w-5 h-5 border border-white/60 shrink-0"
                      />
                      <span className="text-[11px] font-semibold text-white truncate">
                        @{reel.author.username || reel.author.name}
                      </span>
                    </div>
                    {reel.content && (
                      <p className="text-[11px] text-white/85 line-clamp-2 leading-tight">
                        {reel.content}
                      </p>
                    )}
                    <div className="flex items-center gap-1 text-[10px] font-medium text-white/85">
                      <Heart className="w-3 h-3" filled />
                      <span>{reel.likesCount}</span>
                    </div>
                  </div>
                </button>
              );
            })}

            {/* Grounded End Tile */}
            <button
              type="button"
              onClick={() => openAuthPrompt('reels-limit')}
              className="aspect-[9/16] rounded-2xl border border-slate-200 dark:border-[#2d333b] bg-slate-900 dark:bg-[#12151a] text-white p-4 flex flex-col items-center justify-center text-center gap-3 hover:border-[#FF3366] transition-colors cursor-pointer group"
            >
              <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center text-white group-hover:bg-[#FF3366] transition-colors">
                <Lock className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-bold text-white">
                  More on Enj.
                </p>
                <p className="text-[11px] text-zinc-400 leading-snug">
                  Sign in to watch unlimited Reels, like & save
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-white text-slate-900 text-[11px] font-semibold">
                Sign in
              </span>
            </button>
          </div>
        )}
      </section>

      {/* Member Features Explorer */}
      <section className="bg-white dark:bg-[#1a1d23] border border-slate-200/80 dark:border-[#2d333b] rounded-2xl p-4 sm:p-5 shadow-xs space-y-3 transition-colors">
        <div>
          <h3 className="text-sm font-bold tracking-tight text-slate-900 dark:text-[#f3f4f6]">
            Full account tools
          </h3>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Select any tool below or in the sidebar to see what it includes.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {lockedFeatures.map((item) => {
            const Icon = CARD_ICON_MAP[item.iconKey] || Lock;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => openAuthPrompt('sidebar', item.feature)}
                className="flex items-start gap-3 p-3 rounded-xl border border-slate-200/80 dark:border-[#2d333b] bg-slate-50/50 dark:bg-[#121418] hover:border-slate-300 dark:hover:border-[#3d4554] text-left transition-colors cursor-pointer"
              >
                <div className="w-8 h-8 rounded-lg bg-white dark:bg-[#1a1d23] border border-slate-200/80 dark:border-[#2d333b] flex items-center justify-center text-slate-700 dark:text-zinc-200 shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-xs font-semibold text-slate-900 dark:text-[#f3f4f6] truncate">
                      {item.label}
                    </p>
                    <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 line-clamp-1 mt-0.5">
                    {item.feature.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
