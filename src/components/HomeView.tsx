import { useState } from 'react';
import { ArrowRight, Moon, Sun, BookOpen, MessageSquare, Users } from 'lucide-react';
import type { AppView, ChatPreset, ChatSession, StoryDraft, StoryStarter, ThemeMode } from '../types';
import { CHAT_PRESETS, HERO_BANNER_IMAGE, STORY_STARTERS, WRITER_DESK_IMAGE } from '../data/presets';
import { countWords, formatRelativeTime } from '../lib/storage';
import { PWAInstallButton } from './PWAInstallButton';
import { MobileBottomNav } from './MobileBottomNav';

interface HomeViewProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onNavigate: (view: AppView) => void;
  onLaunchPreset: (preset: ChatPreset) => void;
  onLaunchStarter: (starter: StoryStarter) => void;
  recentStories: StoryDraft[];
  recentChats: ChatSession[];
  onOpenStory: (id: string) => void;
  onOpenChat: (id: string) => void;
  onNewChat: () => void;
  userEmail: string;
  userRole: 'admin' | 'user';
  onLogout: () => void;
  onOpenAdminUsers?: () => void;
}

export function HomeView({
  theme,
  onToggleTheme,
  onNavigate,
  onLaunchPreset,
  onLaunchStarter,
  recentStories,
  recentChats,
  onOpenStory,
  onOpenChat,
  onNewChat,
  userEmail,
  userRole,
  onLogout,
  onOpenAdminUsers,
}: HomeViewProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [deskImgFailed, setDeskImgFailed] = useState(false);

  const hasRecent = recentStories.length > 0 || recentChats.length > 0;

  return (
    <div className="min-h-dvh bg-[#F6F4EE] dark:bg-[#11110F] text-[#191815] dark:text-[#EFECE4]">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-[#DCD7CA] dark:border-[#2C2B25] bg-[#F6F4EE]/95 dark:bg-[#11110F]/95 backdrop-blur-sm pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-4 sm:gap-8 px-4 sm:px-8 h-14 sm:h-16">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-editorial text-2xl font-semibold tracking-tight text-[#191815] dark:text-[#EFECE4] whitespace-nowrap shrink-0"
          >
            Pear
          </a>

          <nav aria-label="Studio navigation" className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5C5950] dark:text-[#9A968A]">
            <button
              type="button"
              onClick={() => onNavigate('story')}
              className="hover:text-[#191815] dark:hover:text-[#EFECE4] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Write Story
            </button>
            <button
              type="button"
              onClick={() => onNavigate('chat')}
              className="hover:text-[#191815] dark:hover:text-[#EFECE4] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Chat
            </button>
            <button
              type="button"
              onClick={() => onNavigate('library')}
              className="hover:text-[#191815] dark:hover:text-[#EFECE4] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Library
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1.5 hover:text-[#191815] dark:hover:text-[#EFECE4] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{theme === 'dark' ? 'Paper' : 'Ink'}</span>
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton variant="subtle" label="Download App" />
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to Paper theme' : 'Switch to Ink theme'}
              className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-md text-[#5C5950] dark:text-[#9A968A] hover:bg-[#EFECE3] dark:hover:bg-[#1D1D18] shrink-0 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onNewChat}
              className="px-3.5 sm:px-4 py-2 rounded-md text-xs font-semibold bg-[#4F6413] text-[#FAF9F5] hover:bg-[#41530F] dark:bg-[#B8CF5E] dark:text-[#11110F] dark:hover:bg-[#A6BD4F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              New Chat
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="mx-auto max-w-[1240px] px-5 sm:px-8 py-10 sm:py-16 space-y-16 sm:space-y-24">
        {/* Split-Screen Editorial Hero */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between gap-8 py-2">
            <div className="space-y-6">
              <p className="text-xs font-mono tracking-wide text-[#5C5950] dark:text-[#9A968A]">
                English · Hinglish · Hindi
              </p>

              <h1
                className="font-editorial text-[clamp(2.4rem,4.4vw,4rem)] leading-[1.06] tracking-[-0.025em] font-semibold text-[#191815] dark:text-[#EFECE4]"
                style={{ textWrap: 'balance' }}
              >
                Unfiltered stories and late-night talk that actually sound human.
              </h1>

              <p className="max-w-[52ch] text-[15px] sm:text-base leading-[1.7] text-[#5C5950] dark:text-[#9A968A]">
                Pear is a fast fiction studio and candid chat room built for sharp dialogue, vivid five-sense prose, and grounded conversations—without filler, clichés, or lecturing.
              </p>
            </div>

            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('story')}
                  className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-md text-sm font-semibold bg-[#4F6413] text-[#FAF9F5] hover:bg-[#41530F] dark:bg-[#B8CF5E] dark:text-[#11110F] dark:hover:bg-[#A6BD4F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Write Story</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('chat')}
                  className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-md text-sm font-medium border border-[#DCD7CA] dark:border-[#2C2B25] text-[#191815] dark:text-[#EFECE4] hover:bg-[#EFECE3] dark:hover:bg-[#1C1C18] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Open Chat</span>
                </button>
                <PWAInstallButton variant="default" label="Download App" />
                <button
                  type="button"
                  onClick={() => onNavigate('library')}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2.5 text-sm font-medium text-[#5C5950] dark:text-[#9A968A] hover:text-[#191815] dark:hover:text-[#EFECE4] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Library</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[280px] sm:min-h-[380px] w-full overflow-hidden rounded-xl border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#181815]">
              {!heroImgFailed ? (
                <img
                  src={HERO_BANNER_IMAGE}
                  alt="Late-night writer studio beside a rain-streaked window illuminated by a brass desk lamp"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col justify-end p-8 bg-gradient-to-br from-[#23261A] via-[#171713] to-[#0E0E0C]">
                  <p className="font-editorial text-2xl text-[#EFECE4]">Late-night writing desk</p>
                  <p className="text-xs font-mono text-[#9A968A] mt-1">Ink &amp; Paper Studio</p>
                </div>
              )}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-4 text-[#F4F2EB]">
                <p className="font-editorial text-lg leading-snug max-w-[30ch]">
                  Draft in silence, debate at 2 AM, or drop into a live scene.
                </p>
                <span className="hidden sm:inline text-xs font-mono text-[#D6D2C7] whitespace-nowrap shrink-0">
                  Local draft storage
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Full-Width Studio Strip */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-6 border-y border-[#DCD7CA] dark:border-[#2C2B25] py-8">
          <div className="space-y-1.5">
            <p className="font-editorial text-lg font-medium text-[#191815] dark:text-[#EFECE4]">Nine dedicated modes</p>
            <p className="text-sm leading-relaxed text-[#5C5950] dark:text-[#9A968A]">
              Pick one mode when starting a chat—Human Unfiltered, Imagine, Brutal Truth, Hinglish Dost, or Plot Room—and stay locked in that voice.
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="font-editorial text-lg font-medium text-[#191815] dark:text-[#EFECE4]">Clean prose output</p>
            <p className="text-sm leading-relaxed text-[#5C5950] dark:text-[#9A968A]">
              No intros or wrap-ups—generate, continue, twist, intensify, or polish directly on the page.
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="font-editorial text-lg font-medium text-[#191815] dark:text-[#EFECE4]">Three natural scripts</p>
            <p className="text-sm leading-relaxed text-[#5C5950] dark:text-[#9A968A]">
              Switch seamlessly between English, Roman-script Hinglish, and Devanagari Hindi mid-draft.
            </p>
          </div>
        </section>

        {/* Story Studio Spotlight + Starters */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          <div className="lg:col-span-5">
            <div className="overflow-hidden rounded-xl border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#181815] aspect-[4/3]">
              {!deskImgFailed ? (
                <img
                  src={WRITER_DESK_IMAGE}
                  alt="Minimalist dark walnut writer desk with cotton manuscript sheets, glass ink bottle, and a green pear"
                  referrerPolicy="no-referrer"
                  onError={() => setDeskImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#23261A] to-[#11110F] p-8">
                  <p className="font-editorial text-xl text-[#EFECE4]">Story Studio</p>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-2">
              <h2 className="font-editorial text-2xl sm:text-3xl font-semibold tracking-tight text-[#191815] dark:text-[#EFECE4]">
                Start a story from a sharp seed
              </h2>
              <p className="text-sm text-[#5C5950] dark:text-[#9A968A]">
                Pick a premise to load directly into the Write Story studio.
              </p>
            </div>

            <div className="divide-y divide-[#DCD7CA] dark:divide-[#2C2B25] border-t border-b border-[#DCD7CA] dark:border-[#2C2B25]">
              {STORY_STARTERS.slice(0, 4).map((starter) => (
                <button
                  key={starter.id}
                  type="button"
                  onClick={() => onLaunchStarter(starter)}
                  className="group flex w-full items-start justify-between gap-4 py-4 text-left hover:bg-[#EFECE3]/60 dark:hover:bg-[#181815] px-2 -mx-2 rounded-md transition-colors cursor-pointer"
                >
                  <div className="space-y-1 min-w-0">
                    <p className="font-editorial text-lg font-medium text-[#191815] dark:text-[#EFECE4] group-hover:text-[#4F6413] dark:group-hover:text-[#B8CF5E] transition-colors">
                      {starter.title}
                    </p>
                    <p className="text-xs text-[#5C5950] dark:text-[#9A968A]">
                      {starter.genre} · {starter.tone} · {starter.language === 'hinglish' ? 'Hinglish' : 'English'}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 mt-1.5 text-[#5C5950] dark:text-[#9A968A] group-hover:text-[#4F6413] dark:group-hover:text-[#B8CF5E] group-hover:translate-x-0.5 transition-all shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Roleplay Presets */}
        <section className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-editorial text-2xl sm:text-3xl font-semibold tracking-tight text-[#191815] dark:text-[#EFECE4]">
                Step straight into a scene
              </h2>
              <p className="text-sm text-[#5C5950] dark:text-[#9A968A]">
                One-click fictional personas ready for Human Unfiltered chat.
              </p>
            </div>
            <button
              type="button"
              onClick={onNewChat}
              className="text-sm font-medium text-[#4F6413] dark:text-[#B8CF5E] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Start a new chat
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {CHAT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onLaunchPreset(preset)}
                className="group flex flex-col justify-between gap-4 rounded-xl border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#161613] p-5 text-left hover:border-[#4F6413] dark:hover:border-[#B8CF5E] transition-colors cursor-pointer"
              >
                <div className="space-y-2">
                  <p className="font-editorial text-xl font-medium text-[#191815] dark:text-[#EFECE4] group-hover:text-[#4F6413] dark:group-hover:text-[#B8CF5E] transition-colors">
                    {preset.title}
                  </p>
                  <p className="text-xs font-mono text-[#5C5950] dark:text-[#9A968A]">
                    {preset.subtitle}
                  </p>
                  <p className="text-sm leading-relaxed text-[#5C5950] dark:text-[#9A968A] line-clamp-2 pt-1">
                    {preset.characterSheet.scenario}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4F6413] dark:text-[#B8CF5E]">
                  Enter scene <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Recent Saved Work (only shown if local items exist) */}
        {hasRecent ? (
          <section className="space-y-5">
            <div className="flex items-end justify-between gap-4">
              <h2 className="font-editorial text-2xl font-semibold tracking-tight text-[#191815] dark:text-[#EFECE4]">
                Pick up where you left off
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('library')}
                className="text-sm font-medium text-[#5C5950] dark:text-[#9A968A] hover:text-[#191815] dark:hover:text-[#EFECE4] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
              >
                View all
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {recentStories.slice(0, 2).map((story) => (
                <button
                  key={story.id}
                  type="button"
                  onClick={() => onOpenStory(story.id)}
                  className="flex flex-col gap-1.5 rounded-xl border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#161613] p-4 text-left hover:border-[#4F6413] dark:hover:border-[#B8CF5E] transition-colors cursor-pointer"
                >
                  <p className="font-editorial text-lg font-medium text-[#191815] dark:text-[#EFECE4] truncate">
                    {story.title || 'Untitled Draft'}
                  </p>
                  <p className="text-xs font-mono text-[#5C5950] dark:text-[#9A968A]">
                    Story · {countWords(story.content)} words · {formatRelativeTime(story.updatedAt)}
                  </p>
                </button>
              ))}
              {recentChats.slice(0, 2).map((chat) => (
                <button
                  key={chat.id}
                  type="button"
                  onClick={() => onOpenChat(chat.id)}
                  className="flex flex-col gap-1.5 rounded-xl border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#161613] p-4 text-left hover:border-[#4F6413] dark:hover:border-[#B8CF5E] transition-colors cursor-pointer"
                >
                  <p className="font-editorial text-lg font-medium text-[#191815] dark:text-[#EFECE4] truncate">
                    {chat.title || 'New Chat'}
                  </p>
                  <p className="text-xs font-mono text-[#5C5950] dark:text-[#9A968A]">
                    Chat · {chat.messages.length} msgs · {formatRelativeTime(chat.updatedAt)}
                  </p>
                </button>
              ))}
            </div>
          </section>
        ) : null}
      </main>

      <footer className="border-t border-[#DCD7CA] dark:border-[#2C2B25] py-8 pb-[max(5.5rem,calc(env(safe-area-inset-bottom)+5rem))] md:pb-8">
        <div className="mx-auto max-w-[1240px] px-4 sm:px-8 flex flex-wrap items-center justify-between gap-4 text-xs text-[#5C5950] dark:text-[#9A968A]">
          <div className="flex items-center gap-3">
            <span className="font-editorial text-sm text-[#191815] dark:text-[#EFECE4]">Pear</span>
            <span>Stories and chats stay saved locally. Export to Markdown anytime.</span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-[11px] text-[#5C5950] dark:text-[#9A968A]">
              {userEmail} · {userRole}
            </span>
            {userRole === 'admin' && onOpenAdminUsers ? (
              <button
                type="button"
                onClick={onOpenAdminUsers}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#4F6413]/40 dark:border-[#B8CF5E]/40 text-xs font-medium text-[#4F6413] dark:text-[#B8CF5E] hover:bg-[#4F6413]/10 dark:hover:bg-[#B8CF5E]/12 whitespace-nowrap cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Admin</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={onLogout}
              className="px-2.5 py-1.5 rounded-md border border-[#DCD7CA] dark:border-[#2C2B25] text-xs font-medium text-[#191815] dark:text-[#EFECE4] hover:bg-[#EFECE3] dark:hover:bg-[#1C1C18] whitespace-nowrap cursor-pointer"
            >
              Sign out
            </button>
          </div>
        </div>
      </footer>

      <MobileBottomNav activeView="home" onNavigate={onNavigate} />
    </div>
  );
}
