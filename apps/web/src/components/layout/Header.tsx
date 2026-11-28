/**
 * Top Header Component for ENJ.
 * Features:
 * - Official ENJ Brand Logo
 * - Global Instant Search
 * - Theme Switcher (Light / Dark)
 * - User Profile & Quick Actions
 */

import React, { useState } from 'react';
import { Search, LogIn, UserPlus, Plus, LogOut, MessageSquare, Sun, Moon, Monitor, X, Film } from '@/components/ui/icons';
import { Logo } from '../ui/Logo';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { NotificationBell } from '../notifications/NotificationBell';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useTheme } from '../../context/ThemeContext';
import { saveReturnPath } from '../../lib/guest-auth';

export interface HeaderProps {
  onNavigate: (path: string) => void;
  onOpenCompose?: () => void;
  searchQuery?: string;
  onSearchChange?: (val: string) => void;
  onSearchSubmit?: () => void;
  /** The mobile search sheet is owned by the layout so the bottom bar can open it. */
  isSearchOpen?: boolean;
  onOpenSearch?: () => void;
  onCloseSearch?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onNavigate,
  onOpenCompose,
  searchQuery = '',
  onSearchChange,
  onSearchSubmit,
  isSearchOpen: isSearchOpenProp,
  onOpenSearch,
  onCloseSearch,
}) => {
  const { user, signOut } = useAuth();
  const { unreadMessageCount } = useSocket();
  const { theme, isDark, toggleTheme } = useTheme();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [internalSearchOpen, setInternalSearchOpen] = useState(false);
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  const isSearchOpen = isSearchOpenProp ?? internalSearchOpen;
  const setIsSearchOpen = (open: boolean) => {
    setInternalSearchOpen(open);
    if (open) onOpenSearch?.();
    else onCloseSearch?.();
  };

  // Focus the search field as soon as the mobile sheet opens.
  React.useEffect(() => {
    if (isSearchOpen) {
      const timer = setTimeout(() => searchInputRef.current?.focus(), 80);
      return () => clearTimeout(timer);
    }
  }, [isSearchOpen]);

  const handleSearchSubmit = () => {
    setIsSearchOpen(false);
    onSearchSubmit?.();
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      onSearchSubmit?.();
    }
  };

  const handleLogout = async () => {
    setShowLogoutConfirm(true);
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200/80 dark:border-[#2d333b] bg-white/95 dark:bg-[#1a1d23]/90 backdrop-blur-md transition-colors">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
        {/* Brand Logo matching user image */}
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-2 text-left cursor-pointer group focus:outline-none"
            aria-label="ENJ Home"
          >
            <Logo variant="wordmark" size="md" showAura />
          </button>
        </div>

        {/* Global Search Bar - hidden on phones, the icon below opens it */}
        <div className="flex-1 max-w-md mx-4 hidden sm:block">
          <div className="relative flex items-center">
            <Search className="absolute left-3.5 w-4 h-4 text-slate-400 dark:text-zinc-500 pointer-events-none" />
            <input
              type="search"
              placeholder="Search posts..."
              value={searchQuery}
              onChange={(e) => onSearchChange?.(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              onFocus={() => {
                if (window.location.pathname !== '/search') {
                  onNavigate('/search');
                }
              }}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-[#2d333b] bg-slate-50 dark:bg-[#121418] pl-9 pr-4 py-2 text-slate-900 dark:text-[#f3f4f6] placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:bg-white dark:focus:bg-[#16181d] focus:ring-2 focus:ring-[#FF3366]/30 focus:border-[#FF3366] transition-all"
            />
          </div>
        </div>

        {/* Mobile spacer so the header stays balanced */}
        <div className="flex-1 sm:hidden" />

        {/* Right side actions */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Mobile search - opens the full screen search sheet */}
          <button
            type="button"
            onClick={() => setIsSearchOpen(true)}
            className="sm:hidden p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-[#22272e] transition-colors cursor-pointer"
            title="Search"
            aria-label="Search"
            data-testid="mobile-search-button"
          >
            <Search className="w-5 h-5 text-slate-600 dark:text-zinc-400" />
          </button>

          {/* Reels - lives in the header on phones, the bottom bar is full */}
          <button
            type="button"
            onClick={() => onNavigate('/reels')}
            className="sm:hidden p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-[#22272e] transition-colors cursor-pointer"
            title="Reels"
            aria-label="Reels"
          >
            <Film className="w-5 h-5 text-slate-600 dark:text-zinc-400" />
          </button>

          {user ? (
            <>
              {onOpenCompose && (
                <button
                  type="button"
                  onClick={onOpenCompose}
                  className="hidden sm:block p-2 rounded-xl bg-[#FF3366] hover:bg-[#EE2055] text-white shadow-2xs active:scale-95 transition-transform cursor-pointer"
                  title="Post to ENJ"
                  aria-label="Create new post"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                </button>
              )}

              <button
                type="button"
                onClick={handleLogout}
                className="hidden sm:block p-2 rounded-xl bg-[#FF3366] hover:bg-[#EE2055] text-white shadow-2xs active:scale-95 transition-transform cursor-pointer"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>

              <NotificationBell onNavigate={onNavigate} />

              <button
                type="button"
                onClick={() => onNavigate('/messages')}
                className="relative p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-[#22272e] transition-colors cursor-pointer"
                title="Messages"
                aria-label="Messages"
              >
                <MessageSquare className="w-5 h-5 text-slate-600 dark:text-zinc-400" />
                {unreadMessageCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] rounded-full bg-[#FF3366] text-white text-[10px] font-bold flex items-center justify-center px-1">
                    {unreadMessageCount > 99 ? '99+' : unreadMessageCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => onNavigate(`/profile/${user.id}`)}
                className="flex items-center gap-2 p-0.5 rounded-full hover:ring-2 hover:ring-[#FF3366]/50 transition-all cursor-pointer"
                aria-label="View your profile"
              >
                <Avatar src={user.image} name={user.name || user.username} size="sm" />
              </button>
            </>
          ) : (
            <>
              {/* Compact Join pill on phones so mobile guests always have a 1-tap start */}
              <button
                type="button"
                onClick={() => {
                  saveReturnPath(window.location.pathname + window.location.search);
                  onNavigate('/signup');
                }}
                className="sm:hidden inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FF3366] hover:bg-[#EE2055] text-white text-xs font-bold shadow-2xs active:scale-95 transition-transform cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Join</span>
              </button>

              <div className="hidden sm:flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    saveReturnPath(window.location.pathname + window.location.search);
                    onNavigate('/login');
                  }}
                >
                  <LogIn className="w-3.5 h-3.5 mr-1" />
                  <span>Sign in</span>
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    saveReturnPath(window.location.pathname + window.location.search);
                    onNavigate('/signup');
                  }}
                >
                  <UserPlus className="w-3.5 h-3.5 mr-1" />
                  <span>Join</span>
                </Button>
              </div>
            </>
          )}

          {/* Theme switcher - always visible, signed in or not */}
          <button
            type="button"
            onClick={toggleTheme}
            className="relative hidden sm:block p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-[#22272e] transition-colors cursor-pointer"
            title={`Switch to ${isDark ? 'light' : 'dark'} mode`}
            aria-label={`Switch to ${isDark ? 'light' : 'dark'} mode`}
            data-testid="theme-toggle"
          >
            {theme === 'system' ? (
              <Monitor className="w-5 h-5 text-slate-600 dark:text-zinc-400" />
            ) : isDark ? (
              <Moon className="w-5 h-5 text-slate-600 dark:text-zinc-400" />
            ) : (
              <Sun className="w-5 h-5 text-slate-600 dark:text-zinc-400" />
            )}
          </button>
        </div>
      </div>

      <ConfirmDialog
        isOpen={showLogoutConfirm}
        title="Sign out"
        message="Are you sure you want to sign out of your account?"
        confirmLabel="Sign out"
        cancelLabel="Cancel"
        onConfirm={async () => {
          setShowLogoutConfirm(false);
          await signOut();
        }}
        onCancel={() => setShowLogoutConfirm(false)}
      />

      {/* Full screen search sheet for phones */}
      {isSearchOpen && (
        <div className="fixed inset-0 z-50 sm:hidden bg-white dark:bg-[#0f1115] flex flex-col">
          <div className="flex items-center gap-2 px-4 h-16 border-b border-slate-200/80 dark:border-[#2d333b]">
            <div className="relative flex-1 flex items-center">
              <Search className="absolute left-3.5 w-4 h-4 text-slate-400 dark:text-zinc-500 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="search"
                placeholder="Search posts, people, hashtags..."
                value={searchQuery}
                onChange={(e) => onSearchChange?.(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSearchSubmit();
                  if (e.key === 'Escape') setIsSearchOpen(false);
                }}
                className="w-full text-sm rounded-xl border border-slate-200 dark:border-[#2d333b] bg-slate-50 dark:bg-[#121418] pl-9 pr-4 py-2.5 text-slate-900 dark:text-[#f3f4f6] placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:bg-white dark:focus:bg-[#16181d] focus:ring-2 focus:ring-[#FF3366]/30 focus:border-[#FF3366] transition-all"
              />
            </div>
            <button
              type="button"
              onClick={() => setIsSearchOpen(false)}
              className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-[#22272e] transition-colors cursor-pointer"
              aria-label="Close search"
            >
              <X className="w-5 h-5 text-slate-600 dark:text-zinc-400" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            <p className="text-xs text-slate-500 dark:text-zinc-400 text-center py-10">
              {searchQuery
                ? `Search for "${searchQuery}"`
                : 'Search for posts, people and hashtags.'}
            </p>
          </div>

          <div className="p-4 border-t border-slate-200/80 dark:border-[#2d333b]">
            <button
              type="button"
              onClick={handleSearchSubmit}
              disabled={!searchQuery.trim()}
              data-testid="search-submit"
              className="w-full rounded-xl bg-[#FF3366] hover:bg-[#EE2055] disabled:opacity-40 disabled:pointer-events-none text-white text-sm font-bold py-3 transition-colors cursor-pointer"
            >
              Search
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
