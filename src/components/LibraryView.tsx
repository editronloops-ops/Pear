import { useMemo, useState } from 'react';
import {
  Search,
  Download,
  Trash2,
  BookOpen,
  MessageSquare,
  Plus,
  Moon,
  Sun,
  Users,
} from 'lucide-react';
import type { AppView, ChatSession, StoryDraft, ThemeMode } from '../types';
import {
  countWords,
  exportChatAsMarkdown,
  exportStoryAsMarkdown,
  formatRelativeTime,
  getModeDef,
} from '../lib/storage';
import { PWAInstallButton } from './PWAInstallButton';
import { MobileBottomNav } from './MobileBottomNav';

interface LibraryViewProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onNavigate: (view: AppView) => void;
  stories: StoryDraft[];
  chats: ChatSession[];
  onOpenStory: (id: string) => void;
  onOpenChat: (id: string) => void;
  onNewStory: () => void;
  onNewChat: () => void;
  onDeleteStory: (id: string) => void;
  onDeleteChat: (id: string) => void;
  userEmail: string;
  userRole: 'admin' | 'user';
  onLogout: () => void;
  onOpenAdminUsers?: () => void;
}

type FilterMode = 'all' | 'stories' | 'chats';

interface LibraryEntry {
  kind: 'story' | 'chat';
  id: string;
  title: string;
  preview: string;
  meta: string;
  updatedAt: number;
}

export function LibraryView({
  theme,
  onToggleTheme,
  onNavigate,
  stories,
  chats,
  onOpenStory,
  onOpenChat,
  onNewStory,
  onNewChat,
  onDeleteStory,
  onDeleteChat,
  userEmail,
  userRole,
  onLogout,
  onOpenAdminUsers,
}: LibraryViewProps) {
  const [filter, setFilter] = useState<FilterMode>('all');
  const [query, setQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const entries = useMemo<LibraryEntry[]>(() => {
    const q = query.trim().toLowerCase();
    const list: LibraryEntry[] = [];

    if (filter === 'all' || filter === 'stories') {
      for (const s of stories) {
        const words = countWords(s.content);
        const hay = `${s.title} ${s.genre} ${s.tone} ${s.prompt} ${s.content}`.toLowerCase();
        if (q && !hay.includes(q)) continue;
        list.push({
          kind: 'story',
          id: s.id,
          title: s.title || 'Untitled Draft',
          preview: (s.content || s.prompt || 'Empty draft ready to write.').slice(0, 180),
          meta: `Story · ${s.genre} · ${words} words · ${formatRelativeTime(s.updatedAt)}`,
          updatedAt: s.updatedAt,
        });
      }
    }

    if (filter === 'all' || filter === 'chats') {
      for (const c of chats) {
        const lastMsg = c.messages[c.messages.length - 1]?.content || '';
        const hay = `${c.title} ${c.characterSheet.characterName} ${c.messages.map((m) => m.content).join(' ')}`.toLowerCase();
        if (q && !hay.includes(q)) continue;
        list.push({
          kind: 'chat',
          id: c.id,
          title: c.title || 'New Chat',
          preview: (lastMsg || c.characterSheet.scenario || 'No messages yet.').slice(0, 180),
          meta: `Chat · ${getModeDef(c.mode).shortLabel} · ${c.messages.length} msgs${c.characterSheet.characterName ? ` · ${c.characterSheet.characterName}` : ''} · ${formatRelativeTime(c.updatedAt)}`,
          updatedAt: c.updatedAt,
        });
      }
    }

    return list.sort((a, b) => b.updatedAt - a.updatedAt);
  }, [stories, chats, filter, query]);

  const handleExport = (entry: LibraryEntry) => {
    if (entry.kind === 'story') {
      const s = stories.find((x) => x.id === entry.id);
      if (s) exportStoryAsMarkdown(s);
    } else {
      const c = chats.find((x) => x.id === entry.id);
      if (c) exportChatAsMarkdown(c);
    }
  };

  const handleDelete = (entry: LibraryEntry) => {
    if (entry.kind === 'story') onDeleteStory(entry.id);
    else onDeleteChat(entry.id);
    setConfirmDeleteId(null);
  };

  return (
    <div className="min-h-dvh bg-[#F6F4EE] dark:bg-[#11110F] text-[#191815] dark:text-[#EFECE4]">
      <header className="sticky top-0 z-30 border-b border-[#DCD7CA] dark:border-[#2C2B25] bg-[#F6F4EE]/95 dark:bg-[#11110F]/95 backdrop-blur-sm pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 sm:gap-8 px-4 sm:px-8 h-14 sm:h-16">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="font-editorial text-2xl font-semibold tracking-tight text-[#191815] dark:text-[#EFECE4] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Pear
          </button>

          <nav aria-label="Studio navigation" className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5C5950] dark:text-[#9A968A]">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="hover:text-[#191815] dark:hover:text-[#EFECE4] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => onNavigate('story')}
              className="hover:text-[#191815] dark:hover:text-[#EFECE4] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Write Story
            </button>
            <button
              type="button"
              onClick={() => onNavigate('chat')}
              className="hover:text-[#191815] dark:hover:text-[#EFECE4] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Chat
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1.5 hover:text-[#191815] dark:hover:text-[#EFECE4] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{theme === 'dark' ? 'Paper' : 'Ink'}</span>
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="subtle" label="App" />
            <button
              type="button"
              onClick={onNewStory}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-md text-xs font-semibold bg-[#4F6413] text-[#FAF9F5] hover:bg-[#41530F] dark:bg-[#B8CF5E] dark:text-[#11110F] dark:hover:bg-[#A6BD4F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Draft</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-4 sm:px-8 py-8 sm:py-10 pb-[max(5.5rem,calc(env(safe-area-inset-bottom)+5rem))] md:pb-10 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#DCD7CA] dark:border-[#2C2B25] pb-6">
          <div className="space-y-1">
            <h1 className="font-editorial text-3xl font-semibold tracking-tight">Library</h1>
            <p className="text-sm font-mono tabular-nums text-[#5C5950] dark:text-[#9A968A]">
              {stories.length} stories · {chats.length} chats saved locally
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onNewChat}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium border border-[#DCD7CA] dark:border-[#2C2B25] hover:bg-[#EFECE3] dark:hover:bg-[#1C1C18] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>New Chat</span>
            </button>
            {userRole === 'admin' && onOpenAdminUsers ? (
              <button
                type="button"
                onClick={onOpenAdminUsers}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium border border-[#4F6413]/40 dark:border-[#B8CF5E]/40 text-[#4F6413] dark:text-[#B8CF5E] hover:bg-[#4F6413]/10 dark:hover:bg-[#B8CF5E]/12 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Admin</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={onLogout}
              title={`Signed in as ${userEmail} (${userRole})`}
              className="px-3 py-2 rounded-md text-xs font-medium text-[#5C5950] dark:text-[#9A968A] hover:text-[#191815] dark:hover:text-[#EFECE4] hover:bg-[#EFECE3] dark:hover:bg-[#1C1C18] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign out
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="md:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium border border-[#DCD7CA] dark:border-[#2C2B25] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Search + Filter Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#5C5950] dark:text-[#9A968A]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search titles, genres, characters, or prose..."
              className="w-full pl-9 pr-3 py-2.5 rounded-lg text-base sm:text-sm bg-[#FAF9F5] dark:bg-[#181815] border border-[#DCD7CA] dark:border-[#2C2B25] text-[#191815] dark:text-[#EFECE4] placeholder:text-[#7D796F] focus:outline-none focus:border-[#4F6413] dark:focus:border-[#B8CF5E]"
            />
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#EFECE3] dark:bg-[#181815] border border-[#DCD7CA] dark:border-[#2C2B25] shrink-0">
            {(['all', 'stories', 'chats'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === tab
                    ? 'bg-[#FAF9F5] dark:bg-[#2A2A24] text-[#191815] dark:text-[#EFECE4] shadow-sm'
                    : 'text-[#5C5950] dark:text-[#9A968A] hover:text-[#191815] dark:hover:text-[#EFECE4]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {/* Entries List */}
        {entries.length === 0 ? (
          <div className="rounded-xl border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#161613] py-16 px-6 text-center space-y-4">
            <p className="font-editorial text-xl text-[#191815] dark:text-[#EFECE4]">
              {query.trim() ? 'No matching drafts or chats.' : 'Your shelf is empty.'}
            </p>
            <p className="text-sm text-[#5C5950] dark:text-[#9A968A]">
              {query.trim()
                ? 'Try clearing the search query or switching filters.'
                : 'Start writing a story or open a candid chat—everything saves here automatically.'}
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={onNewStory}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold bg-[#4F6413] text-[#FAF9F5] dark:bg-[#B8CF5E] dark:text-[#11110F] whitespace-nowrap cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Write Story</span>
              </button>
              <button
                type="button"
                onClick={onNewChat}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-medium border border-[#DCD7CA] dark:border-[#2C2B25] whitespace-nowrap cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Start Chat</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[#DCD7CA] dark:divide-[#2C2B25] border-y border-[#DCD7CA] dark:border-[#2C2B25]">
            {entries.map((entry) => {
              const confirming = confirmDeleteId === entry.id;
              return (
                <article
                  key={`${entry.kind}-${entry.id}`}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-5"
                >
                  <button
                    type="button"
                    onClick={() =>
                      entry.kind === 'story' ? onOpenStory(entry.id) : onOpenChat(entry.id)
                    }
                    className="flex-1 text-left min-w-0 space-y-1.5 group cursor-pointer"
                  >
                    <h2 className="font-editorial text-xl font-medium text-[#191815] dark:text-[#EFECE4] group-hover:text-[#4F6413] dark:group-hover:text-[#B8CF5E] transition-colors truncate">
                      {entry.title}
                    </h2>
                    <p className="text-xs font-mono text-[#5C5950] dark:text-[#9A968A]">
                      {entry.meta}
                    </p>
                    <p className="text-sm text-[#5C5950] dark:text-[#9A968A] line-clamp-2 max-w-[70ch]">
                      {entry.preview}
                    </p>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleExport(entry)}
                      title="Export Markdown"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-[#5C5950] dark:text-[#9A968A] hover:text-[#191815] dark:hover:text-[#EFECE4] hover:bg-[#EFECE3] dark:hover:bg-[#1E1E1A] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>.md</span>
                    </button>

                    {confirming ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDelete(entry)}
                          className="px-2.5 py-1.5 rounded-md text-xs font-semibold bg-[#8F2D22] text-white hover:bg-[#7A251C] whitespace-nowrap cursor-pointer"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1.5 rounded-md text-xs font-medium text-[#5C5950] dark:text-[#9A968A] hover:bg-[#EFECE3] dark:hover:bg-[#1E1E1A] whitespace-nowrap cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(entry.id)}
                        title="Delete"
                        className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#5C5950] dark:text-[#9A968A] hover:text-[#8F2D22] dark:hover:text-[#E57368] hover:bg-[#EFECE3] dark:hover:bg-[#1E1E1A] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      <MobileBottomNav activeView="library" onNavigate={onNavigate} />
    </div>
  );
}
