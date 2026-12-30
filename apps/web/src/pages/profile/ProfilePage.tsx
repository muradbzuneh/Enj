/**
 * Modern Creator Profile Page (Instagram + TikTok style) for ENJ.
 * Route: /profile/:username
 * Features:
 * - Cover banner + Story-ring Avatar + Live presence dot
 * - Website link, Location, Joined date, Bio
 * - Stats: Posts, Followers, Following, Total Likes
 * - Actions: Edit Profile / Follow / Message / Share Profile / Block User
 * - Tabs: Posts Grid, Reels Grid, Saved (own profile), Active 24h Stories
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  RefreshCw,
  AlertCircle,
  Heart,
  MessageSquare,
  Flame,
  Camera,
  Share2,
  MoreHorizontal,
  Link,
  MapPin,
  Calendar,
  Film,
  Grid,
  Bookmark,
  Lock,
  Play,
  Ban,
  Edit3,
  Sparkles,
} from '@/components/ui/icons';
import { FollowListModal } from '../../components/profile/FollowListModal';
import { FollowButton } from '../../components/profile/FollowButton';
import { MediaImage } from '../../components/post/MediaImage';
import { StoryViewerModal } from '../../components/story/StoryViewerModal';
import { PresenceDot } from '../../components/presence/PresenceDot';
import { ProfileSkeleton, PostSkeleton } from '../../components/ui/Skeleton';
import { Button } from '../../components/ui/Button';
import { Avatar } from '../../components/ui/Avatar';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../services/api';
import { resolveMediaUrl, isVideoMediaUrl } from '../../lib/resolveMediaUrl';
import { uploadFile } from '../../lib/upload';
import { formatJoinedDate } from '../../lib/utils/date';
import type { Profile, Post, Story } from '../../types';

export interface ProfilePageProps {
  username: string;
  onNavigate: (path: string) => void;
  onCommentClick: (post: Post) => void;
  onEditClick: (post: Post) => void;
}

type ProfileTab = 'posts' | 'reels' | 'saved' | 'stories';

function formatCompactCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
}

export const ProfilePage: React.FC<ProfilePageProps> = ({
  username,
  onNavigate,
  onCommentClick,
}) => {
  const { user, requireAuth } = useAuth();
  const { showToast } = useToast();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [userPosts, setUserPosts] = useState<Post[]>([]);
  const [savedPosts, setSavedPosts] = useState<Post[]>([]);
  const [savedLoaded, setSavedLoaded] = useState(false);
  const [userStories, setUserStories] = useState<Story[]>([]);
  const [activeTab, setActiveTab] = useState<ProfileTab>('posts');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isViewerOpen, setIsViewerOpen] = useState(false);
  const [selectedStoryIndex, setSelectedStoryIndex] = useState(0);
  const [followModalType, setFollowModalType] = useState<'followers' | 'following' | null>(null);
  const [isUploadingBanner, setIsUploadingBanner] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showBlockConfirm, setShowBlockConfirm] = useState(false);
  const bannerInputRef = React.useRef<HTMLInputElement>(null);

  const cleanUsername = username.replace(/^@/, '');
  const isOwnProfile = Boolean(user && profile && user.id === profile.id);

  const fetchProfileData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setSavedLoaded(false);
    try {
      const p = await api.users.getProfile(cleanUsername);
      setProfile(p);

      const [feedRes, allStories] = await Promise.all([
        api.posts.getPosts({ page: 1, limit: 30, author: cleanUsername }),
        api.stories.getStories(),
      ]);

      setUserPosts(feedRes.posts);
      setUserStories(allStories.filter((s) => s.authorId === p.id));
    } catch (err: any) {
      setError(err?.message || 'Failed to load user profile.');
    } finally {
      setIsLoading(false);
    }
  }, [cleanUsername]);

  useEffect(() => {
    setActiveTab('posts');
    setShowMoreMenu(false);
    void fetchProfileData();
  }, [fetchProfileData]);

  useEffect(() => {
    if (activeTab === 'saved' && isOwnProfile && !savedLoaded) {
      api.bookmarks
        .getSaved(1, 30)
        .then((res) => {
          setSavedPosts(res.posts || []);
          setSavedLoaded(true);
        })
        .catch(() => setSavedLoaded(true));
    }
  }, [activeTab, isOwnProfile, savedLoaded]);

  const reelPosts = useMemo(
    () => userPosts.filter((p) => Boolean(p.mediaUrl)),
    [userPosts],
  );

  const totalLikes = useMemo(
    () => userPosts.reduce((sum, p) => sum + (p.likesCount || 0), 0),
    [userPosts],
  );

  const handleFollowChange = (isFollowing: boolean) => {
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            isFollowing,
            followerCount: isFollowing
              ? prev.followerCount + 1
              : Math.max(0, prev.followerCount - 1),
          }
        : null,
    );
    setTimeout(() => void fetchProfileData(), 500);
  };

  const handleOpenStory = (index: number) => {
    setSelectedStoryIndex(index);
    setIsViewerOpen(true);
  };

  const handleMessageClick = async () => {
    if (!profile) return;
    if (!requireAuth('message')) return;
    try {
      const conv = await api.messages.createConversation(profile.id);
      onNavigate(`/messages/${conv.id}`);
    } catch (err: any) {
      showToast(err?.message || 'Failed to start conversation', 'error');
    }
  };

  const handleShareProfile = async () => {
    if (!profile) return;
    const url = `${window.location.origin}/profile/${profile.username || profile.id}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${profile.name} (@${profile.username || profile.id}) on Enj.`,
          url,
        });
        return;
      }
      await navigator.clipboard.writeText(url);
      showToast('Profile link copied', 'success');
    } catch {
      try {
        await navigator.clipboard.writeText(url);
        showToast('Profile link copied', 'success');
      } catch {
        // user cancelled share sheet
      }
    }
  };

  const handleBlockUser = async () => {
    if (!profile) return;
    try {
      await api.settings.blockUser(profile.id);
      setShowBlockConfirm(false);
      showToast(`Blocked @${profile.username || profile.name}`, 'info');
      onNavigate('/');
    } catch (err: any) {
      showToast(err?.message || 'Unable to block user', 'error');
    }
  };

  const handleBannerChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select an image file', 'error');
      return;
    }
    setIsUploadingBanner(true);
    try {
      const { url } = await uploadFile(file);
      await api.users.updateProfile({ bannerUrl: url });
      setProfile((prev) => (prev ? { ...prev, bannerUrl: url } : null));
      showToast('Banner updated', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to upload banner', 'error');
    } finally {
      setIsUploadingBanner(false);
      if (bannerInputRef.current) bannerInputRef.current.value = '';
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <ProfileSkeleton />
        <PostSkeleton />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="bg-white dark:bg-[#1a1d23] border border-rose-200 dark:border-rose-900/40 rounded-2xl p-8 text-center shadow-xs transition-colors">
        <AlertCircle className="w-8 h-8 text-rose-500 mx-auto mb-2" />
        <h3 className="text-base font-bold text-slate-900 dark:text-[#f3f4f6]">Profile not found</h3>
        <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 max-w-sm mx-auto">
          {error || 'User not found'}
        </p>
        <Button variant="outline" size="sm" onClick={fetchProfileData} className="mt-4 gap-1.5">
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </Button>
      </div>
    );
  }

  const hasStories = userStories.length > 0;
  const cleanWebsiteLabel = profile.website
    ? profile.website.replace(/^https?:\/\//i, '').replace(/\/$/, '')
    : null;

  return (
    <div className="space-y-4">
      {/* Profile Banner + Creator Header */}
      <div className="bg-white dark:bg-[#1a1d23] border border-slate-200/80 dark:border-[#2d333b] rounded-2xl overflow-hidden shadow-xs transition-colors">
        <div className="h-32 sm:h-44 bg-gradient-to-r from-[#FF3366] via-[#FF6B6B] to-[#FFAA00] relative">
          {profile.bannerUrl && (
            <img
              src={resolveMediaUrl(profile.bannerUrl)}
              alt=""
              className="absolute inset-0 w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
          )}
          {isOwnProfile && (
            <>
              <input
                ref={bannerInputRef}
                type="file"
                accept="image/*"
                onChange={handleBannerChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => bannerInputRef.current?.click()}
                disabled={isUploadingBanner}
                className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-black/45 backdrop-blur-sm text-white text-[11px] font-semibold hover:bg-black/65 transition-colors cursor-pointer z-10"
                title="Change banner"
              >
                {isUploadingBanner ? (
                  <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin block" />
                ) : (
                  <Camera className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">Edit cover</span>
              </button>
            </>
          )}
        </div>

        <div className="px-5 sm:px-6 pb-6 -mt-12 relative z-10">
          {/* Avatar + Primary Action Row */}
          <div className="flex items-end justify-between gap-3 mb-4">
            <button
              type="button"
              onClick={() => {
                if (hasStories) handleOpenStory(0);
              }}
              className={`rounded-full p-0.5 ${
                hasStories
                  ? 'bg-gradient-to-tr from-[#FF3366] to-[#FFAA00] cursor-pointer hover:scale-105 transition-transform'
                  : 'cursor-default'
              }`}
              title={hasStories ? 'View active stories' : undefined}
            >
              <Avatar
                src={profile.image}
                name={profile.name || profile.username || '?'}
                size="lg"
                className="w-20 h-20 sm:w-24 sm:h-24 text-3xl sm:text-4xl border-4 border-white dark:border-[#1a1d23] shadow-lg"
              />
            </button>

            <div className="flex items-center gap-2 pb-1 relative">
              {isOwnProfile ? (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      window.dispatchEvent(
                        new CustomEvent('enj:open-ai-chatbot', {
                          detail: { prompt: 'Analyze my impressions & engagement' },
                        }),
                      );
                    }}
                    className="gap-1.5 border-rose-200 dark:border-rose-900/60 text-[#FF3366] hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>AI Insights</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onNavigate('/settings/profile')}
                    className="gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit profile</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleShareProfile}
                    aria-label="Share profile"
                    className="px-2.5"
                  >
                    <Share2 className="w-4 h-4" />
                  </Button>
                </>
              ) : (
                <>
                  <FollowButton
                    userId={profile.id}
                    initialIsFollowing={profile.isFollowing}
                    onFollowChange={handleFollowChange}
                    size="md"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleMessageClick}
                    className="gap-1.5"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span className="hidden sm:inline">Message</span>
                  </Button>
                  <button
                    type="button"
                    onClick={() => setShowMoreMenu((prev) => !prev)}
                    aria-label="More profile options"
                    className="p-2 rounded-xl border border-slate-200 dark:border-[#2d333b] hover:bg-slate-50 dark:hover:bg-[#22272e] text-slate-600 dark:text-zinc-300 transition-colors cursor-pointer"
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </button>

                  {showMoreMenu && (
                    <div className="absolute right-0 top-11 w-44 rounded-xl bg-white dark:bg-[#1a1d23] border border-slate-200 dark:border-[#2d333b] shadow-xl py-1 z-30">
                      <button
                        type="button"
                        onClick={() => {
                          setShowMoreMenu(false);
                          void handleShareProfile();
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-[#22272e] flex items-center gap-2 cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Share profile</span>
                      </button>
                      {user && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowMoreMenu(false);
                            setShowBlockConfirm(true);
                          }}
                          className="w-full px-3.5 py-2 text-left text-xs font-medium text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-2 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>Block @{profile.username || 'user'}</span>
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Identity & Bio */}
          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-2 flex-wrap">
              <div>
                <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#f3f4f6]">
                  {profile.name || profile.username}
                </h1>
                {profile.username && (
                  <p className="text-sm text-slate-500 dark:text-zinc-400">@{profile.username}</p>
                )}
              </div>

              {!isOwnProfile && (
                <PresenceDot
                  userId={profile.id}
                  variant="label"
                  lastSeenAt={profile.lastSeenAt}
                />
              )}
            </div>

            {profile.bio && (
              <p className="text-sm text-slate-700 dark:text-zinc-300 whitespace-pre-wrap leading-relaxed">
                {profile.bio}
              </p>
            )}

            {/* Metadata row: Location, Website, Joined */}
            {(profile.location || profile.website || profile.createdAt) && (
              <div className="flex items-center flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-500 dark:text-zinc-400 pt-0.5">
                {profile.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>{profile.location}</span>
                  </span>
                )}
                {profile.website && cleanWebsiteLabel && (
                  <a
                    href={profile.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#FF3366] hover:underline font-medium"
                  >
                    <Link className="w-3.5 h-3.5" />
                    <span>{cleanWebsiteLabel}</span>
                  </a>
                )}
                {profile.createdAt && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Joined {formatJoinedDate(profile.createdAt)}</span>
                  </span>
                )}
              </div>
            )}

            {/* IG + TikTok Stats Strip */}
            <div className="grid grid-cols-4 gap-2 pt-3 border-t border-slate-100 dark:border-[#262a32] text-center sm:text-left">
              <button
                type="button"
                onClick={() => setActiveTab('posts')}
                className="cursor-pointer group"
              >
                <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#f3f4f6] group-hover:text-[#FF3366] transition-colors block sm:inline">
                  {formatCompactCount(profile.postCount)}
                </span>
                <span className="text-xs text-slate-500 dark:text-zinc-400 sm:ml-1.5">Posts</span>
              </button>

              <button
                type="button"
                onClick={() => setFollowModalType('followers')}
                className="cursor-pointer group"
              >
                <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#f3f4f6] group-hover:text-[#FF3366] transition-colors block sm:inline">
                  {formatCompactCount(profile.followerCount)}
                </span>
                <span className="text-xs text-slate-500 dark:text-zinc-400 sm:ml-1.5">Followers</span>
              </button>

              <button
                type="button"
                onClick={() => setFollowModalType('following')}
                className="cursor-pointer group"
              >
                <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#f3f4f6] group-hover:text-[#FF3366] transition-colors block sm:inline">
                  {formatCompactCount(profile.followingCount)}
                </span>
                <span className="text-xs text-slate-500 dark:text-zinc-400 sm:ml-1.5">Following</span>
              </button>

              <div>
                <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-[#f3f4f6] block sm:inline">
                  {formatCompactCount(totalLikes)}
                </span>
                <span className="text-xs text-slate-500 dark:text-zinc-400 sm:ml-1.5">Likes</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Story Highlights Strip (when active stories exist) */}
      {hasStories && (
        <div className="bg-white dark:bg-[#1a1d23] border border-slate-200/80 dark:border-[#2d333b] rounded-2xl px-4 py-3 shadow-xs">
          <div className="flex items-center gap-3 overflow-x-auto no-scrollbar">
            {userStories.map((story, idx) => (
              <button
                key={story.id}
                type="button"
                onClick={() => handleOpenStory(idx)}
                className="flex flex-col items-center gap-1.5 shrink-0 cursor-pointer group"
              >
                <div className={`w-14 h-14 rounded-full p-0.5 bg-gradient-to-tr from-[#FF3366] to-[#FFAA00]`}>
                  <div className={`w-full h-full rounded-full overflow-hidden border-2 border-white dark:border-[#1a1d23] bg-gradient-to-br ${story.gradient} flex items-center justify-center`}>
                    {story.mediaUrl ? (
                      <img
                        src={resolveMediaUrl(story.mediaUrl)}
                        alt=""
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    ) : (
                      <span className="text-base">{story.moodEmoji || '✨'}</span>
                    )}
                  </div>
                </div>
                <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400 max-w-[60px] truncate">
                  {story.textContent || 'Story'}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Content Tabs: Posts / Reels / Saved / Stories */}
      <div className="bg-white dark:bg-[#1a1d23] border border-slate-200/80 dark:border-[#2d333b] rounded-2xl overflow-hidden shadow-xs transition-colors">
        <div className="flex border-b border-slate-200/80 dark:border-[#2d333b]">
          <button
            type="button"
            onClick={() => setActiveTab('posts')}
            className={`flex-1 py-3.5 text-xs font-bold transition-all relative flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'posts'
                ? 'text-slate-900 dark:text-white'
                : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Grid className="w-4 h-4" filled={activeTab === 'posts'} />
            <span>Posts</span>
            {activeTab === 'posts' && (
              <div className="absolute bottom-0 left-4 right-4 h-0.5 bg-[#FF3366] rounded-full" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('reels')}
            className={`flex-1 py-3.5 text-xs font-bold transition-all relative flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'reels'
                ? 'text-slate-900 dark:text-white'
                : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Film className="w-4 h-4" filled={activeTab === 'reels'} />
            <span>Reels</span>
            {activeTab === 'reels' && (
              <div className="absolute bottom-0 left-4 right-4 h-0.5 bg-[#FF3366] rounded-full" />
            )}
          </button>

          {isOwnProfile && (
            <button
              type="button"
              onClick={() => setActiveTab('saved')}
              className={`flex-1 py-3.5 text-xs font-bold transition-all relative flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTab === 'saved'
                  ? 'text-slate-900 dark:text-white'
                  : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Bookmark className="w-4 h-4" filled={activeTab === 'saved'} />
              <span>Saved</span>
              <Lock className="w-3 h-3 text-slate-400" />
              {activeTab === 'saved' && (
                <div className="absolute bottom-0 left-4 right-4 h-0.5 bg-[#FF3366] rounded-full" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('stories')}
            className={`flex-1 py-3.5 text-xs font-bold transition-all relative flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'stories'
                ? 'text-slate-900 dark:text-white'
                : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Flame className="w-4 h-4" filled={activeTab === 'stories'} />
            <span>Stories</span>
            {activeTab === 'stories' && (
              <div className="absolute bottom-0 left-4 right-4 h-0.5 bg-[#FF3366] rounded-full" />
            )}
          </button>
        </div>

        {/* Posts Grid (Instagram style 3-col square/4:5 visual tiles) */}
        {activeTab === 'posts' && (
          <div className="p-2 sm:p-3">
            {userPosts.length === 0 ? (
              <div className="p-10 text-center text-slate-500 dark:text-zinc-400">
                <p className="text-xs font-medium">No posts yet.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 sm:gap-2">
                {userPosts.map((post) => {
                  const video = isVideoMediaUrl(post.mediaUrl);
                  return (
                    <button
                      key={post.id}
                      type="button"
                      onClick={() => onCommentClick(post)}
                      className="group relative aspect-[4/5] w-full overflow-hidden rounded-xl bg-slate-100 dark:bg-[#22272e] cursor-pointer text-left"
                    >
                      {post.mediaUrl ? (
                        video ? (
                          <video
                            src={resolveMediaUrl(post.mediaUrl)}
                            muted
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <MediaImage
                            src={resolveMediaUrl(post.mediaUrl)}
                            alt={post.content}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        )
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-slate-800 to-slate-900 dark:from-[#1f2430] dark:to-[#13161d] p-3.5 flex items-center justify-center text-center">
                          <p className="text-white text-xs font-medium leading-relaxed line-clamp-5">
                            {post.content}
                          </p>
                        </div>
                      )}

                      {video && (
                        <div className="absolute top-2 right-2 text-white drop-shadow">
                          <Play className="w-5 h-5" />
                        </div>
                      )}

                      {/* Hover engagement overlay (IG style) */}
                      <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4 text-white text-xs font-bold">
                        <span className="inline-flex items-center gap-1">
                          <Heart className="w-4 h-4" filled />
                          {formatCompactCount(post.likesCount)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MessageSquare className="w-4 h-4" filled />
                          {formatCompactCount(post.commentsCount)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Reels Grid (TikTok style 9:16 3-col grid -> jumps to /reels) */}
        {activeTab === 'reels' && (
          <div className="p-2 sm:p-3">
            {reelPosts.length === 0 ? (
              <div className="p-10 text-center text-slate-500 dark:text-zinc-400">
                <p className="text-xs font-medium">No Reels published yet.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 sm:gap-2">
                {reelPosts.map((post) => {
                  const video = isVideoMediaUrl(post.mediaUrl);
                  return (
                    <button
                      key={post.id}
                      type="button"
                      onClick={() => onNavigate(`/reels?reel=${encodeURIComponent(post.id)}`)}
                      className="group relative aspect-[9/16] w-full overflow-hidden rounded-xl bg-slate-900 cursor-pointer text-left"
                    >
                      {video ? (
                        <video
                          src={resolveMediaUrl(post.mediaUrl!)}
                          muted
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <MediaImage
                          src={resolveMediaUrl(post.mediaUrl!)}
                          alt={post.content}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                      <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-white text-[11px] font-semibold">
                        <span className="inline-flex items-center gap-1">
                          <Play className="w-3.5 h-3.5" />
                          {formatCompactCount(post.likesCount)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-white/80">
                          <MessageSquare className="w-3 h-3" />
                          {formatCompactCount(post.commentsCount)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Saved Tab (Own Profile Private Favorites) */}
        {activeTab === 'saved' && isOwnProfile && (
          <div className="p-2 sm:p-3">
            {!savedLoaded ? (
              <div className="p-8 flex justify-center">
                <RefreshCw className="w-5 h-5 text-slate-400 animate-spin" />
              </div>
            ) : savedPosts.length === 0 ? (
              <div className="p-10 text-center text-slate-500 dark:text-zinc-400">
                <p className="text-xs font-medium">Saved posts and Reels appear privately here.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 sm:gap-2">
                {savedPosts.map((post) => (
                  <button
                    key={post.id}
                    type="button"
                    onClick={() => onCommentClick(post)}
                    className="group relative aspect-[4/5] w-full overflow-hidden rounded-xl bg-slate-100 dark:bg-[#22272e] cursor-pointer text-left"
                  >
                    {post.mediaUrl ? (
                      <MediaImage
                        src={resolveMediaUrl(post.mediaUrl)}
                        alt={post.content}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-slate-800 to-slate-900 p-3 flex items-center justify-center text-center">
                        <p className="text-white text-xs line-clamp-5">{post.content}</p>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3 text-white text-xs font-bold">
                      <span className="inline-flex items-center gap-1">
                        <Heart className="w-4 h-4" filled />
                        {formatCompactCount(post.likesCount)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Stories Tab */}
        {activeTab === 'stories' && (
          <div className="p-4">
            {userStories.length === 0 ? (
              <div className="p-8 text-center text-slate-500 dark:text-zinc-400">
                <p className="text-xs">No active 24h stories.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {userStories.map((story, idx) => (
                  <div
                    key={story.id}
                    onClick={() => handleOpenStory(idx)}
                    className={`relative aspect-[9/16] rounded-2xl overflow-hidden bg-gradient-to-br ${story.gradient} p-3.5 flex flex-col justify-between cursor-pointer hover:scale-[1.02] active:scale-[0.98] transition-all shadow-md group`}
                  >
                    {story.mediaUrl && (
                      <img
                        src={resolveMediaUrl(story.mediaUrl)}
                        alt="Story visual"
                        className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        referrerPolicy="no-referrer"
                      />
                    )}
                    <div className="absolute inset-0 bg-black/20 group-hover:bg-black/10 transition-colors" />
                    <div className="relative z-10 flex justify-between items-center">
                      <span className="text-lg drop-shadow">{story.moodEmoji || '✨'}</span>
                      <span className="text-[10px] text-white/85 font-medium px-2 py-0.5 rounded-full bg-black/35 backdrop-blur-xs">
                        Active
                      </span>
                    </div>
                    {story.textContent && (
                      <div className="relative z-10 bg-black/40 backdrop-blur-xs p-2.5 rounded-xl border border-white/10">
                        <p className="text-white text-xs font-medium line-clamp-3 leading-snug">
                          {story.textContent}
                        </p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modals */}
      {followModalType && (
        <FollowListModal
          isOpen={Boolean(followModalType)}
          type={followModalType}
          userId={profile.id}
          onClose={() => setFollowModalType(null)}
          onUserClick={(userId) => {
            if (userId) onNavigate(`/profile/${userId}`);
          }}
        />
      )}

      <StoryViewerModal
        isOpen={isViewerOpen}
        stories={userStories}
        initialIndex={selectedStoryIndex}
        onClose={() => setIsViewerOpen(false)}
        onStoryDeleted={(id) => setUserStories((prev) => prev.filter((s) => s.id !== id))}
      />

      <ConfirmDialog
        isOpen={showBlockConfirm}
        title={`Block @${profile.username || profile.name}?`}
        message="They won't be able to see your profile, posts, or message you, and you won't see theirs."
        confirmLabel="Block"
        cancelLabel="Cancel"
        onConfirm={() => void handleBlockUser()}
        onCancel={() => setShowBlockConfirm(false)}
      />
    </div>
  );
};
