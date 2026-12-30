/**
 * Comprehensive Social Media Settings Page for ENJ.
 * Route: /settings/profile
 * Tabs:
 * - Account & Profile (Avatar, Banner, Name, Username, Bio, Website, Location)
 * - Privacy & Safety (Private Account, DM/Comment Audience, Activity Status, Tags/Mentions, Blocked List)
 * - Notifications (Per-event Alerts & Quiet Hours)
 * - Media & Display (Theme Light/Dark/System, Autoplay Videos, Data Saver)
 * - Security & Data (Change Password, Active Sessions/Devices, Data Export, Delete Account)
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Camera,
  AlertCircle,
  Sun,
  Moon,
  Monitor,
  User,
  Shield,
  Bell,
  Play,
  Key,
  Devices,
  Download,
  Trash2,
  Ban,
  MapPin,
  Link,
  LogOut,
  Check,
  RefreshCw,
  Mail,
  GoogleIcon,
  Sparkles,
} from '@/components/ui/icons';
import { Input } from '../../components/ui/Input';
import { Textarea } from '../../components/ui/Textarea';
import { Button } from '../../components/ui/Button';
import { Avatar } from '../../components/ui/Avatar';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useTheme } from '../../context/ThemeContext';
import { api } from '../../services/api';
import { uploadFile } from '../../lib/upload';
import { resolveMediaUrl } from '../../lib/resolveMediaUrl';
import type {
  ActiveSessionItem,
  AiChatbotTone,
  AudienceSetting,
  BlockedAccountItem,
  UserSettingsData,
} from '../../types';

export interface SettingsProfilePageProps {
  onNavigate: (path: string) => void;
}

type SettingsTab = 'profile' | 'privacy' | 'notifications' | 'media' | 'ai' | 'security';

const MAX_BIO_LENGTH = 200;

interface ToggleRowProps {
  title: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({
  title,
  description,
  checked,
  disabled,
  onChange,
}) => (
  <div className="flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0">
    <div className="min-w-0">
      <p className="text-sm font-medium text-slate-900 dark:text-[#f3f4f6]">{title}</p>
      <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">{description}</p>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative w-11 h-6 rounded-full shrink-0 transition-colors cursor-pointer disabled:opacity-50 ${
        checked ? 'bg-[#FF3366]' : 'bg-slate-300 dark:bg-[#3a4150]'
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  </div>
);

interface AudiencePickerProps {
  label: string;
  description: string;
  value: AudienceSetting;
  disabled?: boolean;
  onChange: (next: AudienceSetting) => void;
}

const AudiencePicker: React.FC<AudiencePickerProps> = ({
  label,
  description,
  value,
  disabled,
  onChange,
}) => (
  <div className="py-3.5 first:pt-0 last:pb-0 space-y-2">
    <div>
      <p className="text-sm font-medium text-slate-900 dark:text-[#f3f4f6]">{label}</p>
      <p className="text-xs text-slate-500 dark:text-zinc-400">{description}</p>
    </div>
    <div className="grid grid-cols-3 gap-2">
      {([
        { id: 'everyone', label: 'Everyone' },
        { id: 'followers', label: 'Followers' },
        { id: 'no_one', label: 'No one' },
      ] as const).map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            disabled={disabled}
            onClick={() => onChange(opt.id)}
            className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
              active
                ? 'border-[#FF3366] bg-rose-50 dark:bg-rose-950/30 text-[#FF3366]'
                : 'border-slate-200 dark:border-[#2d333b] text-slate-600 dark:text-zinc-400 hover:bg-slate-50 dark:hover:bg-[#22272e]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  </div>
);

export const SettingsProfilePage: React.FC<SettingsProfilePageProps> = ({ onNavigate }) => {
  const { user, updateCurrentUser, signOut } = useAuth();
  const { showToast } = useToast();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');

  // Profile form fields
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [website, setWebsite] = useState('');
  const [location, setLocation] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isUploadingBanner, setIsUploadingBanner] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Settings / privacy / notifications / media state
  const [settings, setSettings] = useState<UserSettingsData | null>(null);
  const [authMethods, setAuthMethods] = useState<{
    hasPassword: boolean;
    hasGoogle: boolean;
    providers: string[];
  }>({ hasPassword: true, hasGoogle: false, providers: [] });
  const [isLoadingSettings, setIsLoadingSettings] = useState(true);
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  // Blocked users & active sessions
  const [blockedUsers, setBlockedUsers] = useState<BlockedAccountItem[]>([]);
  const [sessions, setSessions] = useState<ActiveSessionItem[]>([]);
  const [isLoadingSecurity, setIsLoadingSecurity] = useState(false);

  // Security password / delete state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [revokeOthersOnPassword, setRevokeOthersOnPassword] = useState(true);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [isSendingResetEmail, setIsSendingResetEmail] = useState(false);
  const [resetEmailSent, setResetEmailSent] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

  const loadSettingsBundle = useCallback(async () => {
    if (!user) return;
    setIsLoadingSettings(true);
    try {
      const bundle = await api.settings.getSettings();
      setSettings(bundle.settings);
      if (bundle.authMethods) {
        setAuthMethods(bundle.authMethods);
      }
      setName(bundle.profile.name || user.name || '');
      setUsername(bundle.profile.username || user.username || '');
      setBio(user.bio || '');
      setImageUrl(bundle.profile.image || '');
      setBannerUrl(bundle.profile.bannerUrl || '');
      setWebsite(bundle.profile.website || '');
      setLocation(bundle.profile.location || '');
    } catch {
      setName(user.name || '');
      setUsername(user.username || '');
      setBio(user.bio || '');
      setImageUrl(user.image || '');
      setBannerUrl(user.bannerUrl || '');
      setWebsite(user.website || '');
      setLocation(user.location || '');
    } finally {
      setIsLoadingSettings(false);
    }
  }, [user]);

  const loadSafetyAndSessions = useCallback(async () => {
    if (!user) return;
    setIsLoadingSecurity(true);
    try {
      const [blockedList, sessionList] = await Promise.all([
        api.settings.getBlockedUsers(),
        api.settings.getSessions(),
      ]);
      setBlockedUsers(blockedList);
      setSessions(sessionList);
    } catch {
      // keep existing
    } finally {
      setIsLoadingSecurity(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      void loadSettingsBundle();
      void loadSafetyAndSessions();
    }
  }, [user, loadSettingsBundle, loadSafetyAndSessions]);

  if (!user) {
    return (
      <div className="bg-white dark:bg-[#1a1d23] border border-slate-200/80 dark:border-[#2d333b] rounded-2xl p-10 text-center shadow-xs transition-colors">
        <h2 className="text-base font-bold text-slate-900 dark:text-[#f3f4f6]">Please sign in</h2>
        <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
          You must be logged in to manage your account, privacy, and security settings.
        </p>
        <Button variant="primary" size="sm" onClick={() => onNavigate('/login')} className="mt-4">
          Sign in
        </Button>
      </div>
    );
  }

  const patchSetting = async (patch: Partial<UserSettingsData>) => {
    const prev = settings;
    if (prev) setSettings({ ...prev, ...patch });
    setIsSavingSettings(true);
    try {
      const updated = await api.settings.updateSettings(patch);
      setSettings(updated);
      if ('aiChatbotEnabled' in patch || 'aiChatbotTone' in patch) {
        window.dispatchEvent(
          new CustomEvent('enj:ai-settings-changed', { detail: updated }),
        );
      }
      showToast('Settings saved', 'success');
    } catch (err: any) {
      setSettings(prev);
      showToast(err?.message || 'Unable to save setting', 'error');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);

    const cleanUsername = username.trim().toLowerCase().replace(/^@/, '');
    if (!cleanUsername) {
      setProfileError('Username is required.');
      return;
    }
    if (!/^[a-z0-9_]{3,30}$/.test(cleanUsername)) {
      setProfileError('Username must be 3–30 lowercase letters, numbers, or underscores.');
      return;
    }
    if (bio.length > MAX_BIO_LENGTH) {
      setProfileError(`Bio cannot exceed ${MAX_BIO_LENGTH} characters.`);
      return;
    }
    if (website.trim() && !/^https?:\/\//i.test(website.trim())) {
      setProfileError('Website must start with https:// or http://');
      return;
    }

    setIsSavingProfile(true);
    try {
      const updatedProfile = await api.users.updateProfile({
        username: cleanUsername,
        name: name.trim(),
        bio: bio.trim(),
        image: imageUrl.trim() || undefined,
        bannerUrl: bannerUrl.trim() || null,
        website: website.trim() || '',
        location: location.trim() || null,
      });

      updateCurrentUser({
        username: updatedProfile.username,
        name: updatedProfile.name,
        bio: updatedProfile.bio,
        image: updatedProfile.image,
        bannerUrl: updatedProfile.bannerUrl,
        website: updatedProfile.website,
        location: updatedProfile.location,
      });
      showToast('Profile updated', 'success');
    } catch (err: any) {
      setProfileError(err?.message || 'Failed to update profile.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleUploadImage = async (
    file: File,
    kind: 'avatar' | 'banner',
  ) => {
    if (file.size > 4 * 1024 * 1024) {
      showToast('Image must be under 4 MB', 'error');
      return;
    }
    if (kind === 'avatar') setIsUploadingAvatar(true);
    else setIsUploadingBanner(true);
    try {
      const result = await uploadFile(file);
      if (kind === 'avatar') setImageUrl(result.url);
      else setBannerUrl(result.url);
      showToast(`${kind === 'avatar' ? 'Photo' : 'Cover'} uploaded — save changes to apply`, 'info');
    } catch (err: any) {
      showToast(err?.message || 'Upload failed', 'error');
    } finally {
      if (kind === 'avatar') setIsUploadingAvatar(false);
      else setIsUploadingBanner(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || newPassword.length < 8) {
      showToast('New password must be at least 8 characters', 'error');
      return;
    }
    setIsChangingPassword(true);
    try {
      await api.settings.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: revokeOthersOnPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      showToast('Password updated', 'success');
      if (revokeOthersOnPassword) void loadSafetyAndSessions();
    } catch (err: any) {
      showToast(err?.message || 'Unable to update password', 'error');
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleExportData = async () => {
    setIsExporting(true);
    try {
      const blob = await api.settings.exportData();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `enj-${user.username || user.id}-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showToast('Account data exported', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Export failed', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== 'DELETE') {
      showToast('Type DELETE to confirm account deletion', 'error');
      return;
    }
    setIsDeletingAccount(true);
    try {
      await api.settings.deleteAccount({
        confirm: 'DELETE',
        password: deletePassword || undefined,
      });
      showToast('Account deleted', 'info');
      await signOut();
      onNavigate('/');
    } catch (err: any) {
      showToast(err?.message || 'Unable to delete account', 'error');
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const tabs: { id: SettingsTab; label: string; icon: React.ElementType }[] = [
    { id: 'profile', label: 'Account', icon: User },
    { id: 'privacy', label: 'Privacy & Safety', icon: Shield },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'media', label: 'Media & Theme', icon: Play },
    { id: 'ai', label: 'AI Assistant', icon: Sparkles },
    { id: 'security', label: 'Security & Data', icon: Key },
  ];

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 px-1">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-[#f3f4f6]">
            Settings
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Manage your profile, privacy, notifications, playback, and account security
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={async () => {
            await signOut();
            onNavigate('/');
          }}
          className="gap-1.5 text-rose-500 hover:border-rose-300 dark:hover:border-rose-800 shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign out</span>
        </Button>
      </div>

      {/* Category Navigation Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                isActive
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                  : 'bg-white dark:bg-[#1a1d23] text-slate-600 dark:text-zinc-400 border-slate-200/80 dark:border-[#2d333b] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" filled={isActive} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: ACCOUNT & PROFILE */}
      {activeTab === 'profile' && (
        <div className="space-y-5">
          {/* Cover + Avatar Card */}
          <div className="bg-white dark:bg-[#1a1d23] border border-slate-200/80 dark:border-[#2d333b] rounded-2xl overflow-hidden shadow-xs">
            <div className="h-28 bg-gradient-to-r from-[#FF3366] via-[#FF6B6B] to-[#FFAA00] relative">
              {bannerUrl && (
                <img
                  src={resolveMediaUrl(bannerUrl)}
                  alt="Profile cover"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )}
              <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => bannerInputRef.current?.click()}
                  disabled={isUploadingBanner}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-black/50 backdrop-blur-sm text-white text-[11px] font-semibold hover:bg-black/70 transition-colors cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{isUploadingBanner ? 'Uploading...' : 'Cover'}</span>
                </button>
                {bannerUrl && (
                  <button
                    type="button"
                    onClick={() => setBannerUrl('')}
                    className="px-2 py-1.5 rounded-lg bg-black/50 backdrop-blur-sm text-white text-[11px] font-semibold hover:bg-black/70 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <input
                ref={bannerInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleUploadImage(file, 'banner');
                  e.target.value = '';
                }}
              />
            </div>

            <div className="p-5 flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <div className="relative group -mt-10 sm:-mt-12">
                <Avatar
                  src={imageUrl || user.image}
                  name={user.name || user.username}
                  size="lg"
                  className="w-20 h-20 text-2xl border-4 border-white dark:border-[#1a1d23] shadow-md"
                />
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  aria-label="Upload avatar"
                  className="absolute inset-0 rounded-full bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity cursor-pointer"
                >
                  <Camera className="w-5 h-5 text-white" />
                </button>
              </div>

              <div className="flex-1 space-y-2 w-full">
                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => avatarInputRef.current?.click()}
                    disabled={isUploadingAvatar}
                  >
                    {isUploadingAvatar ? 'Uploading...' : 'Change avatar'}
                  </Button>
                  {imageUrl && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setImageUrl('')}
                      className="text-slate-500 hover:text-rose-500"
                    >
                      Remove
                    </Button>
                  )}
                </div>
                <Input
                  type="url"
                  placeholder="Or paste avatar image URL (https://...)"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  className="text-xs"
                />
              </div>

              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleUploadImage(file, 'avatar');
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          {/* Profile Info Form */}
          <form
            onSubmit={handleProfileSubmit}
            className="bg-white dark:bg-[#1a1d23] border border-slate-200/80 dark:border-[#2d333b] rounded-2xl p-6 shadow-xs space-y-4"
          >
            {profileError && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40 text-rose-600 dark:text-rose-400">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <p className="text-xs">{profileError}</p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                  Display name
                </label>
                <Input
                  type="text"
                  placeholder="Your name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={50}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                  Username
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500 text-sm">
                    @
                  </span>
                  <Input
                    type="text"
                    placeholder="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                    maxLength={30}
                    className="pl-8"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                Bio
              </label>
              <Textarea
                placeholder="Tell people what you create or care about..."
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={MAX_BIO_LENGTH}
                rows={3}
                className="resize-none"
              />
              <p className="text-[11px] text-slate-400 dark:text-zinc-500 mt-1 text-right">
                {MAX_BIO_LENGTH - bio.length} characters left
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                  Website
                </label>
                <Input
                  type="url"
                  placeholder="https://yoursite.com"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  icon={<Link className="w-4 h-4" />}
                  maxLength={120}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                  Location
                </label>
                <Input
                  type="text"
                  placeholder="City, Country"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  icon={<MapPin className="w-4 h-4" />}
                  maxLength={60}
                />
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between gap-4 border-t border-slate-100 dark:border-[#262a32]">
              <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                Account email: <span className="font-medium text-slate-700 dark:text-zinc-300">{user.email}</span>
              </p>
              <Button
                type="submit"
                variant="primary"
                size="md"
                isLoading={isSavingProfile}
                className="px-6 shrink-0"
              >
                Save profile
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 2: PRIVACY & SAFETY */}
      {activeTab === 'privacy' && (
        <div className="space-y-5">
          <div className="bg-white dark:bg-[#1a1d23] border border-slate-200/80 dark:border-[#2d333b] rounded-2xl p-6 shadow-xs divide-y divide-slate-100 dark:divide-[#262a32]">
            {isLoadingSettings || !settings ? (
              <div className="py-8 flex justify-center">
                <RefreshCw className="w-5 h-5 text-slate-400 animate-spin" />
              </div>
            ) : (
              <>
                <ToggleRow
                  title="Private account"
                  description="Only followers can view your posts, Reels, and Stories."
                  checked={settings.privateAccount}
                  disabled={isSavingSettings}
                  onChange={(val) => void patchSetting({ privateAccount: val })}
                />
                <ToggleRow
                  title="Show activity status"
                  description="Let followers and people you message see when you're active or last seen."
                  checked={settings.showActivityStatus}
                  disabled={isSavingSettings}
                  onChange={(val) => void patchSetting({ showActivityStatus: val })}
                />
                <AudiencePicker
                  label="Direct messages"
                  description="Control who can start a new DM conversation with you."
                  value={settings.whoCanMessage}
                  disabled={isSavingSettings}
                  onChange={(val) => void patchSetting({ whoCanMessage: val })}
                />
                <AudiencePicker
                  label="Comments"
                  description="Choose who can reply to your posts."
                  value={settings.whoCanComment}
                  disabled={isSavingSettings}
                  onChange={(val) => void patchSetting({ whoCanComment: val })}
                />
                <ToggleRow
                  title="Allow @mentions"
                  description="Allow other creators to @mention you in posts and comments."
                  checked={settings.allowMentions}
                  disabled={isSavingSettings}
                  onChange={(val) => void patchSetting({ allowMentions: val })}
                />
                <ToggleRow
                  title="Allow tags"
                  description="Allow others to tag your account in shared media."
                  checked={settings.allowTags}
                  disabled={isSavingSettings}
                  onChange={(val) => void patchSetting({ allowTags: val })}
                />
              </>
            )}
          </div>

          {/* Blocked Accounts */}
          <div className="bg-white dark:bg-[#1a1d23] border border-slate-200/80 dark:border-[#2d333b] rounded-2xl p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Ban className="w-4 h-4 text-slate-500 dark:text-zinc-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-[#f3f4f6]">
                  Blocked accounts
                </h2>
              </div>
              <span className="text-xs text-slate-400">{blockedUsers.length}</span>
            </div>

            {isLoadingSecurity ? (
              <p className="text-xs text-slate-500">Loading blocked accounts...</p>
            ) : blockedUsers.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                You haven&apos;t blocked anyone. You can block accounts from their profile menu.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-[#262a32]">
                {blockedUsers.map((entry) => (
                  <div key={entry.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar src={entry.user.image} name={entry.user.name} size="sm" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-[#f3f4f6] truncate">
                          {entry.user.name}
                        </p>
                        {entry.user.username && (
                          <p className="text-[11px] text-slate-500 truncate">@{entry.user.username}</p>
                        )}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        try {
                          await api.settings.unblockUser(entry.user.id);
                          setBlockedUsers((prev) => prev.filter((b) => b.user.id !== entry.user.id));
                          showToast('Account unblocked', 'success');
                        } catch (err: any) {
                          showToast(err?.message || 'Unable to unblock', 'error');
                        }
                      }}
                    >
                      Unblock
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: NOTIFICATIONS & QUIET HOURS */}
      {activeTab === 'notifications' && (
        <div className="bg-white dark:bg-[#1a1d23] border border-slate-200/80 dark:border-[#2d333b] rounded-2xl p-6 shadow-xs divide-y divide-slate-100 dark:divide-[#262a32]">
          {isLoadingSettings || !settings ? (
            <div className="py-8 flex justify-center">
              <RefreshCw className="w-5 h-5 text-slate-400 animate-spin" />
            </div>
          ) : (
            <>
              <ToggleRow
                title="Likes"
                description="Notify when someone likes your post or Reel."
                checked={settings.notifyLikes}
                disabled={isSavingSettings}
                onChange={(val) => void patchSetting({ notifyLikes: val })}
              />
              <ToggleRow
                title="Comments"
                description="Notify when someone comments on your post."
                checked={settings.notifyComments}
                disabled={isSavingSettings}
                onChange={(val) => void patchSetting({ notifyComments: val })}
              />
              <ToggleRow
                title="New followers"
                description="Notify when someone starts following your account."
                checked={settings.notifyFollows}
                disabled={isSavingSettings}
                onChange={(val) => void patchSetting({ notifyFollows: val })}
              />
              <ToggleRow
                title="Direct messages"
                description="Notify for incoming DMs and message replies."
                checked={settings.notifyMessages}
                disabled={isSavingSettings}
                onChange={(val) => void patchSetting({ notifyMessages: val })}
              />
              <ToggleRow
                title="Mentions"
                description="Notify when you're @mentioned in a post or comment."
                checked={settings.notifyMentions}
                disabled={isSavingSettings}
                onChange={(val) => void patchSetting({ notifyMentions: val })}
              />
              <ToggleRow
                title="Stories"
                description="Notify for Story reactions and direct replies."
                checked={settings.notifyStories}
                disabled={isSavingSettings}
                onChange={(val) => void patchSetting({ notifyStories: val })}
              />
              <div className="pt-3.5 space-y-3">
                <ToggleRow
                  title="Quiet hours"
                  description="Mute live notification toast popups during your scheduled window."
                  checked={settings.quietHoursEnabled}
                  disabled={isSavingSettings}
                  onChange={(val) => void patchSetting({ quietHoursEnabled: val })}
                />
                {settings.quietHoursEnabled && (
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Starts at
                      </label>
                      <Input
                        type="time"
                        value={settings.quietHoursStart}
                        onChange={(e) => void patchSetting({ quietHoursStart: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Ends at
                      </label>
                      <Input
                        type="time"
                        value={settings.quietHoursEnd}
                        onChange={(e) => void patchSetting({ quietHoursEnd: e.target.value })}
                      />
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 4: MEDIA & DISPLAY */}
      {activeTab === 'media' && (
        <div className="space-y-5">
          {/* Appearance Section */}
          <div className="bg-white dark:bg-[#1a1d23] border border-slate-200/80 dark:border-[#2d333b] rounded-2xl p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#22272e] flex items-center justify-center">
                  {theme === 'system' ? (
                    <Monitor className="w-4 h-4 text-slate-700 dark:text-zinc-200" />
                  ) : resolvedTheme === 'dark' ? (
                    <Moon className="w-4 h-4 text-slate-700 dark:text-zinc-200" />
                  ) : (
                    <Sun className="w-4 h-4 text-amber-500" />
                  )}
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-[#f3f4f6]">Appearance</h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Choose Light, Dark, or follow your device setting
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'light', label: 'Light', icon: Sun },
                { id: 'dark', label: 'Dark', icon: Moon },
                { id: 'system', label: 'System', icon: Monitor },
              ] as const).map((option) => {
                const Icon = option.icon;
                const active = theme === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setTheme(option.id)}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'border-[#FF3366] bg-rose-50 dark:bg-rose-950/30 text-[#FF3366]'
                        : 'border-slate-200 dark:border-[#2d333b] text-slate-600 dark:text-zinc-400 hover:bg-slate-50 dark:hover:bg-[#22272e]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Playback Preferences */}
          <div className="bg-white dark:bg-[#1a1d23] border border-slate-200/80 dark:border-[#2d333b] rounded-2xl p-6 shadow-xs divide-y divide-slate-100 dark:divide-[#262a32]">
            {isLoadingSettings || !settings ? (
              <div className="py-8 flex justify-center">
                <RefreshCw className="w-5 h-5 text-slate-400 animate-spin" />
              </div>
            ) : (
              <>
                <ToggleRow
                  title="Autoplay videos"
                  description="Start playing Reels and feed videos automatically as you scroll."
                  checked={settings.autoplayVideos}
                  disabled={isSavingSettings}
                  onChange={(val) => void patchSetting({ autoplayVideos: val })}
                />
                <ToggleRow
                  title="Data saver"
                  description="Reduce background video preloading to save mobile bandwidth."
                  checked={settings.dataSaver}
                  disabled={isSavingSettings}
                  onChange={(val) => void patchSetting({ dataSaver: val })}
                />
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 4.5: AI CHATBOT FOR IMPRESSIONS & ENGAGEMENT */}
      {activeTab === 'ai' && (
        <div className="space-y-5">
          <div className="bg-white dark:bg-[#1a1d23] border border-slate-200/80 dark:border-[#2d333b] rounded-2xl p-6 shadow-xs space-y-5">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#FF3366] to-[#FFAA00] text-white flex items-center justify-center shrink-0 shadow-xs">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-[#f3f4f6]">
                  AI Chatbot for Impressions &amp; Engagement
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  Personal growth assistant for registered creators. Analyzes your real post impressions, engagement rate, hashtags, and Reels/Stories to help you grow.
                </p>
              </div>
            </div>

            {isLoadingSettings || !settings ? (
              <div className="py-8 flex justify-center">
                <RefreshCw className="w-5 h-5 text-slate-400 animate-spin" />
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-[#262a32]">
                <ToggleRow
                  title="Enable AI Chatbot"
                  description="Turn the floating AI Growth Assistant ON or OFF across Feed, Explore, Profile, and Post Composer."
                  checked={settings.aiChatbotEnabled}
                  disabled={isSavingSettings}
                  onChange={(val) => void patchSetting({ aiChatbotEnabled: val })}
                />

                <div className="pt-4 space-y-2.5">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-[#f3f4f6]">
                      Assistant coaching style
                    </p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      Choose how the AI chatbot frames your impression &amp; engagement advice
                    </p>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {([
                      { id: 'growth', label: 'Growth', desc: 'Reach & hooks' },
                      { id: 'creative', label: 'Creative', desc: 'Storytelling' },
                      { id: 'analytical', label: 'Analytical', desc: 'Metrics first' },
                      { id: 'friendly', label: 'Friendly', desc: 'Warm & casual' },
                    ] as const).map((opt) => {
                      const active = settings.aiChatbotTone === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={isSavingSettings || !settings.aiChatbotEnabled}
                          onClick={() =>
                            void patchSetting({
                              aiChatbotTone: opt.id as AiChatbotTone,
                            })
                          }
                          className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-50 ${
                            active
                              ? 'border-[#FF3366] bg-rose-50 dark:bg-rose-950/30 text-[#FF3366]'
                              : 'border-slate-200 dark:border-[#2d333b] text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-[#22272e]'
                          }`}
                        >
                          <p className="text-xs font-semibold">{opt.label}</p>
                          <p className="text-[11px] opacity-75">{opt.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="bg-slate-50 dark:bg-[#14171c] border border-slate-200/80 dark:border-[#2d333b] rounded-2xl p-5 space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              How you can use it
            </p>
            <ul className="text-xs text-slate-600 dark:text-zinc-300 space-y-1.5 list-disc pl-4">
              <li>Tap the <strong>AI Growth</strong> button at the bottom-right from any page when enabled.</li>
              <li>Inspect your live <strong>Growth Score, Total Impressions, and Engagement Rate</strong>.</li>
              <li>Generate high-engagement post hooks and send them to the <strong>Post Composer</strong> in one click.</li>
              <li>Turn it off anytime right here — your chat UI and AI endpoints will immediately pause.</li>
            </ul>
          </div>
        </div>
      )}

      {/* TAB 5: SECURITY & ACCOUNT DATA */}
      {activeTab === 'security' && (
        <div className="space-y-5">
          {/* Connected Sign-In Methods */}
          <div className="bg-white dark:bg-[#1a1d23] border border-slate-200/80 dark:border-[#2d333b] rounded-2xl p-6 shadow-xs space-y-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-[#f3f4f6]">
                Sign-in methods
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Ways you can authenticate into your Enj. account
              </p>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-[#262a32]">
              <div className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-slate-50 dark:bg-[#121418] border border-slate-200 dark:border-[#2d333b] flex items-center justify-center">
                    <GoogleIcon className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-[#f3f4f6]">Google</p>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      One-click OAuth sign-in
                    </p>
                  </div>
                </div>
                {authMethods.hasGoogle ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
                    <Check className="w-3 h-3" />
                    Connected
                  </span>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void api.auth.signInWithGoogle('/settings/profile')}
                  >
                    Connect
                  </Button>
                )}
              </div>

              <div className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-slate-50 dark:bg-[#121418] border border-slate-200 dark:border-[#2d333b] flex items-center justify-center text-slate-600 dark:text-zinc-300">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-[#f3f4f6]">
                      Email &amp; Password
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">{user.email}</p>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                    authMethods.hasPassword
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400'
                      : 'bg-slate-100 dark:bg-[#22272e] text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  {authMethods.hasPassword ? 'Active' : 'Not set'}
                </span>
              </div>
            </div>
          </div>

          {/* Change or Set Password (with Resend email reset) */}
          <div className="bg-white dark:bg-[#1a1d23] border border-slate-200/80 dark:border-[#2d333b] rounded-2xl p-6 shadow-xs space-y-4">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-[#f3f4f6]">
                  {authMethods.hasPassword ? 'Change password' : 'Set a password'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  {authMethods.hasPassword
                    ? 'Use at least 8 characters to keep your account secure'
                    : 'Signed in with Google — send a setup link to your email to add a password'}
                </p>
              </div>

              <button
                type="button"
                disabled={isSendingResetEmail}
                onClick={async () => {
                  setIsSendingResetEmail(true);
                  try {
                    await api.auth.requestPasswordReset(user.email);
                    setResetEmailSent(true);
                    showToast(`Password reset link sent to ${user.email}`, 'success');
                  } catch (err: any) {
                    showToast(err?.message || 'Unable to send reset email', 'error');
                  } finally {
                    setIsSendingResetEmail(false);
                  }
                }}
                className="text-xs font-semibold text-[#FF3366] hover:underline cursor-pointer disabled:opacity-50"
              >
                {isSendingResetEmail
                  ? 'Sending email...'
                  : resetEmailSent
                    ? 'Reset email sent ✓'
                    : authMethods.hasPassword
                      ? 'Forgot password? Email reset link'
                      : 'Email password setup link'}
              </button>
            </div>

            {authMethods.hasPassword && (
              <form onSubmit={handleChangePassword} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    type="password"
                    placeholder="Current password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                  />
                  <Input
                    type="password"
                    placeholder="New password (8+ chars)"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    minLength={8}
                    required
                  />
                </div>

                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-zinc-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={revokeOthersOnPassword}
                      onChange={(e) => setRevokeOthersOnPassword(e.target.checked)}
                      className="rounded border-slate-300 text-[#FF3366] focus:ring-[#FF3366]"
                    />
                    <span>Sign out other devices after change</span>
                  </label>

                  <Button type="submit" variant="primary" size="sm" isLoading={isChangingPassword}>
                    Update password
                  </Button>
                </div>
              </form>
            )}
          </div>

          {/* Active Sessions */}
          <div className="bg-white dark:bg-[#1a1d23] border border-slate-200/80 dark:border-[#2d333b] rounded-2xl p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Devices className="w-4 h-4 text-slate-500 dark:text-zinc-400" />
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-[#f3f4f6]">
                    Active sessions
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Devices currently signed in to your account
                  </p>
                </div>
              </div>

              {sessions.length > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    try {
                      await api.settings.revokeOtherSessions();
                      setSessions((prev) => prev.filter((s) => s.current));
                      showToast('Signed out other devices', 'success');
                    } catch (err: any) {
                      showToast(err?.message || 'Unable to revoke sessions', 'error');
                    }
                  }}
                >
                  Sign out others
                </Button>
              )}
            </div>

            {isLoadingSecurity ? (
              <p className="text-xs text-slate-500">Loading active sessions...</p>
            ) : sessions.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-zinc-400">No active sessions found.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-[#262a32]">
                {sessions.map((session) => (
                  <div key={session.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-semibold text-slate-900 dark:text-[#f3f4f6]">
                          {session.device}
                        </p>
                        {session.current && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
                            <Check className="w-3 h-3" />
                            Current
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Signed in {new Date(session.createdAt).toLocaleDateString()}
                        {session.ipAddress ? ` · ${session.ipAddress}` : ''}
                      </p>
                    </div>

                    {!session.current && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-rose-500"
                        onClick={async () => {
                          try {
                            await api.settings.revokeSession(session.id);
                            setSessions((prev) => prev.filter((s) => s.id !== session.id));
                            showToast('Session revoked', 'info');
                          } catch (err: any) {
                            showToast(err?.message || 'Unable to revoke session', 'error');
                          }
                        }}
                      >
                        Revoke
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Export Data & Delete Account */}
          <div className="bg-white dark:bg-[#1a1d23] border border-slate-200/80 dark:border-[#2d333b] rounded-2xl p-6 shadow-xs space-y-5">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-[#f3f4f6]">
                  Download your data
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Export your profile, posts, bookmarks, comments, and followers as JSON
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                isLoading={isExporting}
                onClick={handleExportData}
                className="gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>Export JSON</span>
              </Button>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-[#262a32] flex items-center justify-between gap-4 flex-wrap">
              <div>
                <h2 className="text-sm font-bold text-rose-600 dark:text-rose-400">
                  Delete account
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Permanently remove your profile, posts, messages, and uploaded media
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowDeleteConfirm(true)}
                className="gap-1.5 border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete account</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Account Confirmation Modal */}
      <ConfirmDialog
        isOpen={showDeleteConfirm}
        title="Permanently delete account?"
        message="This action cannot be undone. Type DELETE below and enter your password to confirm."
        confirmLabel={isDeletingAccount ? 'Deleting...' : 'Delete permanently'}
        cancelLabel="Cancel"
        onConfirm={() => void handleDeleteAccount()}
        onCancel={() => {
          setShowDeleteConfirm(false);
          setDeleteConfirmText('');
          setDeletePassword('');
        }}
      >
        <div className="space-y-3 pt-2">
          <Input
            type="text"
            placeholder='Type DELETE to confirm'
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
          />
          <Input
            type="password"
            placeholder="Account password (if using email login)"
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
          />
        </div>
      </ConfirmDialog>
    </div>
  );
};
