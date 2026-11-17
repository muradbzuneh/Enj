/**
 * Modal to edit an existing post owned by the current user.
 * Endpoint: PATCH /api/posts/:id
 *
 * The caption and the media can both be changed: the media can be replaced
 * with a new upload or removed completely.
 */

import React, { useState, useEffect, useRef } from 'react';
import { ImageIcon, Trash2, RefreshCw, Loader2 } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Textarea } from '../ui/Textarea';
import { Button } from '../ui/Button';
import { api } from '../../services/api';
import { uploadFile } from '../../lib/upload';
import { resolveMediaUrl } from '../../lib/resolveMediaUrl';
import { useToast } from '../../context/ToastContext';
import type { Post } from '../../types';

export interface EditPostModalProps {
  post: Post | null;
  isOpen: boolean;
  onClose: () => void;
  onPostUpdated: (updatedPost: Post) => void;
}

export const EditPostModal: React.FC<EditPostModalProps> = ({
  post,
  isOpen,
  onClose,
  onPostUpdated,
}) => {
  const [content, setContent] = useState('');
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (post) {
      setContent(post.content);
      setMediaUrl(post.mediaUrl ?? null);
      setError(null);
    }
  }, [post]);

  if (!post) return null;

  const contentChanged = content.trim() !== post.content;
  const mediaChanged = (mediaUrl ?? null) !== (post.mediaUrl ?? null);
  const hasChanges = contentChanged || mediaChanged;

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;

    setIsUploading(true);
    setError(null);
    try {
      const uploaded = await uploadFile(file);
      setMediaUrl(uploaded.url);
    } catch (err: any) {
      setError(err?.message || 'Failed to upload the media');
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || isUploading) return;

    // A post needs a caption or media - never leave it completely empty.
    if (!content.trim() && !mediaUrl) {
      setError('A post needs a caption or a media file.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const updated = await api.posts.update(
        post.id,
        content.trim(),
        mediaChanged ? mediaUrl : undefined,
      );
      showToast('Post updated successfully', 'success');
      onPostUpdated(updated);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to update post');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Edit Post">
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Media */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
            Media
          </label>

          {mediaUrl ? (
            <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-[#2d333b] bg-slate-50 dark:bg-[#121418]">
              {/\.(mp4|webm|ogg|mov|avi|mkv|quicktime)$/i.test(mediaUrl) ? (
                <video
                  src={resolveMediaUrl(mediaUrl)}
                  className="w-full max-h-64 object-cover"
                  muted
                  playsInline
                />
              ) : (
                <img
                  src={resolveMediaUrl(mediaUrl)}
                  alt="Current media"
                  className="w-full max-h-64 object-cover"
                />
              )}

              <div className="absolute bottom-2 right-2 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                  className="flex items-center gap-1.5 rounded-full bg-black/60 backdrop-blur-sm px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-black/75 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isUploading ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3 h-3" />
                  )}
                  Replace
                </button>

                <button
                  type="button"
                  onClick={() => setMediaUrl(null)}
                  className="flex items-center gap-1.5 rounded-full bg-black/60 backdrop-blur-sm px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-600 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Remove
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              className="w-full flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-200 dark:border-[#2d333b] py-8 text-xs text-slate-500 dark:text-zinc-400 hover:border-[#FF3366]/50 hover:text-[#FF3366] transition-colors cursor-pointer disabled:opacity-50"
            >
              {isUploading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <ImageIcon className="w-5 h-5" />
              )}
              <span className="font-semibold">
                {isUploading ? 'Uploading...' : 'Add an image or video'}
              </span>
              <span className="text-[11px]">JPEG, PNG, GIF, WebP or MP4 up to 20MB</span>
            </button>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            className="hidden"
            onChange={(e) => {
              handleFileSelected(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>

        <Textarea
          id="edit-post-content"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          maxLength={280}
          currentLength={content.length}
          error={error || undefined}
          rows={4}
        />

        <div className="flex justify-end gap-2.5 pt-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={!hasChanges || isSubmitting || isUploading}
            isLoading={isSubmitting}
          >
            Save changes
          </Button>
        </div>
      </form>
    </Modal>
  );
};
