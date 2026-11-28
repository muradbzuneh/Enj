import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Send,
  ArrowLeft,
  Loader2,
  Check,
  CheckCheck,
  Image as ImageIcon,
  Reply,
  Trash2,
  Timer,
  X,
} from '@/components/ui/icons';
import { Avatar } from '../ui/Avatar';
import { MediaImage } from '../post/MediaImage';
import { VideoPlayer } from '../post/VideoPlayer';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../services/api';
import { uploadFile } from '../../lib/upload';
import { resolveMediaUrl, isVideoMediaUrl } from '../../lib/resolveMediaUrl';
import { SOCKET_EVENTS, emitTyping, emitConversationRead, emitConversationJoin } from '../../lib/socket';
import type { MessageItem, MessageReplyPreview } from '../../services/messages.service';

interface MessageBubble extends MessageItem {
  /** Local only - the message is still being sent. */
  pending?: boolean;
}

const EXPIRY_OPTIONS: Array<{ label: string; seconds: number | null }> = [
  { label: 'Off', seconds: null },
  { label: '30s', seconds: 30 },
  { label: '5m', seconds: 300 },
  { label: '24h', seconds: 86400 },
];

export interface ChatPanelProps {
  conversationId: string;
  otherUser: { id: string; name: string; username: string | null; image?: string | null };
  onBack: () => void;
}

export const ChatPanel: React.FC<ChatPanelProps> = ({ conversationId, otherUser, onBack }) => {
  const { user } = useAuth();
  const { socket, typingUsers, onlineUserIds, refreshUnreadMessages } = useSocket();
  const { showToast } = useToast();
  const [messages, setMessages] = useState<MessageBubble[]>([]);
  const [inputText, setInputText] = useState('');
  const [attachedMedia, setAttachedMedia] = useState<{ url: string; type: 'image' | 'video' } | null>(null);
  const [replyTarget, setReplyTarget] = useState<MessageReplyPreview | null>(null);
  const [expiryIndex, setExpiryIndex] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const typingTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevMessageCountRef = useRef(0);
  const isTyping = Boolean(typingUsers[conversationId]);
  const otherIsOnline = onlineUserIds.has(otherUser.id);
  const currentExpiry = EXPIRY_OPTIONS[expiryIndex] ?? EXPIRY_OPTIONS[0];

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  /* ---------------- load ---------------- */

  useEffect(() => {
    let mounted = true;
    setIsLoading(true);
    setReplyTarget(null);
    setAttachedMedia(null);

    const load = async () => {
      try {
        const res = await api.messages.getMessages(conversationId);
        if (mounted) {
          setMessages(res.items as MessageBubble[]);
          refreshUnreadMessages();
        }
      } catch {} finally {
        if (mounted) setIsLoading(false);
      }
    };

    load();
    emitConversationJoin(conversationId);

    return () => {
      mounted = false;
    };
  }, [conversationId, refreshUnreadMessages]);

  /* ---------------- live messages ---------------- */

  useEffect(() => {
    if (!socket) return;

    const onNewMessage = (message: MessageBubble) => {
      if (message.conversationId !== conversationId) return;

      setMessages((prev) => {
        if (prev.some((m) => m.id === message.id)) return prev;
        return [...prev, message];
      });

      if (message.authorId !== user?.id) {
        emitConversationRead(conversationId);
        emitConversationJoin(conversationId);
        refreshUnreadMessages();
      }
    };

    const onDelivered = (payload: { messageId: string; deliveredAt: string }) => {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === payload.messageId ? { ...m, deliveredAt: payload.deliveredAt } : m,
        ),
      );
    };

    const onRead = (payload: { messageId?: string; conversationId?: string; readAt: string }) => {
      setMessages((prev) =>
        prev.map((m) =>
          m.authorId === user?.id &&
          (!payload.messageId || payload.messageId === m.id)
            ? { ...m, read: true, readAt: payload.readAt, deliveredAt: m.deliveredAt ?? payload.readAt }
            : m,
        ),
      );
    };

    const onDeleted = (payload: { conversationId?: string; messageId?: string }) => {
      if (payload.conversationId && payload.conversationId !== conversationId) return;
      if (!payload.messageId) return;
      setMessages((prev) => prev.filter((m) => m.id !== payload.messageId));
    };

    socket.on(SOCKET_EVENTS.MESSAGE_NEW, onNewMessage);
    socket.on(SOCKET_EVENTS.MESSAGE_DELIVERED, onDelivered);
    socket.on(SOCKET_EVENTS.MESSAGE_READ, onRead);
    socket.on(SOCKET_EVENTS.MESSAGE_DELETED, onDeleted);

    return () => {
      socket.off(SOCKET_EVENTS.MESSAGE_NEW, onNewMessage);
      socket.off(SOCKET_EVENTS.MESSAGE_DELIVERED, onDelivered);
      socket.off(SOCKET_EVENTS.MESSAGE_READ, onRead);
      socket.off(SOCKET_EVENTS.MESSAGE_DELETED, onDeleted);
    };
  }, [socket, conversationId, user?.id, refreshUnreadMessages]);

  /* ---------------- disappearing message prune ---------------- */

  useEffect(() => {
    const expiring = messages.filter((m) => m.expiresAt);
    if (expiring.length === 0) return;

    const interval = setInterval(() => {
      const now = Date.now();
      setMessages((prev) =>
        prev.filter((m) => !m.expiresAt || new Date(m.expiresAt).getTime() > now),
      );
    }, 1000);

    return () => clearInterval(interval);
  }, [messages]);

  /* ---------------- read receipts ---------------- */

  useEffect(() => {
    const hasUnread = messages.some((m) => m.authorId !== user?.id && !m.read);
    if (!hasUnread) return;

    emitConversationRead(conversationId);
    emitConversationJoin(conversationId);
  }, [messages, user?.id, conversationId]);

  useEffect(() => {
    if (messages.length > prevMessageCountRef.current) {
      scrollToBottom();
    }
    prevMessageCountRef.current = messages.length;
  }, [messages.length, scrollToBottom]);

  useEffect(() => {
    prevMessageCountRef.current = 0;
  }, [conversationId]);

  /* ---------------- typing ---------------- */

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInputText(e.target.value);

    if (!socket) return;

    emitTyping(conversationId, true);
    if (typingTimeout.current) clearTimeout(typingTimeout.current);
    typingTimeout.current = setTimeout(() => {
      emitTyping(conversationId, false);
    }, 2000);
  };

  useEffect(() => {
    return () => {
      if (typingTimeout.current) clearTimeout(typingTimeout.current);
      emitTyping(conversationId, false);
    };
  }, [conversationId]);

  /* ---------------- media & send ---------------- */

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
      showToast('Please select an image or video file', 'error');
      return;
    }
    setIsUploading(true);
    try {
      const uploaded = await uploadFile(file);
      setAttachedMedia(uploaded);
    } catch (err: any) {
      showToast(err?.message || 'Failed to upload attachment', 'error');
    } finally {
      setIsUploading(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = inputText.trim();
    if ((!content && !attachedMedia) || isSending || isUploading) return;

    setIsSending(true);
    emitTyping(conversationId, false);

    try {
      const msg = await api.messages.sendMessage(conversationId, {
        content,
        mediaUrl: attachedMedia?.url ?? null,
        mediaType: attachedMedia?.type ?? null,
        replyToId: replyTarget?.id ?? null,
        expiresInSeconds: currentExpiry.seconds,
      });
      setInputText('');
      setAttachedMedia(null);
      setReplyTarget(null);
      setMessages((prev) =>
        prev.some((m) => m.id === msg.id) ? prev : [...prev, msg as MessageBubble],
      );
    } catch (err: any) {
      showToast(err?.message || 'Failed to send message', 'error');
    } finally {
      setIsSending(false);
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    try {
      await api.messages.deleteMessage(conversationId, messageId);
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete message', 'error');
    }
  };

  const isLastOwnMessage = (msg: MessageBubble) => {
    if (msg.authorId !== user?.id) return false;
    const index = messages.findIndex((m) => m.id === msg.id);
    return index === messages.length - 1;
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200/80 dark:border-[#2d333b]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="md:hidden p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-[#22272e] cursor-pointer"
            aria-label="Back"
          >
            <ArrowLeft className="w-5 h-5 text-slate-600 dark:text-zinc-400" />
          </button>

          <div className="relative">
            <Avatar src={otherUser.image} name={otherUser.name} size="sm" />
            {otherIsOnline && (
              <span
                className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#1a1d23]"
                title="Online"
              />
            )}
          </div>

          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 dark:text-[#f3f4f6] truncate">
              {otherUser.name}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
              {isTyping ? (
                <span className="text-[#FF3366] font-medium">typing…</span>
              ) : otherIsOnline ? (
                <span className="text-emerald-500 font-medium">online</span>
              ) : (
                `@${otherUser.username}`
              )}
            </p>
          </div>
        </div>

        {/* Optional Disappearing Message Timer */}
        <button
          type="button"
          onClick={() => setExpiryIndex((i) => (i + 1) % EXPIRY_OPTIONS.length)}
          title={`Disappearing messages: ${currentExpiry.label}`}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
            currentExpiry.seconds
              ? 'border-[#FF3366]/40 bg-rose-50 dark:bg-rose-950/30 text-[#FF3366]'
              : 'border-slate-200 dark:border-[#2d333b] text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
          }`}
        >
          <Timer className="w-3.5 h-3.5" />
          <span>{currentExpiry.label}</span>
        </button>
      </div>

      {/* Messages */}
      <div ref={containerRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {isLoading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="w-5 h-5 text-slate-400 animate-spin" />
          </div>
        ) : messages.length === 0 ? (
          <div className="text-center py-10">
            <p className="text-xs text-slate-400 dark:text-zinc-500">No messages yet. Say hello!</p>
          </div>
        ) : (
          messages.map((msg) => {
            const isOwn = msg.authorId === user?.id;
            const isVideo = msg.mediaType === 'video' || isVideoMediaUrl(msg.mediaUrl);

            return (
              <div key={msg.id} className={`group flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
                <div className={`flex items-end gap-2 max-w-[78%] ${isOwn ? 'flex-row-reverse' : ''}`}>
                  {!isOwn && (
                    <Avatar
                      src={msg.author.image}
                      name={msg.author.name}
                      size="sm"
                      className="w-6 h-6 shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <div className={`flex items-center gap-1.5 ${isOwn ? 'flex-row-reverse' : ''}`}>
                      <div
                        className={`px-3.5 py-2 rounded-2xl text-sm leading-relaxed space-y-1.5 ${
                          isOwn
                            ? 'bg-[#FF3366] text-white rounded-br-md'
                            : 'bg-slate-100 dark:bg-[#22272e] text-slate-900 dark:text-[#f3f4f6] rounded-bl-md'
                        }`}
                      >
                        {msg.replyTo && (
                          <div
                            className={`text-[11px] px-2.5 py-1 rounded-lg border-l-2 ${
                              isOwn
                                ? 'bg-black/15 border-white/60 text-white/90'
                                : 'bg-white/70 dark:bg-black/20 border-[#FF3366] text-slate-600 dark:text-zinc-300'
                            }`}
                          >
                            <p className="font-semibold truncate">{msg.replyTo.author.name}</p>
                            <p className="truncate opacity-80">
                              {msg.replyTo.content || (msg.replyTo.mediaUrl ? 'Media attachment' : '')}
                            </p>
                          </div>
                        )}

                        {msg.mediaUrl && (
                          <div className="overflow-hidden rounded-xl max-w-[260px]">
                            {isVideo ? (
                              <VideoPlayer src={resolveMediaUrl(msg.mediaUrl)} className="max-h-56 rounded-xl" />
                            ) : (
                              <MediaImage
                                src={resolveMediaUrl(msg.mediaUrl)}
                                alt="Message attachment"
                                className="w-full max-h-56 object-cover rounded-xl"
                              />
                            )}
                          </div>
                        )}

                        {msg.content && <p className="whitespace-pre-wrap break-words">{msg.content}</p>}
                      </div>

                      {/* Subtle hover actions (Reply / Unsend) */}
                      <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setReplyTarget({
                              id: msg.id,
                              content: msg.content,
                              mediaUrl: msg.mediaUrl,
                              mediaType: msg.mediaType,
                              author: {
                                id: msg.author.id,
                                name: msg.author.name,
                                username: msg.author.username,
                              },
                            })
                          }
                          title="Reply"
                          aria-label="Reply to message"
                          className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-[#22272e] cursor-pointer"
                        >
                          <Reply className="w-3.5 h-3.5" />
                        </button>
                        {isOwn && (
                          <button
                            type="button"
                            onClick={() => handleDeleteMessage(msg.id)}
                            title="Unsend"
                            aria-label="Unsend message"
                            className="p-1 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div
                      className={`flex items-center gap-1 mt-0.5 ${
                        isOwn ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      {msg.expiresAt && (
                        <span title="Disappearing message">
                          <Timer className="w-2.5 h-2.5 text-[#FF3366]" />
                        </span>
                      )}
                      <p className="text-[10px] text-slate-400 dark:text-zinc-500">
                        {new Date(msg.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                      {isOwn && isLastOwnMessage(msg) && (
                        <span title={msg.readAt ? 'Read' : msg.deliveredAt ? 'Delivered' : 'Sent'}>
                          {msg.readAt ? (
                            <CheckCheck className="w-3 h-3 text-sky-400" />
                          ) : msg.deliveredAt ? (
                            <CheckCheck className="w-3 h-3 text-slate-400" />
                          ) : (
                            <Check className="w-3 h-3 text-slate-400" />
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}

        {isTyping && (
          <div className="flex justify-start">
            <div className="flex items-center gap-1 px-3.5 py-2 rounded-2xl bg-slate-100 dark:bg-[#22272e]">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '120ms' }} />
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '240ms' }} />
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Reply / Attachment Preview Strip */}
      {(replyTarget || attachedMedia) && (
        <div className="px-4 py-2 border-t border-slate-100 dark:border-[#262a32] bg-slate-50/70 dark:bg-[#15181e] flex items-center justify-between gap-3">
          {replyTarget ? (
            <div className="min-w-0 flex-1 border-l-2 border-[#FF3366] pl-2.5">
              <p className="text-[11px] font-semibold text-[#FF3366] truncate">
                Replying to {replyTarget.author.name}
              </p>
              <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                {replyTarget.content || 'Media attachment'}
              </p>
            </div>
          ) : (
            <div className="flex items-center gap-2 min-w-0">
              {attachedMedia?.type === 'video' ? (
                <video
                  src={resolveMediaUrl(attachedMedia.url)}
                  className="w-10 h-10 rounded-lg object-cover bg-black"
                  muted
                />
              ) : (
                <img
                  src={resolveMediaUrl(attachedMedia?.url)}
                  alt="Attachment preview"
                  className="w-10 h-10 rounded-lg object-cover"
                />
              )}
              <span className="text-xs text-slate-600 dark:text-zinc-300 truncate">
                Media ready to send
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              if (replyTarget) setReplyTarget(null);
              else setAttachedMedia(null);
            }}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
            aria-label="Clear"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Input */}
      <form
        onSubmit={handleSend}
        className="flex items-center gap-2 px-4 py-3 border-t border-slate-200/80 dark:border-[#2d333b]"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*"
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading || isSending}
          aria-label="Attach photo or video"
          title="Attach photo or video"
          className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-[#22272e] hover:text-[#FF3366] transition-colors cursor-pointer shrink-0 disabled:opacity-40"
        >
          {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4" />}
        </button>

        <input
          type="text"
          value={inputText}
          onChange={handleInputChange}
          placeholder="Type a message..."
          aria-label="Message"
          className="flex-1 text-sm rounded-full border border-slate-200 dark:border-[#2d333b] bg-slate-50 dark:bg-[#121418] px-4 py-2.5 text-slate-900 dark:text-[#f3f4f6] placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#FF3366]/30 focus:border-[#FF3366] transition-all"
          disabled={isSending}
        />
        <button
          type="submit"
          disabled={(!inputText.trim() && !attachedMedia) || isSending || isUploading}
          aria-label="Send message"
          className="w-10 h-10 rounded-full bg-[#FF3366] text-white flex items-center justify-center hover:bg-[#EE2055] active:scale-95 disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer shrink-0"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
