import type { ChatSession, PearModeId, StoryDraft, ThemeMode } from '../types';
import { ALL_PEAR_MODE_IDS, DEFAULT_CHARACTER_SHEET, PEAR_MODES } from '../data/presets';

export const STORAGE_KEYS = {
  stories: 'pear_stories_v1',
  chats: 'pear_chats_v1',
  theme: 'pear_theme_v1',
} as const;

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function loadTheme(): ThemeMode {
  try {
    const val = localStorage.getItem(STORAGE_KEYS.theme);
    return val === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function saveTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(STORAGE_KEYS.theme, theme);
  } catch {
    // Ignore storage quota or private mode failures
  }
}

function userStorageKey(base: string, email?: string | null): string {
  if (!email) return base;
  return `${base}:${email.trim().toLowerCase()}`;
}

export function loadStories(email?: string | null): StoryDraft[] {
  try {
    const raw = localStorage.getItem(userStorageKey(STORAGE_KEYS.stories, email));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStories(stories: StoryDraft[], email?: string | null): void {
  try {
    localStorage.setItem(userStorageKey(STORAGE_KEYS.stories, email), JSON.stringify(stories));
  } catch {
    // Ignore storage failures
  }
}

const VALID_MODE_SET = new Set<string>(ALL_PEAR_MODE_IDS);

export function getModeDef(modeId: PearModeId) {
  return PEAR_MODES.find((m) => m.id === modeId) || PEAR_MODES[2];
}

export function loadChats(email?: string | null): ChatSession[] {
  try {
    const raw = localStorage.getItem(userStorageKey(STORAGE_KEYS.chats, email));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => {
      const legacyFirst = Array.isArray(item?.activeModes) ? item.activeModes[0] : undefined;
      const resolvedMode: PearModeId =
        typeof item?.mode === 'string' && VALID_MODE_SET.has(item.mode)
          ? (item.mode as PearModeId)
          : typeof legacyFirst === 'string' && VALID_MODE_SET.has(legacyFirst)
            ? (legacyFirst as PearModeId)
            : 'unfiltered_friend';
      return {
        ...item,
        mode: resolvedMode,
      } as ChatSession;
    });
  } catch {
    return [];
  }
}

export function saveChats(chats: ChatSession[], email?: string | null): void {
  try {
    localStorage.setItem(userStorageKey(STORAGE_KEYS.chats, email), JSON.stringify(chats));
  } catch {
    // Ignore storage failures
  }
}

export function createEmptyChat(overrides?: Partial<ChatSession>): ChatSession {
  const now = Date.now();
  return {
    id: createId('chat'),
    title: 'New Chat',
    mode: 'unfiltered_friend',
    characterSheet: { ...DEFAULT_CHARACTER_SHEET },
    language: 'auto',
    speed: 'instant',
    replyLength: 'normal',
    customInstructions: '',
    messages: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

export function createEmptyStory(overrides?: Partial<StoryDraft>): StoryDraft {
  const now = Date.now();
  return {
    id: createId('story'),
    title: 'Untitled Draft',
    genre: 'Open / Freeform',
    tone: 'Raw & Direct',
    pov: 'First Person (I)',
    length: 'short',
    language: 'auto',
    speed: 'instant',
    notes: '',
    prompt: '',
    content: '',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function formatReadTime(wordCount: number): string {
  if (wordCount === 0) return '0 min';
  const mins = Math.max(1, Math.round(wordCount / 220));
  return `${mins} min read`;
}

export function formatDuration(ms?: number): string | null {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return null;
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

export function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function downloadMarkdown(filename: string, content: string): void {
  const safeBase =
    filename
      .toLowerCase()
      .replace(/[^a-z0-9\s-_]+/g, '')
      .trim()
      .replace(/\s+/g, '-') || 'pear-export';
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeBase}.md`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportChatAsMarkdown(chat: ChatSession): void {
  const modeDef = getModeDef(chat.mode);
  const header = [
    `# ${chat.title}`,
    '',
    `- Mode: ${modeDef.label}`,
    `- Language: ${chat.language}`,
    chat.characterSheet.characterName ? `- Character: ${chat.characterSheet.characterName}` : '',
    `- Exported: ${new Date().toISOString().slice(0, 10)}`,
    '',
    '---',
    '',
  ]
    .filter(Boolean)
    .join('\n');

  const body = chat.messages
    .map((m) => {
      const speaker = m.role === 'user' ? 'You' : m.speaker || chat.characterSheet.characterName || 'Pear';
      return `### ${speaker}\n\n${m.content.trim()}`;
    })
    .join('\n\n---\n\n');

  downloadMarkdown(chat.title || 'pear-chat', `${header}${body}\n`);
}

export function exportStoryAsMarkdown(story: StoryDraft): void {
  const header = [
    `# ${story.title || 'Untitled Draft'}`,
    '',
    `${story.genre} · ${story.tone} · ${story.pov} · ${countWords(story.content)} words`,
    '',
    '---',
    '',
  ].join('\n');
  downloadMarkdown(story.title || 'pear-story', `${header}${story.content.trim()}\n`);
}

export function getChatSpeakerName(chat: ChatSession): string {
  const roleplayOn = chat.mode === 'human_unfiltered' || chat.mode === 'roleplay_scene';
  if (roleplayOn && chat.characterSheet.characterName.trim()) {
    return chat.characterSheet.characterName.trim();
  }
  return 'Pear';
}

export function deriveTitleFromText(text: string, fallback: string): string {
  const clean = text.replace(/\*+/g, '').replace(/\s+/g, ' ').trim();
  if (!clean) return fallback;
  const words = clean.split(' ').slice(0, 6).join(' ');
  return words.length < clean.length ? `${words}…` : words;
}
