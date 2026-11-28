import React, { useState } from 'react';
import { Film, Compass, Send } from '@/components/ui/icons';
import { Button } from '../ui/Button';
import { Logo } from '../ui/Logo';
import { useAuth } from '../../context/AuthContext';
import { saveGuestDraftPost, saveReturnPath } from '../../lib/guest-auth';

export interface GuestWelcomeCardProps {
  onNavigate?: (path: string) => void;
}

export const GuestWelcomeCard: React.FC<GuestWelcomeCardProps> = ({ onNavigate }) => {
  const { openAuthPrompt } = useAuth();
  const [draft, setDraft] = useState('');

  const handleStartPosting = (e: React.FormEvent) => {
    e.preventDefault();
    if (draft.trim()) {
      saveGuestDraftPost(draft);
    }
    openAuthPrompt('post');
  };

  const goAuth = (target: '/signup' | '/login') => {
    saveReturnPath(window.location.pathname + window.location.search);
    if (onNavigate) {
      onNavigate(target);
    } else {
      window.history.pushState({}, '', target);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const navigateTo = (path: string) => {
    if (onNavigate) {
      onNavigate(path);
    } else {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  return (
    <div className="bg-white dark:bg-[#1a1d23] border border-slate-200/80 dark:border-[#2d333b] rounded-2xl p-4 sm:p-5 shadow-xs transition-colors">
      <div className="space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <Logo variant="wordmark" size="sm" />
            <h2 className="text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-[#f3f4f6]">
              Join the conversation on Enj.
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Watch Reels preview below or sign in to share posts, stories, and direct messages.
            </p>
          </div>
        </div>

        {/* Quick Draft Entry */}
        <form onSubmit={handleStartPosting} className="flex items-center gap-2">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Share what you're up to..."
            aria-label="Draft your first post"
            maxLength={280}
            className="flex-1 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-[#2d333b] bg-slate-50 dark:bg-[#121418] px-3.5 py-2.5 text-slate-900 dark:text-[#f3f4f6] placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:bg-white dark:focus:bg-[#16181d] focus:ring-2 focus:ring-[#FF3366]/30 focus:border-[#FF3366] transition-all"
          />
          <Button type="submit" variant="primary" size="sm" className="gap-1.5 px-3.5 py-2.5 shrink-0">
            <Send className="w-3.5 h-3.5" />
            <span>{draft.trim() ? 'Post' : 'Join'}</span>
          </Button>
        </form>

        {/* Actions & Navigation */}
        <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => goAuth('/signup')}
              className="text-xs font-bold text-[#FF3366] hover:underline cursor-pointer"
            >
              Create free account
            </button>
            <span className="text-slate-300 dark:text-zinc-700">·</span>
            <button
              type="button"
              onClick={() => goAuth('/login')}
              className="text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Sign in
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => navigateTo('/reels')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-[#22272e] text-slate-700 dark:text-zinc-300 hover:text-[#FF3366] transition-colors cursor-pointer"
            >
              <Film className="w-3.5 h-3.5" />
              <span>Reels</span>
            </button>
            <button
              type="button"
              onClick={() => navigateTo('/explore')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-[#22272e] text-slate-700 dark:text-zinc-300 hover:text-[#FF3366] transition-colors cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Explore</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
