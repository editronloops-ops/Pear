import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  Copy,
  Check,
  Download,
  Menu,
  MessageSquare,
  Plus,
  Shuffle,
  Square,
  Trash2,
  FastForward,
  Flame,
  Feather,
  PenLine,
} from 'lucide-react';
import type {
  AppView,
  LanguageMode,
  SpeedMode,
  StoryAction,
  StoryDraft,
  StoryLength,
  StoryStarter,
  ThemeMode,
} from '../types';
import {
  LANGUAGE_OPTIONS,
  SPEED_OPTIONS,
  STORY_GENRES,
  STORY_LENGTHS,
  STORY_POVS,
  STORY_STARTERS,
  STORY_TONES,
} from '../data/presets';
import {
  countWords,
  deriveTitleFromText,
  exportStoryAsMarkdown,
  formatDuration,
  formatReadTime,
} from '../lib/storage';
import { consumeSseStream } from '../lib/sse';
import { StudioSidebar } from './StudioSidebar';
import { MarkdownProse } from './MarkdownProse';

interface StoryViewProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onNavigate: (view: AppView) => void;
  stories: StoryDraft[];
  activeStory: StoryDraft;
  onSelectStory: (id: string) => void;
  onUpdateStory: (storyId: string, updater: (prev: StoryDraft) => StoryDraft) => void;
  onNewStory: () => void;
  onDeleteStory: (id: string) => void;
  onApplyStarter: (starter: StoryStarter) => void;
  onOpenPlotChat: (story: StoryDraft) => void;
  onNotify: (msg: string) => void;
  authToken: string;
  onUnauthorized: () => void;
  userEmail: string;
  userRole: 'admin' | 'user';
  onLogout: () => void;
  onOpenAdminUsers?: () => void;
}

export function StoryView({
  theme,
  onToggleTheme,
  onNavigate,
  stories,
  activeStory,
  onSelectStory,
  onUpdateStory,
  onNewStory,
  onDeleteStory,
  onApplyStarter,
  onOpenPlotChat,
  onNotify,
  authToken,
  onUnauthorized,
  userEmail,
  userRole,
  onLogout,
  onOpenAdminUsers,
}: StoryViewProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [activeAction, setActiveAction] = useState<StoryAction | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isNearBottom, setIsNearBottom] = useState(true);

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setErrorMsg(null);
    setEditMode(false);
  }, [activeStory.id]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const wordCount = useMemo(() => countWords(activeStory.content), [activeStory.content]);
  const readTime = formatReadTime(wordCount);
  const durationLabel = formatDuration(activeStory.lastDurationMs);
  const sortedStories = useMemo(
    () => [...stories].sort((a, b) => b.updatedAt - a.updatedAt),
    [stories]
  );

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  };

  useEffect(() => {
    if (isStreaming && isNearBottom) {
      scrollToBottom('auto');
    }
  }, [activeStory.content, isStreaming, isNearBottom]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    setIsNearBottom(distance < 110);
  };

  const stopStreaming = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
    setActiveAction(null);
  };

  const runStoryAction = async (action: StoryAction) => {
    if (isStreaming) stopStreaming();

    const promptText = activeStory.prompt.trim();
    const existingText = activeStory.content.trim();

    if (action === 'generate' && !promptText && !existingText) {
      setErrorMsg('Enter a premise or pick a starter prompt on the left first.');
      return;
    }

    if (action !== 'generate' && !existingText) {
      setErrorMsg('Generate or paste a draft before continuing, twisting, intensifying, or polishing.');
      return;
    }

    const storyId = activeStory.id;
    const shouldRetitle =
      action === 'generate' &&
      (activeStory.title === 'Untitled Draft' || !activeStory.title.trim()) &&
      Boolean(promptText);
    const nextTitle = shouldRetitle
      ? deriveTitleFromText(promptText, 'Untitled Draft')
      : activeStory.title;

    setEditMode(false);
    setErrorMsg(null);
    setIsStreaming(true);
    setActiveAction(action);
    setIsNearBottom(true);

    const isAppend = action === 'continue' || action === 'twist';
    const baseText = isAppend ? existingText : '';

    if (shouldRetitle) {
      onUpdateStory(storyId, (prev) => ({ ...prev, title: nextTitle, updatedAt: Date.now() }));
    }
    if (!isAppend) {
      onUpdateStory(storyId, (prev) => ({
        ...prev,
        content: '',
        lastDurationMs: undefined,
        updatedAt: Date.now(),
      }));
    }

    const controller = new AbortController();
    abortRef.current = controller;
    let accumulated = '';

    try {
      await consumeSseStream(
        '/api/story/stream',
        {
          action,
          prompt: promptText,
          existingText,
          genre: activeStory.genre,
          tone: activeStory.tone,
          pov: activeStory.pov,
          length: activeStory.length,
          language: activeStory.language,
          speed: activeStory.speed,
          notes: activeStory.notes,
        },
        {
          signal: controller.signal,
          authToken,
          onUnauthorized,
          onDelta: (chunk) => {
            accumulated += chunk;
            const nextContent = isAppend
              ? `${baseText}${baseText ? '\n\n' : ''}${accumulated.trimStart()}`
              : accumulated;
            onUpdateStory(storyId, (prev) => ({
              ...prev,
              content: nextContent,
              updatedAt: Date.now(),
            }));
          },
          onDone: (durationMs) => {
            onUpdateStory(storyId, (prev) => ({
              ...prev,
              lastDurationMs: durationMs,
              updatedAt: Date.now(),
            }));
          },
        }
      );
    } catch (err) {
      if (controller.signal.aborted) return;
      const msg = err instanceof Error ? err.message : 'Unable to stream story right now.';
      setErrorMsg(msg);
      if (!isAppend && !accumulated.trim() && existingText) {
        // Restore prior text if rewrite failed before producing tokens
        onUpdateStory(storyId, (prev) => ({
          ...prev,
          content: existingText,
        }));
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setIsStreaming(false);
        setActiveAction(null);
      }
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeStory.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      onNotify('Could not access clipboard.');
    }
  };

  const sidebarContent = (
    <>
      {/* Recent Drafts */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-[#5C5950] dark:text-[#9A968A]">
            Drafts
          </h2>
          <button
            type="button"
            onClick={() => {
              onNewStory();
              setSidebarOpen(false);
            }}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#4F6413] dark:text-[#B8CF5E] hover:underline whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>New</span>
          </button>
        </div>
        <div className="space-y-1 max-h-36 overflow-y-auto overscroll-contain pr-0.5">
          {sortedStories.map((s) => {
            const isCurrent = s.id === activeStory.id;
            const confirming = confirmDeleteId === s.id;
            return (
              <div
                key={s.id}
                className={`group flex items-center gap-1 rounded-md px-2 py-1.5 text-xs ${
                  isCurrent
                    ? 'bg-[#E4E0D5] dark:bg-[#23231E] text-[#191815] dark:text-[#EFECE4] font-medium'
                    : 'text-[#5C5950] dark:text-[#9A968A] hover:bg-[#E4E0D5]/60 dark:hover:bg-[#1E1E1A]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectStory(s.id);
                    setSidebarOpen(false);
                  }}
                  className="flex-1 min-w-0 text-left truncate cursor-pointer"
                >
                  {s.title || 'Untitled Draft'}
                </button>
                {confirming ? (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteStory(s.id);
                        setConfirmDeleteId(null);
                      }}
                      className="text-[11px] font-semibold text-[#8F2D22] dark:text-[#E57368] cursor-pointer"
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="text-[11px] cursor-pointer"
                    >
                      No
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    aria-label={`Delete ${s.title}`}
                    onClick={() => setConfirmDeleteId(s.id)}
                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 hover:text-[#8F2D22] dark:hover:text-[#E57368] cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Craft Controls */}
      <section className="space-y-3 pt-3 border-t border-[#DCD7CA] dark:border-[#2C2B25]">
        <h2 className="text-xs font-semibold text-[#191815] dark:text-[#EFECE4]">
          Story Setup
        </h2>

        <label className="block space-y-1">
          <span className="text-[11px] text-[#5C5950] dark:text-[#9A968A]">Genre</span>
          <select
            value={activeStory.genre}
            onChange={(e) =>
              onUpdateStory(activeStory.id, (prev) => ({
                ...prev,
                genre: e.target.value,
                updatedAt: Date.now(),
              }))
            }
            className="w-full rounded-md border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#11110F] px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#4F6413] dark:focus:border-[#B8CF5E]"
          >
            {STORY_GENRES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] text-[#5C5950] dark:text-[#9A968A]">Tone</span>
          <select
            value={activeStory.tone}
            onChange={(e) =>
              onUpdateStory(activeStory.id, (prev) => ({
                ...prev,
                tone: e.target.value,
                updatedAt: Date.now(),
              }))
            }
            className="w-full rounded-md border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#11110F] px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#4F6413] dark:focus:border-[#B8CF5E]"
          >
            {STORY_TONES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] text-[#5C5950] dark:text-[#9A968A]">Point of View</span>
          <select
            value={activeStory.pov}
            onChange={(e) =>
              onUpdateStory(activeStory.id, (prev) => ({
                ...prev,
                pov: e.target.value,
                updatedAt: Date.now(),
              }))
            }
            className="w-full rounded-md border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#11110F] px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#4F6413] dark:focus:border-[#B8CF5E]"
          >
            {STORY_POVS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>

        <div className="space-y-1.5">
          <span className="text-[11px] text-[#5C5950] dark:text-[#9A968A]">Target length</span>
          <div className="grid grid-cols-3 gap-1 p-0.5 rounded-md bg-[#E4E0D5] dark:bg-[#11110F]">
            {STORY_LENGTHS.map((len) => (
              <button
                key={len.value}
                type="button"
                title={len.words}
                onClick={() =>
                  onUpdateStory(activeStory.id, (prev) => ({
                    ...prev,
                    length: len.value as StoryLength,
                    updatedAt: Date.now(),
                  }))
                }
                className={`py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeStory.length === len.value
                    ? 'bg-[#FAF9F5] dark:bg-[#2A2A24] text-[#191815] dark:text-[#EFECE4] shadow-sm'
                    : 'text-[#5C5950] dark:text-[#9A968A]'
                }`}
              >
                {len.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] font-mono text-[#7D796F]">
            {STORY_LENGTHS.find((l) => l.value === activeStory.length)?.words}
          </p>
        </div>

        <div className="space-y-1.5">
          <span className="text-[11px] text-[#5C5950] dark:text-[#9A968A]">Language</span>
          <div className="grid grid-cols-4 gap-1 p-0.5 rounded-md bg-[#E4E0D5] dark:bg-[#11110F]">
            {LANGUAGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() =>
                  onUpdateStory(activeStory.id, (prev) => ({
                    ...prev,
                    language: opt.value as LanguageMode,
                    updatedAt: Date.now(),
                  }))
                }
                className={`py-1 rounded text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                  activeStory.language === opt.value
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
          <span className="text-[11px] text-[#5C5950] dark:text-[#9A968A]">Speed</span>
          <div className="grid grid-cols-3 gap-1 p-0.5 rounded-md bg-[#E4E0D5] dark:bg-[#11110F]">
            {SPEED_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                title={opt.hint}
                onClick={() =>
                  onUpdateStory(activeStory.id, (prev) => ({
                    ...prev,
                    speed: opt.value as SpeedMode,
                    updatedAt: Date.now(),
                  }))
                }
                className={`py-1 rounded text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                  activeStory.speed === opt.value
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
          <span className="text-[11px] text-[#5C5950] dark:text-[#9A968A]">
            Character / world notes
          </span>
          <textarea
            rows={3}
            value={activeStory.notes}
            onChange={(e) =>
              onUpdateStory(activeStory.id, (prev) => ({
                ...prev,
                notes: e.target.value,
                updatedAt: Date.now(),
              }))
            }
            placeholder="Names, sensory cues, secrets, rules of the world..."
            className="w-full rounded-md border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#11110F] px-2.5 py-1.5 text-xs resize-y focus:outline-none focus:border-[#4F6413] dark:focus:border-[#B8CF5E]"
          />
        </label>
      </section>

      {/* Starters */}
      <section className="space-y-2 pt-3 border-t border-[#DCD7CA] dark:border-[#2C2B25]">
        <h2 className="text-xs font-semibold text-[#191815] dark:text-[#EFECE4]">
          Starter Prompts
        </h2>
        <div className="space-y-1.5">
          {STORY_STARTERS.map((starter) => (
            <button
              key={starter.id}
              type="button"
              onClick={() => {
                onApplyStarter(starter);
                setSidebarOpen(false);
              }}
              className="w-full rounded-lg border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5]/70 dark:bg-[#11110F]/60 px-2.5 py-2 text-left hover:border-[#4F6413] dark:hover:border-[#B8CF5E] transition-colors cursor-pointer"
            >
              <p className="font-editorial text-xs font-semibold text-[#191815] dark:text-[#EFECE4] truncate">
                {starter.title}
              </p>
              <p className="text-[11px] text-[#5C5950] dark:text-[#9A968A] truncate">
                {starter.genre} · {starter.language === 'hinglish' ? 'Hinglish' : 'English'}
              </p>
            </button>
          ))}
        </div>
      </section>
    </>
  );

  return (
    <div className="flex min-h-dvh lg:h-dvh lg:overflow-hidden bg-[#F6F4EE] dark:bg-[#11110F] text-[#191815] dark:text-[#EFECE4]">
      <StudioSidebar
        activeView="story"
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

      {/* Main Manuscript Column */}
      <div className="relative flex flex-1 min-w-0 flex-col lg:h-full lg:overflow-hidden">
        {/* Top Single-Line Toolbar */}
        <header className="sticky top-0 lg:static z-20 flex items-center justify-between gap-2 sm:gap-3 min-h-[3.5rem] px-3 sm:px-6 pt-[env(safe-area-inset-top)] border-b border-[#DCD7CA] dark:border-[#2C2B25] bg-[#F6F4EE] dark:bg-[#11110F] shrink-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open story controls"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-md text-[#5C5950] dark:text-[#9A968A] hover:bg-[#EFECE3] dark:hover:bg-[#1D1D18] shrink-0 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>

            <input
              type="text"
              value={activeStory.title}
              onChange={(e) =>
                onUpdateStory(activeStory.id, (prev) => ({
                  ...prev,
                  title: e.target.value,
                  updatedAt: Date.now(),
                }))
              }
              placeholder="Untitled Draft"
              className="font-editorial text-base sm:text-lg font-semibold bg-transparent focus:outline-none min-w-0 w-full max-w-[320px] truncate"
            />

            <span className="hidden md:inline text-xs font-mono tabular-nums text-[#5C5950] dark:text-[#9A968A] whitespace-nowrap shrink-0 pl-2">
              {wordCount} words · {readTime}
              {durationLabel ? ` · ${durationLabel}` : ''}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setEditMode((v) => !v)}
              disabled={isStreaming}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-[#5C5950] dark:text-[#9A968A] hover:text-[#191815] dark:hover:text-[#EFECE4] hover:bg-[#EFECE3] dark:hover:bg-[#1D1D18] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <PenLine className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{editMode ? 'Read' : 'Edit'}</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenPlotChat(activeStory)}
              title="Brainstorm this draft in Chat"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-[#4F6413] dark:text-[#B8CF5E] hover:bg-[#4F6413]/10 dark:hover:bg-[#B8CF5E]/12 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Plot Chat</span>
            </button>

            <button
              type="button"
              onClick={handleCopy}
              disabled={!activeStory.content}
              title="Copy draft"
              className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#5C5950] dark:text-[#9A968A] hover:text-[#191815] dark:hover:text-[#EFECE4] hover:bg-[#EFECE3] dark:hover:bg-[#1D1D18] disabled:opacity-40 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => exportStoryAsMarkdown(activeStory)}
              disabled={!activeStory.content}
              title="Export Markdown"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-[#5C5950] dark:text-[#9A968A] hover:text-[#191815] dark:hover:text-[#EFECE4] hover:bg-[#EFECE3] dark:hover:bg-[#1D1D18] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">.md</span>
            </button>

            <button
              type="button"
              onClick={onNewStory}
              title="New blank draft"
              className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#5C5950] dark:text-[#9A968A] hover:text-[#191815] dark:hover:text-[#EFECE4] hover:bg-[#EFECE3] dark:hover:bg-[#1D1D18] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Scrollable Story Canvas */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="flex-1 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain px-5 sm:px-8 lg:px-14 py-8 sm:py-12"
        >
          <div className="mx-auto max-w-[68ch] space-y-6">
            <div className="space-y-1 border-b border-[#DCD7CA] dark:border-[#2C2B25] pb-4">
              <p className="text-xs font-mono text-[#5C5950] dark:text-[#9A968A]">
                {activeStory.genre} · {activeStory.tone} · {activeStory.pov}
              </p>
              <p className="md:hidden text-xs font-mono tabular-nums text-[#7D796F]">
                {wordCount} words · {readTime}
                {durationLabel ? ` · ${durationLabel}` : ''}
              </p>
            </div>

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

            {editMode && !isStreaming ? (
              <textarea
                value={activeStory.content}
                onChange={(e) =>
                  onUpdateStory(activeStory.id, (prev) => ({
                    ...prev,
                    content: e.target.value,
                    updatedAt: Date.now(),
                  }))
                }
                placeholder="Write or paste your story prose here..."
                className="story-prose w-full min-h-[55dvh] resize-y bg-transparent text-[#191815] dark:text-[#EFECE4] placeholder:text-[#7D796F] focus:outline-none"
              />
            ) : activeStory.content ? (
              <MarkdownProse
                text={activeStory.content}
                variant="story"
                className="text-[#191815] dark:text-[#EFECE4]"
              />
            ) : isStreaming ? (
              <div className="inline-flex items-center gap-1.5 py-6 text-[#4F6413] dark:text-[#B8CF5E]" aria-label="Writing prose">
                <span className="pear-typing-dot" />
                <span className="pear-typing-dot" />
                <span className="pear-typing-dot" />
              </div>
            ) : (
              <div className="py-8 space-y-6">
                <p className="font-editorial text-2xl sm:text-3xl text-[#191815] dark:text-[#EFECE4] leading-snug">
                  Blank page. Give Pear a premise, a secret, or a single opening image.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {STORY_STARTERS.slice(0, 4).map((starter) => (
                    <button
                      key={starter.id}
                      type="button"
                      onClick={() => onApplyStarter(starter)}
                      className="rounded-xl border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#161613] p-4 text-left hover:border-[#4F6413] dark:hover:border-[#B8CF5E] transition-colors space-y-1 cursor-pointer"
                    >
                      <p className="font-editorial text-base font-medium text-[#191815] dark:text-[#EFECE4]">
                        {starter.title}
                      </p>
                      <p className="text-xs text-[#5C5950] dark:text-[#9A968A]">
                        {starter.genre} · {starter.language === 'hinglish' ? 'Hinglish' : 'English'}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isStreaming && activeStory.content ? (
              <div className="inline-flex items-center gap-1.5 pt-2 text-[#4F6413] dark:text-[#B8CF5E]">
                <span className="pear-typing-dot" />
                <span className="pear-typing-dot" />
                <span className="pear-typing-dot" />
              </div>
            ) : null}
          </div>
        </div>

        {/* Floating Latest Button when scrolled up during generation */}
        {!isNearBottom && isStreaming ? (
          <button
            type="button"
            onClick={() => {
              setIsNearBottom(true);
              scrollToBottom('smooth');
            }}
            className="fixed lg:absolute right-5 bottom-32 z-20 inline-flex items-center gap-1.5 rounded-full border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#1C1C18] px-3.5 py-1.5 text-xs font-medium shadow-md whitespace-nowrap cursor-pointer"
          >
            <ArrowDown className="w-3.5 h-3.5" />
            <span>Latest</span>
          </button>
        ) : null}

        {/* Pinned Bottom Story Direction & Action Bar */}
        <footer className="sticky bottom-0 lg:static shrink-0 border-t border-[#DCD7CA] dark:border-[#2C2B25] bg-[#F6F4EE] dark:bg-[#11110F] px-3 sm:px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto max-w-[780px] space-y-2">
            <textarea
              rows={2}
              value={activeStory.prompt}
              onChange={(e) =>
                onUpdateStory(activeStory.id, (prev) => ({
                  ...prev,
                  prompt: e.target.value,
                  updatedAt: Date.now(),
                }))
              }
              placeholder="Premise for a new draft, or steering direction for Continue / Twist / Intensify / Polish..."
              className="w-full resize-none rounded-lg border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#181815] px-3 py-2 text-base sm:text-sm leading-relaxed text-[#191815] dark:text-[#EFECE4] placeholder:text-[#7D796F] focus:outline-none focus:border-[#4F6413] dark:focus:border-[#B8CF5E]"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => runStoryAction('generate')}
                  disabled={isStreaming}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold bg-[#4F6413] text-[#FAF9F5] hover:bg-[#41530F] dark:bg-[#B8CF5E] dark:text-[#11110F] dark:hover:bg-[#A6BD4F] disabled:opacity-45 whitespace-nowrap cursor-pointer"
                >
                  <Feather className="w-3.5 h-3.5" />
                  <span>{activeAction === 'generate' && isStreaming ? 'Writing…' : 'Generate'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => runStoryAction('continue')}
                  disabled={isStreaming || !activeStory.content.trim()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-[#DCD7CA] dark:border-[#2C2B25] hover:bg-[#EFECE3] dark:hover:bg-[#1D1D18] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  <span>Continue</span>
                </button>
                <button
                  type="button"
                  onClick={() => runStoryAction('twist')}
                  disabled={isStreaming || !activeStory.content.trim()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-[#DCD7CA] dark:border-[#2C2B25] hover:bg-[#EFECE3] dark:hover:bg-[#1D1D18] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>Twist</span>
                </button>
                <button
                  type="button"
                  onClick={() => runStoryAction('intensify')}
                  disabled={isStreaming || !activeStory.content.trim()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-[#DCD7CA] dark:border-[#2C2B25] hover:bg-[#EFECE3] dark:hover:bg-[#1D1D18] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>Intensify</span>
                </button>
                <button
                  type="button"
                  onClick={() => runStoryAction('polish')}
                  disabled={isStreaming || !activeStory.content.trim()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-[#DCD7CA] dark:border-[#2C2B25] hover:bg-[#EFECE3] dark:hover:bg-[#1D1D18] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                >
                  <PenLine className="w-3.5 h-3.5" />
                  <span>Polish</span>
                </button>
              </div>

              {isStreaming ? (
                <button
                  type="button"
                  onClick={stopStreaming}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#8F2D22] text-white hover:bg-[#7A251C] whitespace-nowrap cursor-pointer"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>Stop</span>
                </button>
              ) : null}
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
