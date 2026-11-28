import React, { useState } from 'react';
import {
  MessageSquare,
  Film,
  Bookmark,
  Settings,
  User,
  Home,
  Compass,
  Search,
  Check,
  Lock,
  GoogleIcon,
} from '@/components/ui/icons';
import { Modal } from '../ui/Modal';
import { Logo } from '../ui/Logo';
import { Button } from '../ui/Button';
import { api } from '../../services/api';
import {
  AUTH_PROMPT_COPY,
  saveReturnPath,
  type AuthPromptReason,
  type SidebarFeatureInfo,
  type SidebarIconKey,
} from '../../lib/guest-auth';

export interface GuestAuthModalProps {
  reason: AuthPromptReason | null;
  feature?: SidebarFeatureInfo | null;
  onClose: () => void;
  onNavigate: (path: string) => void;
}

const FEATURE_ICON_MAP: Record<SidebarIconKey, React.ElementType> = {
  home: Home,
  reels: Film,
  explore: Compass,
  messages: MessageSquare,
  saved: Bookmark,
  search: Search,
  settings: Settings,
  profile: User,
};

export const GuestAuthModal: React.FC<GuestAuthModalProps> = ({
  reason,
  feature,
  onClose,
  onNavigate,
}) => {
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const copy = reason ? AUTH_PROMPT_COPY[reason] : AUTH_PROMPT_COPY.general;
  const FeatureIcon = feature?.iconKey ? FEATURE_ICON_MAP[feature.iconKey] : null;

  const title = feature?.title || copy.title;
  const subtitle = feature?.subtitle || copy.subtitle;
  const ctaLabel = feature?.ctaLabel || copy.ctaLabel;

  const goTo = (target: '/signup' | '/login') => {
    saveReturnPath(window.location.pathname + window.location.search);
    onClose();
    onNavigate(target);
  };

  const handleGoogle = async () => {
    setIsGoogleLoading(true);
    try {
      const returnPath = window.location.pathname + window.location.search;
      saveReturnPath(returnPath);
      await api.auth.signInWithGoogle(returnPath);
    } catch {
      setIsGoogleLoading(false);
      goTo('/login');
    }
  };

  return (
    <Modal isOpen={Boolean(reason)} onClose={onClose} maxWidth="sm">
      <div className="space-y-5 text-left">
        {/* Grounded Header Row */}
        {FeatureIcon ? (
          <div className="flex items-start gap-3.5 pr-8">
            <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-[#232833] border border-slate-200/80 dark:border-[#2f3644] flex items-center justify-center text-slate-900 dark:text-white shrink-0">
              <FeatureIcon className="w-5 h-5" filled />
            </div>

            <div className="min-w-0 space-y-1">
              <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                <Lock className="w-3 h-3" />
                <span>Account required</span>
              </div>
              <h3 className="text-lg font-bold tracking-tight text-slate-900 dark:text-[#f3f4f6] leading-snug">
                {title}
              </h3>
              <p className="text-[13px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                {subtitle}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5 pr-8">
            <Logo variant="wordmark" size="sm" />
            <div className="space-y-1">
              <h3 className="text-lg font-bold tracking-tight text-slate-900 dark:text-[#f3f4f6] leading-snug">
                {title}
              </h3>
              <p className="text-[13px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                {subtitle}
              </p>
            </div>
          </div>
        )}

        {/* Clean Feature Definition List (only when triggered from a sidebar / member tool) */}
        {feature && (
          <div className="rounded-xl border border-slate-200/90 dark:border-[#2a2f3a] bg-slate-50/60 dark:bg-[#13161b] divide-y divide-slate-200/70 dark:divide-[#242933]">
            <p className="px-3.5 py-2.5 text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
              {feature.description}
            </p>
            {feature.highlights.length > 0 && (
              <ul className="px-3.5 py-2.5 space-y-2">
                {feature.highlights.map((point) => (
                  <li
                    key={point}
                    className="flex items-start gap-2 text-xs text-slate-700 dark:text-zinc-300"
                  >
                    <Check className="w-4 h-4 text-[#FF3366] shrink-0 mt-0.5" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Primary & Secondary Actions */}
        <div className="space-y-2 pt-1">
          <button
            type="button"
            onClick={() => void handleGoogle()}
            disabled={isGoogleLoading}
            className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-[#2d333b] bg-white dark:bg-[#121418] hover:bg-slate-50 dark:hover:bg-[#22272e] text-sm font-semibold text-slate-800 dark:text-[#f3f4f6] transition-colors cursor-pointer disabled:opacity-60"
          >
            <GoogleIcon className="w-4 h-4" />
            <span>{isGoogleLoading ? 'Connecting...' : 'Continue with Google'}</span>
          </button>

          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={() => goTo('/signup')}
            className="w-full rounded-xl font-semibold"
          >
            {ctaLabel}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="md"
            onClick={() => goTo('/login')}
            className="w-full rounded-xl font-semibold"
          >
            Sign in
          </Button>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200 transition-colors cursor-pointer text-center"
          >
            Not now
          </button>
        </div>
      </div>
    </Modal>
  );
};
