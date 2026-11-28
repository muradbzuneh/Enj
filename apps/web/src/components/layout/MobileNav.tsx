/**
 * Bottom Navigation Bar for mobile viewports (<768px).
 * Icons: Home, Search, Post (+), Reels, Profile
 */

import React from 'react';
import { Home, Compass, Plus, User, Search } from '@/components/ui/icons';
import { useAuth } from '../../context/AuthContext';
import { DEFAULT_SIDEBAR_ITEMS } from '../../lib/guest-auth';

export interface MobileNavProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  onOpenCompose?: () => void;
  onOpenSearch?: () => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({
  currentPath,
  onNavigate,
  onOpenCompose,
  onOpenSearch,
}) => {
  const { user, openAuthPrompt } = useAuth();
  const profileFeature = DEFAULT_SIDEBAR_ITEMS.find((i) => i.iconKey === 'profile')?.feature;

  const navItems: {
    label: string;
    path: string;
    icon: React.ElementType;
    isAction?: boolean;
    isSearch?: boolean;
    isProfile?: boolean;
  }[] = [
    { label: 'Home', path: '/', icon: Home },
    { label: 'Search', path: '/search', icon: Search, isSearch: true },
    { label: 'Post', path: '#post', icon: Plus, isAction: true },
    { label: 'Explore', path: '/explore', icon: Compass },
    {
      label: 'Profile',
      path: user ? `/profile/${user.id}` : '/login',
      icon: User,
      isProfile: true,
    },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#1a1d23]/95 backdrop-blur-md border-t border-slate-200/80 dark:border-[#2d333b] md:hidden pb-safe transition-colors">
      <div className="flex items-center justify-around h-14 px-2">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            !item.isAction &&
            !item.isSearch &&
            (item.path === '/'
              ? currentPath === '/'
              : currentPath.startsWith(item.path));

          const handleClick = () => {
            if (item.isAction) {
              if (user && onOpenCompose) {
                onOpenCompose();
              } else if (!user) {
                openAuthPrompt('post');
              }
            } else if (item.isProfile && !user) {
              openAuthPrompt('sidebar', profileFeature);
            } else if (item.isSearch) {
              // Open the search sheet when the header provides one.
              if (onOpenSearch) {
                onOpenSearch();
              } else {
                onNavigate('/search');
              }
            } else {
              onNavigate(item.path);
            }
          };

          return (
            <button
              key={item.label}
              type="button"
              onClick={handleClick}
              className={`flex flex-col items-center justify-center flex-1 py-1 transition-colors cursor-pointer ${
                isActive
                  ? 'text-[#FF3366] font-bold'
                  : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
              }`}
              aria-label={item.label}
            >
              {item.isAction ? (
                <div className="w-6 h-6 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center shadow-2xs active:scale-95 transition-transform">
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                </div>
              ) : (
                <Icon className="w-5 h-5" filled={isActive} />
              )}
              <span className="text-[10px] mt-0.5">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

