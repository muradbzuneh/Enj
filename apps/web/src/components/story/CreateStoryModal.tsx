/**
 * CreateStoryModal Component
 * 9:16 Direct Story Composer combining Instagram canvas simplicity, Telegram caption placement,
 * and TikTok-ready photo/video uploads without stock clutter.
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Upload,
  Image as ImageIcon,
  Link,
  Trash2,
  Check,
  Palette,
} from '@/components/ui/icons';
import { Avatar } from '../ui/Avatar';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../services/api';
import { uploadFile } from '../../lib/upload';
import { isVideoMediaUrl, resolveMediaUrl } from '../../lib/resolveMediaUrl';
import { STORY_BACKGROUNDS, STORY_MOOD_EMOJIS } from './storyTheme';
import type { Story } from '../../types';

export interface CreateStoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStoryCreated: (newStory: Story) => void;
}

const MAX_STORY_TEXT = 220;
const MAX_STORY_FILE_BYTES = 20 * 1024 * 1024;

export const CreateStoryModal: React.FC<CreateStoryModalProps> = ({
  isOpen,
  onClose,
  onStoryCreated,
}) => {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [textContent, setTextContent] = useState('');
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [uploadedKind, setUploadedKind] = useState<'image' | 'video' | null>(null);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');
  const [selectedBg, setSelectedBg] = useState(STORY_BACKGROUNDS[0]);
  const [selectedEmoji, setSelectedEmoji] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting && !isUploading) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, isUploading, onClose]);

  if (!isOpen) return null;

  const isVideo = uploadedKind === 'video' || isVideoMediaUrl(mediaUrl);
  const hasContent = Boolean(textContent.trim() || mediaUrl);
  const resolvedMedia = mediaUrl ? resolveMediaUrl(mediaUrl) : '';

  const handleReset = () => {
    setTextContent('');
    setMediaUrl(null);
    setUploadedKind(null);
    setUrlDraft('');
    setShowUrlInput(false);
    setSelectedEmoji('');
    setSelectedBg(STORY_BACKGROUNDS[0]);
  };

  const handleClose = () => {
    if (isUploading || isSubmitting) return;
    handleReset();
    onClose();
  };

  const processSelectedFile = async (file: File) => {
    const isMedia = file.type.startsWith('image/') || file.type.startsWith('video/');
    if (!isMedia) {
      showToast('Please choose an image or video file.', 'error');
      return;
    }
    if (file.size > MAX_STORY_FILE_BYTES) {
      showToast('File size must be under 20MB.', 'error');
      return;
    }

    setIsUploading(true);
    try {
      const result = await uploadFile(file);
      setMediaUrl(result.url);
      setUploadedKind(result.type);
      setShowUrlInput(false);
      setUrlDraft('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to upload media.', 'error');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void processSelectedFile(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processSelectedFile(file);
  };

  const handleApplyUrl = () => {
    const trimmed = urlDraft.trim();
    if (!trimmed) return;
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
      showToast('Enter a valid http:// or https:// media URL.', 'error');
      return;
    }
    setMediaUrl(trimmed);
    setUploadedKind(isVideoMediaUrl(trimmed) ? 'video' : 'image');
    setShowUrlInput(false);
  };

  const clearMedia = () => {
    setMediaUrl(null);
    setUploadedKind(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasContent || isUploading || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const newStory = await api.stories.create({
        textContent: textContent.trim(),
        mediaUrl: mediaUrl || null,
        gradient: selectedBg.gradient,
        moodEmoji: selectedEmoji || undefined,
      });
      onStoryCreated(newStory);
      showToast('Story published for 24 hours.', 'success');
      handleReset();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not publish story.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="New Story"
    >
      <div className="w-full max-w-[780px] max-h-[92vh] bg-[#111318] border border-white/10 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Compact Studio Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleClose}
              disabled={isUploading || isSubmitting}
              aria-label="Close story studio"
              className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-40"
            >
              <X className="w-4 h-4" />
            </button>
            <h2 className="text-sm font-bold text-white tracking-tight">New Story</h2>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-white/8 text-zinc-300 border border-white/10">
              24h
            </span>
          </div>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={!hasContent || isUploading || isSubmitting}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#FF3366] hover:bg-[#e11d48] text-white text-xs font-bold shadow-sm transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {isUploading ? (
              'Uploading...'
            ) : isSubmitting ? (
              'Sharing...'
            ) : (
              <>
                <Check className="w-3.5 h-3.5" />
                Share story
              </>
            )}
          </button>
        </div>

        {/* Main Studio Workspace */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-4 sm:p-6 flex flex-col md:flex-row items-center md:items-stretch justify-center gap-6"
        >
          {/* Left: Live 9:16 Preview Canvas */}
          <div className="shrink-0 flex flex-col items-center gap-2">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`relative aspect-[9/16] w-[240px] sm:w-[272px] rounded-2xl overflow-hidden shadow-2xl border transition-all bg-gradient-to-br ${selectedBg.gradient} ${
                isDragging ? 'border-[#FF3366] ring-2 ring-[#FF3366]/40 scale-[1.01]' : 'border-white/15'
              }`}
            >
              {/* Crisp Full-Bleed Media (no opacity wash or blend distortion) */}
              {mediaUrl && (
                <>
                  {isVideo ? (
                    <video
                      src={resolvedMedia}
                      autoPlay
                      loop
                      muted
                      playsInline
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : (
                    <img
                      src={resolvedMedia}
                      alt="Story media preview"
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  )}
                  <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/60 to-transparent pointer-events-none" />
                  <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/75 via-black/30 to-transparent pointer-events-none" />
                </>
              )}

              {/* Simulated Viewer Header Overlay */}
              <div className="relative z-10 px-3 pt-2.5 flex flex-col gap-2 pointer-events-none">
                <div className="h-[2.5px] w-full rounded-full bg-white/85" />
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 min-w-0">
                    <Avatar src={user?.image} name={user?.name || 'You'} size="xs" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-white truncate drop-shadow-sm">
                        {user?.name || 'You'}
                      </p>
                    </div>
                    <span className="text-[10px] text-white/75">Just now</span>
                  </div>
                  {selectedEmoji && (
                    <span className="text-sm leading-none bg-black/35 backdrop-blur-sm px-1.5 py-0.5 rounded-full border border-white/15">
                      {selectedEmoji}
                    </span>
                  )}
                </div>
              </div>

              {/* Remove Media Quick Button */}
              {mediaUrl && !isUploading && (
                <button
                  type="button"
                  onClick={clearMedia}
                  aria-label="Remove attached media"
                  className="absolute top-11 right-2.5 z-20 w-7 h-7 rounded-full bg-black/60 hover:bg-rose-600 text-white flex items-center justify-center backdrop-blur-md border border-white/15 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}

              {/* Text-Only Center Typography vs Media Bottom Caption */}
              {!mediaUrl ? (
                <div className="relative z-10 h-[calc(100%-56px)] flex flex-col items-center justify-center px-5 text-center">
                  {textContent.trim() ? (
                    <p className="text-lg sm:text-xl font-bold leading-snug text-white tracking-tight break-words whitespace-pre-wrap drop-shadow-sm">
                      {textContent}
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex flex-col items-center gap-2 px-4 py-4 rounded-xl bg-black/25 hover:bg-black/35 border border-white/15 text-white/90 transition-colors cursor-pointer"
                    >
                      <ImageIcon className="w-6 h-6 text-white/80" />
                      <span className="text-xs font-semibold">Drop photo or video</span>
                      <span className="text-[10px] text-white/65">or write text on the right</span>
                    </button>
                  )}
                </div>
              ) : (
                textContent.trim() && (
                  <div className="absolute inset-x-3 bottom-4 z-10 pointer-events-none">
                    <div className="px-3 py-2 rounded-xl bg-black/55 backdrop-blur-md border border-white/10">
                      <p className="text-xs sm:text-[13px] font-medium text-white leading-snug break-words whitespace-pre-wrap">
                        {textContent}
                      </p>
                    </div>
                  </div>
                )
              )}

              {/* Upload Progress Overlay */}
              {isUploading && (
                <div className="absolute inset-0 z-30 bg-black/65 backdrop-blur-xs flex flex-col items-center justify-center gap-2 text-white">
                  <div className="w-7 h-7 rounded-full border-2 border-white/25 border-t-[#FF3366] animate-spin" />
                  <span className="text-xs font-semibold">Uploading media...</span>
                </div>
              )}
            </div>
          </div>

          {/* Right: Compact Tool Controls */}
          <div className="w-full flex-1 flex flex-col justify-between gap-4 min-w-0">
            <div className="space-y-4">
              {/* Media Picker + Optional URL */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Media
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowUrlInput((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-white transition-colors cursor-pointer"
                  >
                    <Link className="w-3 h-3" />
                    {showUrlInput ? 'Hide URL' : 'Paste URL'}
                  </button>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,video/*"
                  onChange={handleFileChange}
                  className="hidden"
                />

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploading}
                    className="flex-1 flex items-center justify-center gap-2 h-10 px-3.5 rounded-xl bg-[#1a1d24] hover:bg-[#222630] border border-white/10 text-xs font-semibold text-zinc-200 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="w-4 h-4 text-[#FF3366]" />
                    {mediaUrl ? 'Replace photo or video' : 'Upload photo or video'}
                  </button>

                  {mediaUrl && (
                    <button
                      type="button"
                      onClick={clearMedia}
                      className="h-10 px-3 rounded-xl bg-[#1a1d24] hover:bg-rose-500/15 border border-white/10 hover:border-rose-500/30 text-xs font-medium text-zinc-300 hover:text-rose-400 transition-colors cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>

                {showUrlInput && (
                  <div className="mt-2 flex gap-2">
                    <input
                      type="url"
                      value={urlDraft}
                      onChange={(e) => setUrlDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleApplyUrl();
                        }
                      }}
                      placeholder="https://example.com/photo.jpg"
                      className="flex-1 h-9 px-3 rounded-lg bg-[#0b0d11] border border-white/10 focus:border-[#FF3366] text-xs text-white placeholder:text-zinc-500 outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleApplyUrl}
                      className="h-9 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition-colors cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                )}
              </div>

              {/* Caption / Story Text */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label
                    htmlFor="story-text-input"
                    className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
                  >
                    {mediaUrl ? 'Bottom caption' : 'Story text'}
                  </label>
                  <span className="text-[11px] font-medium text-zinc-500">
                    {textContent.length}/{MAX_STORY_TEXT}
                  </span>
                </div>
                <textarea
                  id="story-text-input"
                  value={textContent}
                  onChange={(e) => setTextContent(e.target.value)}
                  maxLength={MAX_STORY_TEXT}
                  rows={3}
                  placeholder={
                    mediaUrl
                      ? 'Add a short caption for the bottom bar...'
                      : 'Write something for your 24h story...'
                  }
                  className="w-full rounded-xl bg-[#1a1d24] border border-white/10 focus:border-[#FF3366] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 resize-none outline-none transition-colors"
                />
              </div>

              {/* Canvas Background Swatches */}
              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  <Palette className="w-3.5 h-3.5 text-zinc-400" />
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Backdrop
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  {STORY_BACKGROUNDS.map((preset) => {
                    const active = selectedBg.id === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setSelectedBg(preset)}
                        title={preset.label}
                        aria-label={preset.label}
                        aria-pressed={active}
                        style={{ background: preset.swatchStyle }}
                        className={`w-7 h-7 rounded-full transition-transform cursor-pointer flex items-center justify-center ${
                          active
                            ? 'ring-2 ring-white ring-offset-2 ring-offset-[#111318] scale-110'
                            : 'opacity-80 hover:opacity-100 hover:scale-105 border border-white/15'
                        }`}
                      >
                        {active && <Check className="w-3.5 h-3.5 text-white drop-shadow" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Mood Sticker */}
              <div>
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                  Sticker tag
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {STORY_MOOD_EMOJIS.map((emoji) => {
                    const active = selectedEmoji === emoji;
                    return (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => setSelectedEmoji((prev) => (prev === emoji ? '' : emoji))}
                        aria-pressed={active}
                        className={`w-8 h-8 rounded-lg text-base flex items-center justify-center transition-all cursor-pointer ${
                          active
                            ? 'bg-[#FF3366]/20 border border-[#FF3366] scale-105'
                            : 'bg-[#1a1d24] border border-white/10 hover:bg-[#222630]'
                        }`}
                      >
                        {emoji}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <p className="text-[11px] text-zinc-500 pt-2 border-t border-white/10">
              Stories expire automatically after 24 hours. Videos play muted by default with audio toggle.
            </p>
          </div>
        </form>
      </div>
    </div>
  );
};
