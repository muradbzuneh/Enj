/**
 * Left Sidebar Navigation Component for ENJ.
 * Icons: Home, Explore, Likes, Search, Settings, Profile
 */

import React, { useState, useEffect } from 'react';
import {
  Home,
  Compass,
  Film,
  Search,
  Settings,
  User,
  LogOut,
  LogIn,
  MessageSquare,
  Bookmark,
  Lock,
} from '@/components/ui/icons';
import { Avatar } from '../ui/Avatar';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { api } from '../../services/api';
import {
  DEFAULT_SIDEBAR_ITEMS,
  saveReturnPath,
  type SidebarIconKey,
  type SidebarItemConfig,
} from '../../lib/guest-auth';

export interface SidebarNavProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  onOpenCompose?: () => void;
}

const SIDEBAR_ICON_MAP: Record<SidebarIconKey, React.ElementType> = {
  home: Home,
  reels: Film,
  explore: Compass,
  messages: MessageSquare,
  saved: Bookmark,
  search: Search,
  settings: Settings,
  profile: User,
};

export const SidebarNav: React.FC<SidebarNavProps> = ({
  currentPath,
  onNavigate,
}) => {
  const { user, signOut, openAuthPrompt } = useAuth();
  const { unreadMessageCount } = useSocket();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [navItems, setNavItems] = useState<SidebarItemConfig[]>(DEFAULT_SIDEBAR_ITEMS);

  useEffect(() => {
    let active = true;
    api.feed
      .getSidebarConfig(user?.id ?? 'guest')
      .then((res) => {
        if (active && res.items.length > 0) {
          setNavItems(res.items);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.id]);

  return (
    <>
    <aside className="w-60 shrink-0 sticky top-20 flex flex-col justify-between h-[calc(100vh-6rem)] pb-10 hidden md:flex">
      <div className="space-y-4">
        {/* Navigation list */}
        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = SIDEBAR_ICON_MAP[item.iconKey] || Home;
            const resolvedPath =
              item.iconKey === 'profile' && user ? `/profile/${user.id}` : item.path;
            const isLockedForGuest = item.requiresAuth && !user;
            const isActive =
              !isLockedForGuest &&
              (resolvedPath === '/'
                ? currentPath === '/'
                : item.exact
                  ? currentPath === resolvedPath
                  : currentPath.startsWith(resolvedPath));

            const handleClick = () => {
              if (isLockedForGuest) {
                openAuthPrompt('sidebar', item.feature);
                return;
              }
              onNavigate(resolvedPath);
            };

            const badgeCount =
              item.iconKey === 'messages' && user
                ? unreadMessageCount
                : (item.badgeCount ?? 0);

            return (
              <button
                key={item.key}
                type="button"
                onClick={handleClick}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer text-left ${
                  isActive
                    ? 'bg-slate-100 dark:bg-[#1e2229] text-slate-900 dark:text-white font-semibold'
                    : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-100/70 dark:hover:bg-[#1a1d23] hover:text-slate-900 dark:hover:text-[#f3f4f6]'
                }`}
              >
                <Icon
                  filled={isActive}
                  className={`w-5 h-5 shrink-0 transition-colors ${
                    isActive
                      ? 'text-[#FF3366]'
                      : 'text-slate-500 dark:text-zinc-400'
                  }`}
                />
                <span className="flex-1">{item.label}</span>
                {isLockedForGuest ? (
                  <Lock className="w-3.5 h-3.5 text-slate-400/80 dark:text-zinc-500 shrink-0" />
                ) : (
                  badgeCount > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF3366] text-white text-[10px] font-bold flex items-center justify-center">
                      {badgeCount > 99 ? '99+' : badgeCount}
                    </span>
                  )
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* User profile / session pill */}
      <div className="pt-4 border-t border-slate-200/80 dark:border-[#262a32]">
        {user ? (
          <div className="flex items-center justify-between p-2 rounded-xl bg-white dark:bg-[#1a1d23] border border-slate-200/80 dark:border-[#2d333b] shadow-2xs">
            <div
              onClick={() => onNavigate(`/profile/${user.id}`)}
              className="flex items-center gap-2.5 cursor-pointer min-w-0 flex-1"
            >
              <Avatar src={user.image} name={user.name || user.username} size="sm" />
              <div className="min-w-0 truncate">
                <p className="text-xs font-semibold text-slate-900 dark:text-[#f3f4f6] truncate">
                  {user.name || user.username}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-500 truncate">@{user.username}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowLogoutConfirm(true)}
              title="Sign out"
              className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-colors cursor-pointer"
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                saveReturnPath(window.location.pathname + window.location.search);
                onNavigate('/login');
              }}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-[#FF3366] hover:bg-[#EE2055] text-white transition-colors shadow-2xs cursor-pointer active:scale-98"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </button>
            <button
              type="button"
              onClick={() => {
                saveReturnPath(window.location.pathname + window.location.search);
                onNavigate('/signup');
              }}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-[#2d333b] bg-white dark:bg-[#1a1d23] text-slate-700 dark:text-[#e1e1e1] hover:bg-slate-50 dark:hover:bg-[#22272e] transition-colors cursor-pointer"
            >
              <span>Create Account</span>
            </button>
          </div>
        )}
      </div>
    </aside>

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
    </>
  );
};
