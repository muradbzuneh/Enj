import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Sparkles,
  Send,
  X,
  Trash2,
  TrendingUp,
  Wand2,
  Loader2,
  Settings,
  Eye,
  Heart,
  Copy,
  Check,
} from '@/components/ui/icons';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../services/api';
import type {
  AiChatMessageItem,
  AiChatbotTone,
  UserEngagementInsights,
  UserSettingsData,
} from '../../types';

export interface AiChatbotWidgetProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  onOpenComposeWithText?: (text: string) => void;
}

const DEFAULT_QUICK_PROMPTS = [
  'Analyze my impressions & engagement',
  'Draft a high-engagement post',
  'Best hashtags for my niche',
  'How to boost Reel & Story reach',
];

function renderFormattedText(text: string): React.ReactNode {
  return text.split('\n').map((line, idx) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g).map((part, pIdx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={pIdx} className="font-semibold text-slate-900 dark:text-white">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return part;
    });

    if (line.startsWith('> ')) {
      return (
        <div
          key={idx}
          className="my-1.5 px-3 py-2 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border-l-2 border-[#FF3366] text-slate-800 dark:text-zinc-100 italic"
        >
          {parts.slice(0).map((p, i) => (typeof p === 'string' && i === 0 ? p.slice(2) : p))}
        </div>
      );
    }

    return (
      <p key={idx} className={line.trim() === '' ? 'h-2' : 'leading-relaxed'}>
        {parts}
      </p>
    );
  });
}

export const AiChatbotWidget: React.FC<AiChatbotWidgetProps> = ({
  currentPath,
  onNavigate,
  onOpenComposeWithText,
}) => {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [enabled, setEnabled] = useState<boolean>(false);
  const [tone, setTone] = useState<AiChatbotTone>('growth');
  const [isOpen, setIsOpen] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [insights, setInsights] = useState<UserEngagementInsights | null>(null);
  const [messages, setMessages] = useState<AiChatMessageItem[]>([]);
  const [input, setInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Sync enabled/tone state from user settings on login
  useEffect(() => {
    if (!user) {
      setEnabled(false);
      setIsOpen(false);
      setMessages([]);
      setInsights(null);
      return;
    }

    let active = true;
    api.settings
      .getSettings()
      .then((bundle) => {
        if (!active) return;
        setEnabled(bundle.settings.aiChatbotEnabled ?? true);
        setTone(bundle.settings.aiChatbotTone ?? 'growth');
      })
      .catch(() => {
        if (active) setEnabled(false);
      });

    return () => {
      active = false;
    };
  }, [user?.id]);

  // Listen for live setting changes from SettingsProfilePage
  useEffect(() => {
    const handleSettingsChanged = (e: Event) => {
      const detail = (e as CustomEvent<UserSettingsData>).detail;
      if (!detail) return;
      setEnabled(detail.aiChatbotEnabled);
      setTone(detail.aiChatbotTone);
      if (!detail.aiChatbotEnabled) {
        setIsOpen(false);
      }
    };

    window.addEventListener('enj:ai-settings-changed', handleSettingsChanged);
    return () => {
      window.removeEventListener('enj:ai-settings-changed', handleSettingsChanged);
    };
  }, []);

  const loadChatbotData = useCallback(async () => {
    if (!user || !enabled) return;
    setIsLoadingData(true);
    try {
      const [insightsRes, historyRes] = await Promise.all([
        api.aiChatbot.getInsights(),
        api.aiChatbot.getMessages(),
      ]);
      setInsights(insightsRes.insights);
      setTone(insightsRes.tone);
      setMessages(historyRes);
    } catch {
      // Silently ignore if disabled
    } finally {
      setIsLoadingData(false);
    }
  }, [user, enabled]);

  useEffect(() => {
    if (isOpen && enabled) {
      void loadChatbotData();
    }
  }, [isOpen, enabled, loadChatbotData]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  const handleSend = useCallback(
    async (textOverride?: string, draftText?: string) => {
      const text = (textOverride ?? input).trim();
      if (!text || isSending || !enabled) return;

      if (!textOverride) setInput('');
      setIsSending(true);

      const tempUserMsg: AiChatMessageItem = {
        id: `temp-${Date.now()}`,
        role: 'user',
        content: text,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, tempUserMsg]);

      try {
        const res = await api.aiChatbot.sendMessage(text, {
          page: currentPath,
          draftText,
        });
        setInsights(res.insights);
        setMessages((prev) => [
          ...prev.filter((m) => m.id !== tempUserMsg.id),
          res.userMessage,
          res.assistantMessage,
        ]);
      } catch (err: any) {
        setMessages((prev) => prev.filter((m) => m.id !== tempUserMsg.id));
        showToast(err?.message || 'Unable to reach AI assistant', 'error');
      } finally {
        setIsSending(false);
      }
    },
    [input, isSending, enabled, currentPath, showToast],
  );

  // Allow other components (PostComposer, ProfilePage) to open and prompt the AI
  useEffect(() => {
    const handleOpenRequest = (e: Event) => {
      if (!user || !enabled) return;
      const detail = (e as CustomEvent<{ prompt?: string; draftText?: string }>).detail;
      setIsOpen(true);
      if (detail?.prompt) {
        void handleSend(detail.prompt, detail.draftText);
      }
    };

    window.addEventListener('enj:open-ai-chatbot', handleOpenRequest);
    return () => {
      window.removeEventListener('enj:open-ai-chatbot', handleOpenRequest);
    };
  }, [user, enabled, handleSend]);

  const handleClear = async () => {
    try {
      await api.aiChatbot.clearMessages();
      setMessages([]);
      showToast('AI chat history cleared', 'info');
    } catch {
      showToast('Unable to clear history', 'error');
    }
  };

  const handleCopyDraft = (id: string, text: string) => {
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(text);
      setCopiedId(id);
      showToast('Draft copied!', 'info');
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  // Only available for registered users who have it turned ON in Settings
  if (!user || !enabled) {
    return null;
  }

  return (
    <div className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-40">
      {!isOpen ? (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open AI Growth Assistant"
          className="group flex items-center gap-2 px-4 py-3 rounded-full bg-gradient-to-tr from-[#FF3366] to-[#FF7A00] text-white shadow-lg hover:shadow-xl hover:scale-[1.03] active:scale-[0.98] transition-all cursor-pointer"
        >
          <Sparkles className="w-4 h-4" />
          <span className="text-xs font-bold tracking-tight">AI Growth</span>
        </button>
      ) : (
        <div className="w-[calc(100vw-2rem)] sm:w-[400px] h-[540px] max-h-[80vh] flex flex-col rounded-2xl bg-white dark:bg-[#1a1d23] border border-slate-200/90 dark:border-[#2d333b] shadow-2xl overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3 bg-gradient-to-r from-[#FF3366] to-[#FF7A00] text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-bold truncate">ENJ AI Growth</p>
                  <span className="px-1.5 py-0.5 rounded-full bg-white/20 text-[10px] font-semibold capitalize">
                    {tone}
                  </span>
                </div>
                <p className="text-[11px] text-white/85 truncate">
                  Impressions &amp; Engagement Coach
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                title="AI Settings"
                onClick={() => {
                  setIsOpen(false);
                  onNavigate('/settings/profile');
                }}
                className="p-1.5 rounded-lg hover:bg-white/20 transition-colors cursor-pointer"
              >
                <Settings className="w-4 h-4" />
              </button>
              {messages.length > 0 && (
                <button
                  type="button"
                  title="Clear conversation"
                  onClick={() => void handleClear()}
                  className="p-1.5 rounded-lg hover:bg-white/20 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                title="Close"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/20 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Live Insights Strip */}
          {insights && (
            <div className="px-3.5 py-2 bg-slate-50 dark:bg-[#14171c] border-b border-slate-200/80 dark:border-[#262a32] grid grid-cols-3 gap-2 text-center shrink-0">
              <div>
                <p className="text-[10px] font-medium text-slate-500 dark:text-zinc-400 flex items-center justify-center gap-1">
                  <Eye className="w-3 h-3" />
                  Impressions
                </p>
                <p className="text-xs font-bold text-slate-900 dark:text-[#f3f4f6]">
                  {insights.totalImpressions.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-medium text-slate-500 dark:text-zinc-400 flex items-center justify-center gap-1">
                  <Heart className="w-3 h-3" />
                  Engagement
                </p>
                <p className="text-xs font-bold text-slate-900 dark:text-[#f3f4f6]">
                  {insights.engagementRate}%
                </p>
              </div>
              <div>
                <p className="text-[10px] font-medium text-slate-500 dark:text-zinc-400 flex items-center justify-center gap-1">
                  <TrendingUp className="w-3 h-3" />
                  Growth Score
                </p>
                <p className="text-xs font-bold text-[#FF3366]">
                  {insights.growthScore}/100
                </p>
              </div>
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
            {isLoadingData && messages.length === 0 ? (
              <div className="h-full flex items-center justify-center">
                <Loader2 className="w-5 h-5 text-[#FF3366] animate-spin" />
              </div>
            ) : messages.length === 0 ? (
              <div className="space-y-3 py-2">
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#14171c] border border-slate-200/70 dark:border-[#262a32] space-y-1.5">
                  <p className="text-xs font-bold text-slate-900 dark:text-[#f3f4f6]">
                    Hey {user.name || user.username}! 👋
                  </p>
                  <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                    I track your real ENJ impressions, likes, comments, hashtags, and Reels/Stories to help you grow faster. Ask me anything or tap a quick action:
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {DEFAULT_QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void handleSend(prompt)}
                      className="px-3 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-[#22272e] border border-slate-200 dark:border-[#2d333b] text-slate-700 dark:text-zinc-200 hover:border-[#FF3366] hover:text-[#FF3366] transition-colors cursor-pointer text-left"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === 'user';
                const draft = msg.metadata?.suggestedPostDraft;
                const quickPrompts = msg.metadata?.quickPrompts;

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs ${
                        isUser
                          ? 'bg-[#FF3366] text-white rounded-br-sm'
                          : 'bg-slate-100 dark:bg-[#22272e] text-slate-700 dark:text-zinc-200 rounded-bl-sm'
                      }`}
                    >
                      {isUser ? msg.content : renderFormattedText(msg.content)}
                    </div>

                    {!isUser && draft && (
                      <div className="mt-1.5 flex items-center gap-1.5">
                        {onOpenComposeWithText && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsOpen(false);
                              onOpenComposeWithText(draft);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-[#FF3366] border border-rose-200 dark:border-rose-900/60 text-[11px] font-semibold hover:bg-rose-100 dark:hover:bg-rose-950/70 transition-colors cursor-pointer"
                          >
                            <Wand2 className="w-3 h-3" />
                            Use in Post Composer
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleCopyDraft(msg.id, draft)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-[#22272e] text-slate-600 dark:text-zinc-300 text-[11px] font-medium hover:bg-slate-200 dark:hover:bg-[#2d333b] transition-colors cursor-pointer"
                        >
                          {copiedId === msg.id ? (
                            <Check className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    )}

                    {!isUser &&
                      quickPrompts &&
                      quickPrompts.length > 0 &&
                      msg.id === messages[messages.length - 1]?.id && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {quickPrompts.map((qp) => (
                            <button
                              key={qp}
                              type="button"
                              onClick={() => void handleSend(qp)}
                              className="px-2.5 py-1 rounded-full text-[11px] font-medium border border-slate-200 dark:border-[#2d333b] text-slate-600 dark:text-zinc-300 hover:border-[#FF3366] hover:text-[#FF3366] transition-colors cursor-pointer"
                            >
                              {qp}
                            </button>
                          ))}
                        </div>
                      )}
                  </div>
                );
              })
            )}

            {isSending && (
              <div className="flex items-start">
                <div className="px-3.5 py-2.5 rounded-2xl rounded-bl-sm bg-slate-100 dark:bg-[#22272e] text-slate-500 dark:text-zinc-400 text-xs flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF3366]" />
                  <span>Analyzing your reach...</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="p-3 border-t border-slate-200/80 dark:border-[#262a32] flex items-center gap-2 shrink-0 bg-white dark:bg-[#1a1d23]"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about impressions, hooks, hashtags..."
              disabled={isSending}
              maxLength={1500}
              className="flex-1 bg-slate-100 dark:bg-[#121418] text-slate-900 dark:text-[#f3f4f6] placeholder:text-slate-400 dark:placeholder:text-zinc-500 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#FF3366]/40"
            />
            <button
              type="submit"
              disabled={!input.trim() || isSending}
              aria-label="Send message"
              className="p-2 rounded-xl bg-[#FF3366] text-white hover:bg-[#e62958] disabled:opacity-40 transition-colors cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
