import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AppView,
  AuthUser,
  ChatPreset,
  ChatSession,
  LanguageMode,
  PearModeId,
  StoryDraft,
  StoryStarter,
  ThemeMode,
} from './types';
import {
  createEmptyChat,
  createEmptyStory,
  createId,
  deriveTitleFromText,
  loadChats,
  loadStories,
  loadTheme,
  saveChats,
  saveStories,
  saveTheme,
} from './lib/storage';
import { HomeView } from './components/HomeView';
import { ChatView } from './components/ChatView';
import { StoryView } from './components/StoryView';
import { LibraryView } from './components/LibraryView';
import { NewChatModal } from './components/NewChatModal';
import { LoginScreen } from './components/LoginScreen';
import { AdminUsersModal } from './components/AdminUsersModal';
import { OfflineIndicator } from './components/OfflineIndicator';

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [view, setView] = useState<AppView>('home');

  const [authChecking, setAuthChecking] = useState(true);
  const [otpConfigured, setOtpConfigured] = useState(false);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [adminUsersOpen, setAdminUsersOpen] = useState(false);

  const [stories, setStories] = useState<StoryDraft[]>([]);
  const [chats, setChats] = useState<ChatSession[]>([]);
  const [activeStoryId, setActiveStoryId] = useState<string | null>(null);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [newChatModalOpen, setNewChatModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const chatsOwnerRef = useRef<string | null>(null);
  const [chatsHydrated, setChatsHydrated] = useState(false);

  // Sync Tailwind v4 dark class, browser color-scheme, and PWA status bar theme-color
  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', isDark ? '#11110F' : '#F6F4EE');
    }
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (!authUser?.email) return;
    saveStories(stories, authUser.email);
  }, [stories, authUser?.email]);

  useEffect(() => {
    if (!authUser?.email) return;
    saveChats(chats, authUser.email);
  }, [chats, authUser?.email]);

  // Hydrate user's chats from server/Supabase on login so chats sync across devices
  useEffect(() => {
    if (!authToken || !authUser?.email) {
      setChatsHydrated(false);
      return;
    }
    const targetEmail = authUser.email;
    let active = true;
    setChatsHydrated(false);

    fetch('/api/chats/mine', {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || chatsOwnerRef.current !== targetEmail) return;
        const remoteChats: ChatSession[] = Array.isArray(data?.chats) ? data.chats : [];
        if (remoteChats.length > 0) {
          setChats((local) => {
            const byId = new Map<string, ChatSession>();
            for (const c of local) byId.set(c.id, c);
            for (const rc of remoteChats) {
              const existing = byId.get(rc.id);
              if (!existing || (rc.updatedAt || 0) >= (existing.updatedAt || 0)) {
                byId.set(rc.id, rc);
              }
            }
            return Array.from(byId.values()).sort((a, b) => b.updatedAt - a.updatedAt);
          });
        }
      })
      .catch(() => {
        // Keep local chats intact if offline or unreachable
      })
      .finally(() => {
        if (active && chatsOwnerRef.current === targetEmail) {
          setChatsHydrated(true);
        }
      });

    return () => {
      active = false;
    };
  }, [authToken, authUser?.email]);

  // Sync the active user's chats to the server/Supabase store after hydration
  useEffect(() => {
    if (!authToken || !authUser?.email || !chatsHydrated) return;
    if (chatsOwnerRef.current !== authUser.email) return;

    const timer = window.setTimeout(() => {
      fetch('/api/chats/sync', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ chats }),
      }).catch(() => {
        // Ignore transient background sync errors; local storage stays intact
      });
    }, 550);

    return () => window.clearTimeout(timer);
  }, [chats, authToken, authUser?.email, chatsHydrated]);

  // Check server auth status on initial boot with retry on transient restarts
  useEffect(() => {
    let active = true;
    const delays = [0, 500, 1200];

    const checkAuthStatus = async () => {
      let lastError: string | null = null;
      for (const delayMs of delays) {
        if (!active) return;
        if (delayMs > 0) {
          await new Promise((r) => window.setTimeout(r, delayMs));
          if (!active) return;
        }
        try {
          const res = await fetch('/api/auth/status', { cache: 'no-store' });
          const contentType = (res.headers.get('content-type') || '').toLowerCase();
          if (!contentType.includes('application/json')) {
            lastError = `Authentication server returned an unexpected response (HTTP ${res.status}). Check your server deployment or Vercel logs.`;
            if (res.status >= 500 && res.status <= 504) continue;
            break;
          }
          const data = await res.json();
          if (!res.ok) {
            lastError =
              typeof data?.message === 'string'
                ? data.message
                : `Authentication server error (HTTP ${res.status}).`;
            if (res.status >= 502 && res.status <= 504) continue;
            break;
          }
          if (!active) return;
          setOtpConfigured(Boolean(data?.otpConfigured));
          setAuthNotice(null);
          setAuthChecking(false);
          return;
        } catch {
          lastError = 'Could not reach authentication server. Please refresh and try again.';
        }
      }
      if (active) {
        setAuthNotice(lastError || 'Could not reach authentication server.');
        setAuthChecking(false);
      }
    };

    void checkAuthStatus();
    return () => {
      active = false;
    };
  }, []);

  const notify = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 2400);
  }, []);

  const handleAuthenticated = useCallback(
    (token: string, user: AuthUser) => {
      const userStories = loadStories(user.email);
      const userChats = loadChats(user.email);
      chatsOwnerRef.current = user.email;
      setStories(userStories);
      setChats(userChats);
      setActiveStoryId(null);
      setActiveChatId(null);
      setAuthToken(token);
      setAuthUser(user);
      setAuthNotice(null);
      notify(`Signed in as ${user.name || user.email}`);
    },
    [notify]
  );

  const handleUnauthorized = useCallback(() => {
    chatsOwnerRef.current = null;
    setChatsHydrated(false);
    setAuthToken(null);
    setAuthUser(null);
    setAdminUsersOpen(false);
    setAuthNotice('Your session expired. Please sign in again.');
  }, []);

  const handleLogout = useCallback(async () => {
    const currentToken = authToken;
    chatsOwnerRef.current = null;
    setChatsHydrated(false);
    setAuthToken(null);
    setAuthUser(null);
    setStories([]);
    setChats([]);
    setActiveStoryId(null);
    setActiveChatId(null);
    setAdminUsersOpen(false);
    setAuthNotice(null);
    setView('home');
    if (currentToken) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${currentToken}` },
        });
      } catch {
        // Ignore network errors during logout
      }
    }
  }, [authToken]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const ensureActiveChat = useCallback((): ChatSession => {
    const found = chats.find((c) => c.id === activeChatId);
    if (found) return found;
    if (chats.length > 0) {
      const latest = [...chats].sort((a, b) => b.updatedAt - a.updatedAt)[0];
      return latest;
    }
    const fresh = createEmptyChat();
    return fresh;
  }, [chats, activeChatId]);

  const ensureActiveStory = useCallback((): StoryDraft => {
    const found = stories.find((s) => s.id === activeStoryId);
    if (found) return found;
    if (stories.length > 0) {
      return [...stories].sort((a, b) => b.updatedAt - a.updatedAt)[0];
    }
    return createEmptyStory();
  }, [stories, activeStoryId]);

  const handleNavigate = (next: AppView) => {
    if (next === 'chat' && chats.length === 0) {
      setNewChatModalOpen(true);
      return;
    } else if (next === 'chat' && !activeChatId && chats.length > 0) {
      setActiveChatId([...chats].sort((a, b) => b.updatedAt - a.updatedAt)[0].id);
    }

    if (next === 'story' && stories.length === 0) {
      const fresh = createEmptyStory();
      setStories([fresh]);
      setActiveStoryId(fresh.id);
    } else if (next === 'story' && !activeStoryId && stories.length > 0) {
      setActiveStoryId([...stories].sort((a, b) => b.updatedAt - a.updatedAt)[0].id);
    }

    setView(next);
  };

  const handleOpenNewChatModal = () => {
    setNewChatModalOpen(true);
  };

  const handleCreateChatWithMode = (opts: {
    mode: PearModeId;
    language: LanguageMode;
    title: string;
  }) => {
    const fresh = createEmptyChat({
      title: opts.title,
      mode: opts.mode,
      language: opts.language,
    });
    setChats((prev) => [fresh, ...prev]);
    setActiveChatId(fresh.id);
    setNewChatModalOpen(false);
    setView('chat');
  };

  const handleNewStory = () => {
    const fresh = createEmptyStory();
    setStories((prev) => [fresh, ...prev]);
    setActiveStoryId(fresh.id);
    setView('story');
  };

  const handleUpdateChat = useCallback(
    (chatId: string, updater: (prev: ChatSession) => ChatSession) => {
      setChats((prev) => {
        const exists = prev.some((c) => c.id === chatId);
        if (!exists) {
          return [updater(createEmptyChat({ id: chatId })), ...prev];
        }
        return prev.map((c) => (c.id === chatId ? updater(c) : c));
      });
    },
    []
  );

  const handleUpdateStory = useCallback(
    (storyId: string, updater: (prev: StoryDraft) => StoryDraft) => {
      setStories((prev) => {
        const exists = prev.some((s) => s.id === storyId);
        if (!exists) {
          return [updater(createEmptyStory({ id: storyId })), ...prev];
        }
        return prev.map((s) => (s.id === storyId ? updater(s) : s));
      });
    },
    []
  );

  const handleDeleteChat = (id: string) => {
    setChats((prev) => {
      const next = prev.filter((c) => c.id !== id);
      if (activeChatId === id) {
        if (next.length > 0) {
          setActiveChatId(next[0].id);
        } else {
          const fresh = createEmptyChat();
          setActiveChatId(fresh.id);
          return [fresh];
        }
      }
      return next;
    });
    notify('Chat deleted.');
  };

  const handleDeleteStory = (id: string) => {
    setStories((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (activeStoryId === id) {
        if (next.length > 0) {
          setActiveStoryId(next[0].id);
        } else {
          const fresh = createEmptyStory();
          setActiveStoryId(fresh.id);
          return [fresh];
        }
      }
      return next;
    });
    notify('Draft deleted.');
  };

  const handleLaunchPreset = (preset: ChatPreset) => {
    const now = Date.now();
    const fresh = createEmptyChat({
      title: preset.title,
      language: preset.language,
      mode: preset.mode,
      characterSheet: { ...preset.characterSheet },
      messages: [
        {
          id: createId('msg'),
          role: 'assistant',
          speaker: preset.characterSheet.characterName,
          content: preset.starterMessage,
          createdAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    });
    setChats((prev) => [fresh, ...prev]);
    setActiveChatId(fresh.id);
    setView('chat');
  };

  const handleApplyPresetInChat = (preset: ChatPreset) => {
    handleLaunchPreset(preset);
    notify(`Started scene: ${preset.title}`);
  };

  const handleLaunchStarter = (starter: StoryStarter) => {
    const fresh = createEmptyStory({
      title: starter.title,
      genre: starter.genre,
      tone: starter.tone,
      pov: starter.pov,
      language: starter.language,
      prompt: starter.prompt,
      notes: starter.notes,
      content: '',
    });
    setStories((prev) => [fresh, ...prev]);
    setActiveStoryId(fresh.id);
    setView('story');
  };

  const handleApplyStarterInStory = (starter: StoryStarter) => {
    const target = ensureActiveStory();
    if (target.content.trim()) {
      handleLaunchStarter(starter);
      notify(`Loaded starter: ${starter.title}`);
      return;
    }
    handleUpdateStory(target.id, (prev) => ({
      ...prev,
      title: starter.title,
      genre: starter.genre,
      tone: starter.tone,
      pov: starter.pov,
      language: starter.language,
      prompt: starter.prompt,
      notes: starter.notes,
      updatedAt: Date.now(),
    }));
    setActiveStoryId(target.id);
    notify(`Loaded starter: ${starter.title}`);
  };

  const handleSendToStory = (content: string, titleHint: string) => {
    const fresh = createEmptyStory({
      title: deriveTitleFromText(titleHint || content, 'From Chat Draft'),
      content: content.trim(),
      prompt: '',
      notes: `Started from chat reply in "${titleHint || 'Chat'}".`,
    });
    setStories((prev) => [fresh, ...prev]);
    setActiveStoryId(fresh.id);
    setView('story');
    notify('Opened reply in Write Story studio.');
  };

  const handleOpenPlotChat = (story: StoryDraft) => {
    const excerpt = story.content.trim().slice(0, 1200);
    const context = [
      `We are plotting the story "${story.title || 'Untitled Draft'}".`,
      `Genre: ${story.genre} · Tone: ${story.tone} · POV: ${story.pov}`,
      story.notes ? `Notes: ${story.notes}` : '',
      story.prompt ? `Premise: ${story.prompt}` : '',
      excerpt ? `Current draft excerpt:\n${excerpt}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const fresh = createEmptyChat({
      title: `Plot Room: ${story.title || 'Untitled'}`,
      mode: 'story_partner',
      language: story.language,
      customInstructions: context,
      messages: [
        {
          id: createId('msg'),
          role: 'user',
          content: `Let's brainstorm my draft "${story.title || 'Untitled Draft'}". Give me sharper tension, a morally grey twist, or what's currently weak about the premise.`,
          createdAt: Date.now(),
        },
      ],
    });
    setChats((prev) => [fresh, ...prev]);
    setActiveChatId(fresh.id);
    setView('chat');
    notify('Opened draft in Plot Room chat.');
  };

  const activeChat = ensureActiveChat();
  const activeStory = ensureActiveStory();

  if (authChecking) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#F6F4EE] dark:bg-[#11110F] text-[#191815] dark:text-[#EFECE4]">
        <div className="flex flex-col items-center gap-3">
          <span className="font-editorial text-2xl font-semibold tracking-tight">Pear</span>
          <div className="inline-flex items-center gap-1.5 text-[#4F6413] dark:text-[#B8CF5E]">
            <span className="pear-typing-dot" />
            <span className="pear-typing-dot" />
            <span className="pear-typing-dot" />
          </div>
        </div>
      </div>
    );
  }

  if (!authToken || !authUser) {
    return (
      <LoginScreen
        theme={theme}
        onToggleTheme={toggleTheme}
        otpConfigured={otpConfigured}
        initialError={authNotice}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <>
      {view === 'home' ? (
        <HomeView
          theme={theme}
          onToggleTheme={toggleTheme}
          onNavigate={handleNavigate}
          onLaunchPreset={handleLaunchPreset}
          onLaunchStarter={handleLaunchStarter}
          recentStories={[...stories].sort((a, b) => b.updatedAt - a.updatedAt)}
          recentChats={[...chats].sort((a, b) => b.updatedAt - a.updatedAt)}
          onOpenStory={(id) => {
            setActiveStoryId(id);
            setView('story');
          }}
          onOpenChat={(id) => {
            setActiveChatId(id);
            setView('chat');
          }}
          onNewChat={handleOpenNewChatModal}
          userEmail={authUser.name || authUser.email}
          userRole={authUser.role}
          onLogout={handleLogout}
          onOpenAdminUsers={() => setAdminUsersOpen(true)}
        />
      ) : null}

      {view === 'chat' ? (
        <ChatView
          theme={theme}
          onToggleTheme={toggleTheme}
          onNavigate={handleNavigate}
          chats={chats.length > 0 ? chats : [activeChat]}
          activeChat={activeChat}
          onSelectChat={(id) => setActiveChatId(id)}
          onUpdateChat={handleUpdateChat}
          onNewChat={handleOpenNewChatModal}
          onDeleteChat={handleDeleteChat}
          onApplyPreset={handleApplyPresetInChat}
          onSendToStory={handleSendToStory}
          onNotify={notify}
          authToken={authToken}
          onUnauthorized={handleUnauthorized}
          userEmail={authUser.name || authUser.email}
          userRole={authUser.role}
          onLogout={handleLogout}
          onOpenAdminUsers={() => setAdminUsersOpen(true)}
        />
      ) : null}

      {view === 'story' ? (
        <StoryView
          theme={theme}
          onToggleTheme={toggleTheme}
          onNavigate={handleNavigate}
          stories={stories.length > 0 ? stories : [activeStory]}
          activeStory={activeStory}
          onSelectStory={(id) => setActiveStoryId(id)}
          onUpdateStory={handleUpdateStory}
          onNewStory={handleNewStory}
          onDeleteStory={handleDeleteStory}
          onApplyStarter={handleApplyStarterInStory}
          onOpenPlotChat={handleOpenPlotChat}
          onNotify={notify}
          authToken={authToken}
          onUnauthorized={handleUnauthorized}
          userEmail={authUser.name || authUser.email}
          userRole={authUser.role}
          onLogout={handleLogout}
          onOpenAdminUsers={() => setAdminUsersOpen(true)}
        />
      ) : null}

      {view === 'library' ? (
        <LibraryView
          theme={theme}
          onToggleTheme={toggleTheme}
          onNavigate={handleNavigate}
          stories={stories}
          chats={chats}
          onOpenStory={(id) => {
            setActiveStoryId(id);
            setView('story');
          }}
          onOpenChat={(id) => {
            setActiveChatId(id);
            setView('chat');
          }}
          onNewStory={handleNewStory}
          onNewChat={handleOpenNewChatModal}
          onDeleteStory={handleDeleteStory}
          onDeleteChat={handleDeleteChat}
          userEmail={authUser.name || authUser.email}
          userRole={authUser.role}
          onLogout={handleLogout}
          onOpenAdminUsers={() => setAdminUsersOpen(true)}
        />
      ) : null}

      <NewChatModal
        open={newChatModalOpen}
        onClose={() => setNewChatModalOpen(false)}
        onCreate={handleCreateChatWithMode}
      />

      {authUser.role === 'admin' ? (
        <AdminUsersModal
          open={adminUsersOpen}
          authToken={authToken}
          onClose={() => setAdminUsersOpen(false)}
          onUnauthorized={handleUnauthorized}
        />
      ) : null}

      <OfflineIndicator />

      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 bottom-[max(5rem,calc(env(safe-area-inset-bottom)+4.5rem))] md:bottom-20 -translate-x-1/2 z-50 rounded-lg border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#191815] dark:bg-[#EFECE4] text-[#FAF9F5] dark:text-[#11110F] px-4 py-2 text-xs font-medium shadow-lg pointer-events-none whitespace-nowrap"
        >
          {toast}
        </div>
      ) : null}
    </>
  );
}
