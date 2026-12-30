import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  Menu,
  Pencil,
  Plus,
  RotateCcw,
  Shuffle,
  Square,
  Trash2,
  BookOpen,
  FastForward,
  Flame,
  Lock,
} from 'lucide-react';
import type {
  AppView,
  ChatMessage,
  ChatPreset,
  ChatSession,
  LanguageMode,
  ReplyLength,
  SpeedMode,
  ThemeMode,
} from '../types';
import {
  CHAT_PRESETS,
  LANGUAGE_OPTIONS,
  REPLY_LENGTH_OPTIONS,
  SPEED_OPTIONS,
} from '../data/presets';
import {
  createId,
  deriveTitleFromText,
  exportChatAsMarkdown,
  formatDuration,
  formatRelativeTime,
  getChatSpeakerName,
  getModeDef,
} from '../lib/storage';
import { consumeSseStream } from '../lib/sse';
import { StudioSidebar } from './StudioSidebar';
import { MarkdownProse } from './MarkdownProse';

interface ChatViewProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onNavigate: (view: AppView) => void;
  chats: ChatSession[];
  activeChat: ChatSession;
  onSelectChat: (id: string) => void;
  onUpdateChat: (chatId: string, updater: (prev: ChatSession) => ChatSession) => void;
  onNewChat: () => void;
  onDeleteChat: (id: string) => void;
  onApplyPreset: (preset: ChatPreset) => void;
  onSendToStory: (content: string, titleHint: string) => void;
  onNotify: (msg: string) => void;
  authToken: string;
  onUnauthorized: () => void;
  userEmail: string;
  userRole: 'admin' | 'user';
  onLogout: () => void;
  onOpenAdminUsers?: () => void;
}

export function ChatView({
  theme,
  onToggleTheme,
  onNavigate,
  chats,
  activeChat,
  onSelectChat,
  onUpdateChat,
  onNewChat,
  onDeleteChat,
  onApplyPreset,
  onSendToStory,
  onNotify,
  authToken,
  onUnauthorized,
  userEmail,
  userRole,
  onLogout,
  onOpenAdminUsers,
}: ChatViewProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [composerText, setComposerText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDeleteChatId, setConfirmDeleteChatId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(activeChat.title);
  const [isNearBottom, setIsNearBottom] = useState(true);

  const abortRef = useRef<AbortController | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const activeChatRef = useRef(activeChat);
  activeChatRef.current = activeChat;

  useEffect(() => {
    setTitleDraft(activeChat.title);
    setEditingTitle(false);
    setConfirmClear(false);
    setErrorMsg(null);
    setEditingMsgId(null);
  }, [activeChat.id, activeChat.title]);

  // Cancel active stream on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Auto-resize composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [composerText]);

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  };

  useEffect(() => {
    if (isNearBottom) {
      scrollToBottom(isStreaming ? 'auto' : 'smooth');
    }
  }, [activeChat.messages, isStreaming, isNearBottom]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    setIsNearBottom(distance < 110);
  };

  const activeModeDef = useMemo(() => getModeDef(activeChat.mode), [activeChat.mode]);

  const roleplayActive = useMemo(
    () => activeChat.mode === 'human_unfiltered' || activeChat.mode === 'roleplay_scene',
    [activeChat.mode]
  );

  const speakerName = getChatSpeakerName(activeChat);

  const sortedChats = useMemo(
    () => [...chats].sort((a, b) => b.updatedAt - a.updatedAt),
    [chats]
  );

  const stopStreaming = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
    setStreamingMsgId(null);
  };

  const runStream = async (opts: {
    chatSnapshot: ChatSession;
    historyMessages: ChatMessage[];
    action: 'reply' | 'continue' | 'sharper' | 'twist' | 'regenerate';
    replaceMessageId?: string;
    appendToMessageId?: string;
  }) => {
    if (isStreaming) {
      stopStreaming();
    }

    const { chatSnapshot, historyMessages, action, replaceMessageId, appendToMessageId } = opts;
    const chatId = chatSnapshot.id;
    const targetSpeaker = getChatSpeakerName(chatSnapshot);

    setErrorMsg(null);
    setIsStreaming(true);
    setIsNearBottom(true);

    const controller = new AbortController();
    abortRef.current = controller;

    let assistantMsgId = replaceMessageId || appendToMessageId || '';
    const originalAppendText = appendToMessageId
      ? chatSnapshot.messages.find((m) => m.id === appendToMessageId)?.content ?? ''
      : '';

    if (replaceMessageId) {
      onUpdateChat(chatId, (prev) => ({
        ...prev,
        messages: prev.messages.map((m) =>
          m.id === replaceMessageId
            ? { ...m, content: '', durationMs: undefined, speaker: targetSpeaker }
            : m
        ),
        updatedAt: Date.now(),
      }));
    } else if (!appendToMessageId) {
      const placeholder: ChatMessage = {
        id: createId('msg'),
        role: 'assistant',
        content: '',
        speaker: targetSpeaker,
        createdAt: Date.now(),
      };
      assistantMsgId = placeholder.id;
      onUpdateChat(chatId, (prev) => ({
        ...prev,
        messages: [...prev.messages, placeholder],
        updatedAt: Date.now(),
      }));
    }

    setStreamingMsgId(assistantMsgId);
    let accumulated = '';

    try {
      await consumeSseStream(
        '/api/chat/stream',
        {
          messages: historyMessages.map((m) => ({ role: m.role, content: m.content })),
          mode: chatSnapshot.mode,
          characterSheet: chatSnapshot.characterSheet,
          language: chatSnapshot.language,
          speed: chatSnapshot.speed,
          replyLength: chatSnapshot.replyLength,
          customInstructions: chatSnapshot.customInstructions,
          action: action === 'regenerate' ? 'reply' : action,
        },
        {
          signal: controller.signal,
          authToken,
          onUnauthorized,
          onDelta: (chunk) => {
            accumulated += chunk;
            const nextText = appendToMessageId
              ? `${originalAppendText}${originalAppendText && !originalAppendText.endsWith('\n') ? '\n\n' : ''}${accumulated.trimStart()}`
              : accumulated;

            onUpdateChat(chatId, (prev) => ({
              ...prev,
              messages: prev.messages.map((m) =>
                m.id === assistantMsgId ? { ...m, content: nextText } : m
              ),
              updatedAt: Date.now(),
            }));
          },
          onDone: (durationMs) => {
            onUpdateChat(chatId, (prev) => ({
              ...prev,
              messages: prev.messages.map((m) =>
                m.id === assistantMsgId ? { ...m, durationMs } : m
              ),
              updatedAt: Date.now(),
            }));
          },
        }
      );
    } catch (err) {
      if (controller.signal.aborted) {
        return;
      }
      const msg = err instanceof Error ? err.message : 'Something went wrong while streaming.';
      setErrorMsg(msg);
      // Remove empty assistant placeholder on failure so conversation stays clean
      if (!replaceMessageId && !appendToMessageId && !accumulated.trim()) {
        onUpdateChat(chatId, (prev) => ({
          ...prev,
          messages: prev.messages.filter((m) => m.id !== assistantMsgId),
        }));
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setIsStreaming(false);
        setStreamingMsgId(null);
      }
    }
  };

  const handleSend = () => {
    const text = composerText.trim();
    if (!text || isStreaming) return;

    const userMsg: ChatMessage = {
      id: createId('msg'),
      role: 'user',
      content: text,
      createdAt: Date.now(),
    };

    const nextMessages = [...activeChat.messages, userMsg];
    const shouldRetitle =
      activeChat.messages.length === 0 &&
      (activeChat.title === 'New Chat' || !activeChat.title.trim());
    const nextTitle = shouldRetitle ? deriveTitleFromText(text, 'New Chat') : activeChat.title;

    const updatedSnapshot: ChatSession = {
      ...activeChat,
      title: nextTitle,
      messages: nextMessages,
      updatedAt: Date.now(),
    };

    onUpdateChat(activeChat.id, () => updatedSnapshot);
    setComposerText('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';

    void runStream({
      chatSnapshot: updatedSnapshot,
      historyMessages: nextMessages,
      action: 'reply',
    });
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleEditAndResend = (msgId: string) => {
    const text = editingText.trim();
    if (!text) return;
    const idx = activeChat.messages.findIndex((m) => m.id === msgId);
    if (idx === -1) return;

    const truncated = activeChat.messages.slice(0, idx);
    const updatedUserMsg: ChatMessage = {
      ...activeChat.messages[idx],
      content: text,
      createdAt: Date.now(),
    };
    const nextMessages = [...truncated, updatedUserMsg];
    const updatedSnapshot: ChatSession = {
      ...activeChat,
      messages: nextMessages,
      updatedAt: Date.now(),
    };

    setEditingMsgId(null);
    setEditingText('');
    onUpdateChat(activeChat.id, () => updatedSnapshot);

    void runStream({
      chatSnapshot: updatedSnapshot,
      historyMessages: nextMessages,
      action: 'reply',
    });
  };

  const handleReplyAction = (
    msgId: string,
    action: 'continue' | 'sharper' | 'twist' | 'regenerate'
  ) => {
    if (isStreaming) return;
    const idx = activeChat.messages.findIndex((m) => m.id === msgId);
    if (idx === -1) return;

    if (action === 'continue') {
      const historyUpToMsg = activeChat.messages.slice(0, idx + 1);
      void runStream({
        chatSnapshot: activeChat,
        historyMessages: historyUpToMsg,
        action: 'continue',
        appendToMessageId: msgId,
      });
      return;
    }

    if (action === 'regenerate') {
      const historyBeforeMsg = activeChat.messages.slice(0, idx);
      if (historyBeforeMsg.length === 0) return;
      void runStream({
        chatSnapshot: activeChat,
        historyMessages: historyBeforeMsg,
        action: 'regenerate',
        replaceMessageId: msgId,
      });
      return;
    }

    // Sharper / Twist rewrites the target reply based on the turn context including that reply
    const historyIncludingMsg = activeChat.messages.slice(0, idx + 1);
    void runStream({
      chatSnapshot: activeChat,
      historyMessages: historyIncludingMsg,
      action,
      replaceMessageId: msgId,
    });
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600);
    } catch {
      onNotify('Could not access clipboard.');
    }
  };

  const handleClearChat = () => {
    stopStreaming();
    onUpdateChat(activeChat.id, (prev) => ({
      ...prev,
      messages: [],
      updatedAt: Date.now(),
    }));
    setConfirmClear(false);
    setErrorMsg(null);
    onNotify('Chat cleared.');
  };

  const commitTitle = () => {
    const cleaned = titleDraft.trim() || 'New Chat';
    onUpdateChat(activeChat.id, (prev) => ({
      ...prev,
      title: cleaned,
      updatedAt: Date.now(),
    }));
    setEditingTitle(false);
  };

  const sidebarContent = (
    <>
      {/* New Chat + Recent Threads */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-[#5C5950] dark:text-[#9A968A]">
            Recent chats
          </h2>
          <button
            type="button"
            onClick={() => {
              onNewChat();
              setSidebarOpen(false);
            }}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#4F6413] dark:text-[#B8CF5E] hover:underline underline-offset-2 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>New</span>
          </button>
        </div>

        <div className="space-y-1 max-h-40 overflow-y-auto overscroll-contain pr-0.5">
          {sortedChats.map((c) => {
            const isCurrent = c.id === activeChat.id;
            const confirming = confirmDeleteChatId === c.id;
            return (
              <div
                key={c.id}
                className={`group flex items-center gap-1 rounded-md px-2 py-1.5 text-xs transition-colors ${
                  isCurrent
                    ? 'bg-[#E4E0D5] dark:bg-[#23231E] text-[#191815] dark:text-[#EFECE4] font-medium'
                    : 'text-[#5C5950] dark:text-[#9A968A] hover:bg-[#E4E0D5]/60 dark:hover:bg-[#1E1E1A]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectChat(c.id);
                    setSidebarOpen(false);
                  }}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <span className="block truncate">{c.title || 'New Chat'}</span>
                  <span className="block text-[10px] font-mono text-[#7D796F] truncate">
                    {getModeDef(c.mode).shortLabel}
                  </span>
                </button>
                {confirming ? (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteChat(c.id);
                        setConfirmDeleteChatId(null);
                      }}
                      className="text-[11px] font-semibold text-[#8F2D22] dark:text-[#E57368] cursor-pointer"
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteChatId(null)}
                      className="text-[11px] cursor-pointer"
                    >
                      No
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    aria-label={`Delete ${c.title}`}
                    onClick={() => setConfirmDeleteChatId(c.id)}
                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 hover:text-[#8F2D22] dark:hover:text-[#E57368] transition-opacity cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Locked Single Mode */}
      <section className="space-y-2.5 pt-3 border-t border-[#DCD7CA] dark:border-[#2C2B25]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#191815] dark:text-[#EFECE4]">
            <Lock className="w-3 h-3 text-[#4F6413] dark:text-[#B8CF5E]" />
            <span>Chat Mode</span>
          </h2>
          <span className="text-[11px] font-mono text-[#7D796F]">Locked</span>
        </div>

        <div className="rounded-lg border border-[#4F6413] dark:border-[#B8CF5E] bg-[#4F6413]/10 dark:bg-[#B8CF5E]/12 px-3 py-2.5 space-y-1">
          <p className="text-xs font-semibold text-[#191815] dark:text-[#EFECE4]">
            {activeModeDef.label}
          </p>
          <p className="text-[11px] leading-snug text-[#5C5950] dark:text-[#9A968A]">
            {activeModeDef.description}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            onNewChat();
            setSidebarOpen(false);
          }}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5]/80 dark:bg-[#11110F]/60 px-2.5 py-1.5 text-xs font-medium text-[#5C5950] dark:text-[#9A968A] hover:text-[#191815] dark:hover:text-[#EFECE4] hover:border-[#4F6413] dark:hover:border-[#B8CF5E] transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New chat with another mode</span>
        </button>
      </section>

      {/* Human Unfiltered Character Sheet */}
      {roleplayActive ? (
        <section className="space-y-2.5 pt-3 border-t border-[#DCD7CA] dark:border-[#2C2B25]">
          <div className="space-y-0.5">
            <h2 className="text-xs font-semibold text-[#191815] dark:text-[#EFECE4]">
              Character Sheet
            </h2>
            <p className="text-[11px] text-[#5C5950] dark:text-[#9A968A]">
              Tip: wrap side notes in <span className="font-mono">[OOC: ...]</span> anytime.
            </p>
          </div>

          <div className="space-y-2">
            <label className="block space-y-1">
              <span className="text-[11px] text-[#5C5950] dark:text-[#9A968A]">Character name</span>
              <input
                type="text"
                value={activeChat.characterSheet.characterName}
                onChange={(e) =>
                  onUpdateChat(activeChat.id, (prev) => ({
                    ...prev,
                    characterSheet: { ...prev.characterSheet, characterName: e.target.value },
                    updatedAt: Date.now(),
                  }))
                }
                placeholder="e.g. Meera, Vikram..."
                className="w-full rounded-md border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#11110F] px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#4F6413] dark:focus:border-[#B8CF5E]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-[#5C5950] dark:text-[#9A968A]">Your role</span>
              <input
                type="text"
                value={activeChat.characterSheet.userRole}
                onChange={(e) =>
                  onUpdateChat(activeChat.id, (prev) => ({
                    ...prev,
                    characterSheet: { ...prev.characterSheet, userRole: e.target.value },
                    updatedAt: Date.now(),
                  }))
                }
                placeholder="e.g. Her old rival, anonymous caller..."
                className="w-full rounded-md border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#11110F] px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#4F6413] dark:focus:border-[#B8CF5E]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-[#5C5950] dark:text-[#9A968A]">Personality &amp; voice</span>
              <textarea
                rows={2}
                value={activeChat.characterSheet.personality}
                onChange={(e) =>
                  onUpdateChat(activeChat.id, (prev) => ({
                    ...prev,
                    characterSheet: { ...prev.characterSheet, personality: e.target.value },
                    updatedAt: Date.now(),
                  }))
                }
                placeholder="Dry humor, guarded, observant..."
                className="w-full rounded-md border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#11110F] px-2.5 py-1.5 text-xs resize-y focus:outline-none focus:border-[#4F6413] dark:focus:border-[#B8CF5E]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-[#5C5950] dark:text-[#9A968A]">Scenario / setting</span>
              <textarea
                rows={2}
                value={activeChat.characterSheet.scenario}
                onChange={(e) =>
                  onUpdateChat(activeChat.id, (prev) => ({
                    ...prev,
                    characterSheet: { ...prev.characterSheet, scenario: e.target.value },
                    updatedAt: Date.now(),
                  }))
                }
                placeholder="2 AM highway café, rain outside..."
                className="w-full rounded-md border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#11110F] px-2.5 py-1.5 text-xs resize-y focus:outline-none focus:border-[#4F6413] dark:focus:border-[#B8CF5E]"
              />
            </label>

            <button
              type="button"
              onClick={() =>
                onUpdateChat(activeChat.id, (prev) => ({
                  ...prev,
                  characterSheet: {
                    ...prev.characterSheet,
                    includeActions: !prev.characterSheet.includeActions,
                  },
                  updatedAt: Date.now(),
                }))
              }
              className="flex w-full items-center justify-between rounded-md border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#11110F] px-2.5 py-2 text-xs cursor-pointer"
            >
              <span className="font-medium">
                {activeChat.characterSheet.includeActions ? '*Actions* + dialogue' : 'Dialogue only'}
              </span>
              <span
                className={`text-[11px] font-mono ${
                  activeChat.characterSheet.includeActions
                    ? 'text-[#4F6413] dark:text-[#B8CF5E]'
                    : 'text-[#5C5950] dark:text-[#9A968A]'
                }`}
              >
                {activeChat.characterSheet.includeActions ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>
        </section>
      ) : null}

      {/* One-Click Fictional Presets */}
      <section className="space-y-2 pt-3 border-t border-[#DCD7CA] dark:border-[#2C2B25]">
        <h2 className="text-xs font-semibold text-[#191815] dark:text-[#EFECE4]">
          Quick Presets
        </h2>
        <div className="space-y-1.5">
          {CHAT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                onApplyPreset(preset);
                setSidebarOpen(false);
              }}
              className="w-full rounded-lg border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5]/70 dark:bg-[#11110F]/60 px-2.5 py-2 text-left hover:border-[#4F6413] dark:hover:border-[#B8CF5E] transition-colors cursor-pointer"
            >
              <p className="text-xs font-semibold text-[#191815] dark:text-[#EFECE4] truncate">
                {preset.title}
              </p>
              <p className="text-[11px] text-[#5C5950] dark:text-[#9A968A] truncate">
                {preset.subtitle}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* Session Tuning Controls */}
      <section className="space-y-3 pt-3 border-t border-[#DCD7CA] dark:border-[#2C2B25]">
        <div className="space-y-1.5">
          <span className="text-[11px] font-medium text-[#5C5950] dark:text-[#9A968A]">Language</span>
          <div className="grid grid-cols-4 gap-1 p-0.5 rounded-md bg-[#E4E0D5] dark:bg-[#11110F]">
            {LANGUAGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() =>
                  onUpdateChat(activeChat.id, (prev) => ({
                    ...prev,
                    language: opt.value as LanguageMode,
                    updatedAt: Date.now(),
                  }))
                }
                className={`py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeChat.language === opt.value
                    ? 'bg-[#FAF9F5] dark:bg-[#2A2A24] text-[#191815] dark:text-[#EFECE4] shadow-sm'
                    : 'text-[#5C5950] dark:text-[#9A968A]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="text-[11px] font-medium text-[#5C5950] dark:text-[#9A968A]">Speed</span>
          <div className="grid grid-cols-3 gap-1 p-0.5 rounded-md bg-[#E4E0D5] dark:bg-[#11110F]">
            {SPEED_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                title={opt.hint}
                onClick={() =>
                  onUpdateChat(activeChat.id, (prev) => ({
                    ...prev,
                    speed: opt.value as SpeedMode,
                    updatedAt: Date.now(),
                  }))
                }
                className={`py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeChat.speed === opt.value
                    ? 'bg-[#FAF9F5] dark:bg-[#2A2A24] text-[#191815] dark:text-[#EFECE4] shadow-sm'
                    : 'text-[#5C5950] dark:text-[#9A968A]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="text-[11px] font-medium text-[#5C5950] dark:text-[#9A968A]">Reply length</span>
          <div className="grid grid-cols-3 gap-1 p-0.5 rounded-md bg-[#E4E0D5] dark:bg-[#11110F]">
            {REPLY_LENGTH_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() =>
                  onUpdateChat(activeChat.id, (prev) => ({
                    ...prev,
                    replyLength: opt.value as ReplyLength,
                    updatedAt: Date.now(),
                  }))
                }
                className={`py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeChat.replyLength === opt.value
                    ? 'bg-[#FAF9F5] dark:bg-[#2A2A24] text-[#191815] dark:text-[#EFECE4] shadow-sm'
                    : 'text-[#5C5950] dark:text-[#9A968A]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <label className="block space-y-1">
          <span className="text-[11px] font-medium text-[#5C5950] dark:text-[#9A968A]">
            Custom note
          </span>
          <textarea
            rows={2}
            value={activeChat.customInstructions}
            onChange={(e) =>
              onUpdateChat(activeChat.id, (prev) => ({
                ...prev,
                customInstructions: e.target.value,
                updatedAt: Date.now(),
              }))
            }
            placeholder="Extra tone, boundary, or lore cue..."
            className="w-full rounded-md border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#11110F] px-2.5 py-1.5 text-xs resize-y focus:outline-none focus:border-[#4F6413] dark:focus:border-[#B8CF5E]"
          />
        </label>
      </section>
    </>
  );

  return (
    <div className="flex h-dvh overflow-hidden bg-[#F6F4EE] dark:bg-[#11110F] text-[#191815] dark:text-[#EFECE4]">
      <StudioSidebar
        activeView="chat"
        onNavigate={onNavigate}
        theme={theme}
        onToggleTheme={onToggleTheme}
        mobileOpen={sidebarOpen}
        onCloseMobile={() => setSidebarOpen(false)}
        userEmail={userEmail}
        userRole={userRole}
        onLogout={onLogout}
        onOpenAdminUsers={onOpenAdminUsers}
      >
        {sidebarContent}
      </StudioSidebar>

      {/* Main Chat Column */}
      <div className="relative flex flex-1 min-w-0 flex-col h-full overflow-hidden">
        {/* Single-line Top Toolbar */}
        <header className="flex items-center justify-between gap-2 sm:gap-3 min-h-[3.5rem] px-3 sm:px-6 pt-[env(safe-area-inset-top)] border-b border-[#DCD7CA] dark:border-[#2C2B25] bg-[#F6F4EE] dark:bg-[#11110F] shrink-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open studio sidebar"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-md text-[#5C5950] dark:text-[#9A968A] hover:bg-[#EFECE3] dark:hover:bg-[#1D1D18] shrink-0 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>

            {editingTitle ? (
              <input
                autoFocus
                type="text"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={commitTitle}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitTitle();
                  if (e.key === 'Escape') {
                    setTitleDraft(activeChat.title);
                    setEditingTitle(false);
                  }
                }}
                className="font-editorial text-base font-semibold bg-transparent border-b border-[#4F6413] dark:border-[#B8CF5E] focus:outline-none min-w-0 w-full max-w-[260px]"
              />
            ) : (
              <button
                type="button"
                onClick={() => setEditingTitle(true)}
                title="Click to rename chat"
                className="group flex items-center gap-1.5 min-w-0 text-left cursor-pointer"
              >
                <span className="font-editorial text-base sm:text-lg font-semibold truncate">
                  {activeChat.title || 'New Chat'}
                </span>
                <Pencil className="w-3 h-3 text-[#7D796F] opacity-0 group-hover:opacity-100 shrink-0 transition-opacity" />
              </button>
            )}

            <span className="hidden md:inline text-xs font-mono text-[#5C5950] dark:text-[#9A968A] whitespace-nowrap shrink-0 pl-2">
              {speakerName} · {activeModeDef.shortLabel} · {activeChat.language}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onNewChat}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-[#5C5950] dark:text-[#9A968A] hover:text-[#191815] dark:hover:text-[#EFECE4] hover:bg-[#EFECE3] dark:hover:bg-[#1D1D18] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New</span>
            </button>

            <button
              type="button"
              onClick={() => exportChatAsMarkdown(activeChat)}
              disabled={activeChat.messages.length === 0}
              title="Export chat as Markdown"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-[#5C5950] dark:text-[#9A968A] hover:text-[#191815] dark:hover:text-[#EFECE4] hover:bg-[#EFECE3] dark:hover:bg-[#1D1D18] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">.md</span>
            </button>

            {confirmClear ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleClearChat}
                  className="px-2.5 py-1.5 rounded-md text-xs font-semibold bg-[#8F2D22] text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Clear all
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-2 py-1.5 rounded-md text-xs text-[#5C5950] dark:text-[#9A968A] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                disabled={activeChat.messages.length === 0}
                title="Clear conversation"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-[#5C5950] dark:text-[#9A968A] hover:text-[#8F2D22] dark:hover:text-[#E57368] hover:bg-[#EFECE3] dark:hover:bg-[#1D1D18] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Clear</span>
              </button>
            )}
          </div>
        </header>

        {/* Scrollable Message Feed */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 lg:px-10 py-6"
        >
          <div className="mx-auto max-w-[760px] space-y-6">
            {activeChat.messages.length === 0 ? (
              <div className="py-10 sm:py-16 space-y-8">
                <div className="space-y-2.5 max-w-[56ch]">
                  <h1 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[#191815] dark:text-[#EFECE4]">
                    {roleplayActive && activeChat.characterSheet.characterName
                      ? `Scene open with ${activeChat.characterSheet.characterName}`
                      : 'Say it plain.'}
                  </h1>
                  <p className="text-sm leading-relaxed text-[#5C5950] dark:text-[#9A968A]">
                    Mode: {activeModeDef.label} (locked for this chat). Start a new chat anytime to pick a different mode, or jump into a preset below.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {CHAT_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onApplyPreset(preset)}
                      className="rounded-xl border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#161613] p-4 text-left hover:border-[#4F6413] dark:hover:border-[#B8CF5E] transition-colors space-y-1 cursor-pointer"
                    >
                      <p className="font-editorial text-base font-medium text-[#191815] dark:text-[#EFECE4]">
                        {preset.title}
                      </p>
                      <p className="text-xs font-mono text-[#5C5950] dark:text-[#9A968A]">
                        {preset.subtitle}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              activeChat.messages.map((msg) => {
                const isUser = msg.role === 'user';
                const isThisStreaming = isStreaming && streamingMsgId === msg.id;
                const isEditing = editingMsgId === msg.id;
                const duration = formatDuration(msg.durationMs);

                if (isUser) {
                  return (
                    <div key={msg.id} className="group flex flex-col items-end gap-1.5">
                      <div className="flex items-center gap-2 text-[11px] font-mono text-[#5C5950] dark:text-[#9A968A]">
                        <span>You</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatRelativeTime(msg.createdAt)}</span>
                      </div>

                      {isEditing ? (
                        <div className="w-full max-w-[600px] space-y-2 rounded-xl border border-[#4F6413] dark:border-[#B8CF5E] bg-[#FAF9F5] dark:bg-[#181815] p-3">
                          <textarea
                            autoFocus
                            rows={3}
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            className="w-full bg-transparent text-[15px] leading-relaxed focus:outline-none resize-y"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMsgId(null);
                                setEditingText('');
                              }}
                              className="px-3 py-1.5 rounded-md text-xs text-[#5C5950] dark:text-[#9A968A] hover:bg-[#EFECE3] dark:hover:bg-[#23231E] cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditAndResend(msg.id)}
                              className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[#4F6413] text-[#FAF9F5] dark:bg-[#B8CF5E] dark:text-[#11110F] cursor-pointer"
                            >
                              Save &amp; Resend
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#E8E4D8] dark:bg-[#22221C] px-4 py-3 text-[15px] leading-[1.65] text-[#191815] dark:text-[#EFECE4] whitespace-pre-wrap break-words">
                            {msg.content}
                          </div>
                          <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMsgId(msg.id);
                                setEditingText(msg.content);
                              }}
                              disabled={isStreaming}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-[#5C5950] dark:text-[#9A968A] hover:text-[#191815] dark:hover:text-[#EFECE4] hover:bg-[#EFECE3] dark:hover:bg-[#1D1D18] disabled:opacity-40 cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopy(msg.id, msg.content)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-[#5C5950] dark:text-[#9A968A] hover:text-[#191815] dark:hover:text-[#EFECE4] hover:bg-[#EFECE3] dark:hover:bg-[#1D1D18] cursor-pointer"
                            >
                              {copiedId === msg.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                              <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                }

                // Assistant message
                return (
                  <div key={msg.id} className="group space-y-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-editorial font-semibold text-[#191815] dark:text-[#EFECE4]">
                        {msg.speaker || speakerName}
                      </span>
                      {duration ? (
                        <>
                          <span className="text-[#9A968A]" aria-hidden="true">·</span>
                          <span className="font-mono text-[11px] tabular-nums text-[#5C5950] dark:text-[#9A968A]">
                            {duration}
                          </span>
                        </>
                      ) : null}
                    </div>

                    <div className="text-[#191815] dark:text-[#EFECE4]">
                      {msg.content ? (
                        <MarkdownProse text={msg.content} variant="chat" />
                      ) : isThisStreaming ? (
                        <div className="inline-flex items-center gap-1.5 py-2 text-[#4F6413] dark:text-[#B8CF5E]" aria-label="Pear is writing">
                          <span className="pear-typing-dot" />
                          <span className="pear-typing-dot" />
                          <span className="pear-typing-dot" />
                        </div>
                      ) : null}
                    </div>

                    {msg.content && !isThisStreaming ? (
                      <div className="flex flex-wrap items-center gap-1 pt-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => handleCopy(msg.id, msg.content)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[#5C5950] dark:text-[#9A968A] hover:text-[#191815] dark:hover:text-[#EFECE4] hover:bg-[#EFECE3] dark:hover:bg-[#1D1D18] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          {copiedId === msg.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReplyAction(msg.id, 'continue')}
                          disabled={isStreaming}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[#5C5950] dark:text-[#9A968A] hover:text-[#191815] dark:hover:text-[#EFECE4] hover:bg-[#EFECE3] dark:hover:bg-[#1D1D18] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                        >
                          <FastForward className="w-3 h-3" />
                          <span>Continue</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReplyAction(msg.id, 'sharper')}
                          disabled={isStreaming}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[#5C5950] dark:text-[#9A968A] hover:text-[#191815] dark:hover:text-[#EFECE4] hover:bg-[#EFECE3] dark:hover:bg-[#1D1D18] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                        >
                          <Flame className="w-3 h-3" />
                          <span>Sharper</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReplyAction(msg.id, 'twist')}
                          disabled={isStreaming}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[#5C5950] dark:text-[#9A968A] hover:text-[#191815] dark:hover:text-[#EFECE4] hover:bg-[#EFECE3] dark:hover:bg-[#1D1D18] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                        >
                          <Shuffle className="w-3 h-3" />
                          <span>Twist</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReplyAction(msg.id, 'regenerate')}
                          disabled={isStreaming}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[#5C5950] dark:text-[#9A968A] hover:text-[#191815] dark:hover:text-[#EFECE4] hover:bg-[#EFECE3] dark:hover:bg-[#1D1D18] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Regenerate</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSendToStory(msg.content, activeChat.title)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[#4F6413] dark:text-[#B8CF5E] hover:bg-[#4F6413]/10 dark:hover:bg-[#B8CF5E]/12 font-medium whitespace-nowrap cursor-pointer"
                        >
                          <BookOpen className="w-3 h-3" />
                          <span>To Story</span>
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}

            {errorMsg ? (
              <div className="rounded-lg border border-[#8F2D22]/40 dark:border-[#E57368]/40 bg-[#8F2D22]/10 dark:bg-[#E57368]/10 px-4 py-3 text-xs text-[#6B1F17] dark:text-[#F4B4AE] flex items-center justify-between gap-3">
                <span>{errorMsg}</span>
                <button
                  type="button"
                  onClick={() => setErrorMsg(null)}
                  className="underline whitespace-nowrap cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {/* Floating Latest scroll button */}
        {!isNearBottom && activeChat.messages.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              setIsNearBottom(true);
              scrollToBottom('smooth');
            }}
            className="absolute right-5 bottom-24 z-20 inline-flex items-center gap-1.5 rounded-full border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#1C1C18] px-3.5 py-1.5 text-xs font-medium text-[#191815] dark:text-[#EFECE4] shadow-md hover:border-[#4F6413] dark:hover:border-[#B8CF5E] transition-colors whitespace-nowrap cursor-pointer"
          >
            <ArrowDown className="w-3.5 h-3.5" />
            <span>Latest</span>
          </button>
        ) : null}

        {/* Pinned Bottom Composer */}
        <footer className="shrink-0 border-t border-[#DCD7CA] dark:border-[#2C2B25] bg-[#F6F4EE] dark:bg-[#11110F] px-3 sm:px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto max-w-[760px]">
            <div className="flex items-end gap-2 rounded-xl border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#181815] px-3 py-2 focus-within:border-[#4F6413] dark:focus-within:border-[#B8CF5E] transition-colors">
              <textarea
                ref={textareaRef}
                rows={1}
                value={composerText}
                onChange={(e) => setComposerText(e.target.value)}
                onKeyDown={handleComposerKeyDown}
                placeholder={
                  roleplayActive && activeChat.characterSheet.characterName
                    ? `Reply to ${activeChat.characterSheet.characterName}... (or use [OOC: ...])`
                    : 'Talk straight, pitch a scene, or push an idea...'
                }
                className="flex-1 min-w-0 max-h-[168px] resize-none bg-transparent py-1.5 text-base sm:text-[15px] leading-relaxed text-[#191815] dark:text-[#EFECE4] placeholder:text-[#7D796F] focus:outline-none"
              />

              {isStreaming ? (
                <button
                  type="button"
                  onClick={stopStreaming}
                  aria-label="Stop generating"
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-[#8F2D22] text-white text-xs font-semibold hover:bg-[#7A251C] shrink-0 whitespace-nowrap cursor-pointer"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSend}
                  disabled={!composerText.trim()}
                  aria-label="Send message"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#4F6413] text-[#FAF9F5] dark:bg-[#B8CF5E] dark:text-[#11110F] hover:bg-[#41530F] dark:hover:bg-[#A6BD4F] disabled:opacity-35 transition-colors shrink-0 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#7D796F] px-1">
              <span className="truncate">
                {activeModeDef.shortLabel} (locked) · Enter to send, Shift+Enter newline
              </span>
              <span className="font-mono shrink-0 hidden sm:inline">
                {activeChat.messages.length}/60 turns in memory
              </span>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
