export type ThemeMode = 'dark' | 'light';
export type AppView = 'home' | 'story' | 'chat' | 'library';
export type LanguageMode = 'auto' | 'english' | 'hinglish' | 'hindi';
export type SpeedMode = 'instant' | 'balanced' | 'deep';
export type ReplyLength = 'short' | 'normal' | 'deep';

export interface AuthUser {
  email: string;
  name?: string;
  role: 'admin' | 'user';
}

export type PearModeId =
  | 'human_unfiltered'
  | 'vivid_imagine'
  | 'unfiltered_friend'
  | 'brutally_honest'
  | 'hinglish_dost'
  | 'midnight_talk'
  | 'debate_partner'
  | 'story_partner'
  | 'roleplay_scene';

export interface PearModeDef {
  id: PearModeId;
  label: string;
  shortLabel: string;
  description: string;
}

export interface CharacterSheet {
  characterName: string;
  userRole: string;
  personality: string;
  scenario: string;
  includeActions: boolean;
}

export interface ChatPreset {
  id: string;
  title: string;
  subtitle: string;
  language: LanguageMode;
  mode: PearModeId;
  characterSheet: CharacterSheet;
  starterMessage: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  speaker?: string;
  createdAt: number;
  durationMs?: number;
}

export interface ChatSession {
  id: string;
  title: string;
  mode: PearModeId;
  characterSheet: CharacterSheet;
  language: LanguageMode;
  speed: SpeedMode;
  replyLength: ReplyLength;
  customInstructions: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

export type StoryLength = 'flash' | 'short' | 'chapter';
export type StoryAction = 'generate' | 'continue' | 'twist' | 'intensify' | 'polish';

export interface StoryDraft {
  id: string;
  title: string;
  genre: string;
  tone: string;
  pov: string;
  length: StoryLength;
  language: LanguageMode;
  speed: SpeedMode;
  notes: string;
  prompt: string;
  content: string;
  lastDurationMs?: number;
  createdAt: number;
  updatedAt: number;
}

export interface StoryStarter {
  id: string;
  title: string;
  language: LanguageMode;
  genre: string;
  tone: string;
  pov: string;
  prompt: string;
  notes: string;
}
