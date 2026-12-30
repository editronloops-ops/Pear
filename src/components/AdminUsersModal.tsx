import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  MessageSquare,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { formatRelativeTime, getModeDef } from '../lib/storage';
import { MarkdownProse } from './MarkdownProse';
import type { CharacterSheet, LanguageMode, PearModeId } from '../types';

interface MemberRow {
  email: string;
  name: string;
  role: 'admin' | 'user';
  createdAt: number;
  chatCount: number;
  messageCount: number;
}

interface AdminChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  speaker?: string;
  createdAt: number;
  durationMs?: number;
}

interface AdminChatRow {
  id: string;
  title: string;
  mode: PearModeId;
  language: LanguageMode;
  characterSheet?: CharacterSheet;
  messages: AdminChatMessage[];
  createdAt: number;
  updatedAt: number;
  ownerEmail: string;
  ownerName: string;
}

interface AdminUsersModalProps {
  open: boolean;
  authToken: string;
  onClose: () => void;
  onUnauthorized: () => void;
}

type AdminTab = 'users' | 'chats';

export function AdminUsersModal({
  open,
  authToken,
  onClose,
  onUnauthorized,
}: AdminUsersModalProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('users');
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [chats, setChats] = useState<AdminChatRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmEmail, setConfirmEmail] = useState<string | null>(null);
  const [confirmChatKey, setConfirmChatKey] = useState<string | null>(null);
  const [ownerFilter, setOwnerFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [selectedChat, setSelectedChat] = useState<AdminChatRow | null>(null);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);

  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    if (!open) {
      setSelectedChat(null);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);

    Promise.all([
      fetch('/api/admin/users', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${authToken}` },
      }),
      fetch('/api/admin/chats', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${authToken}` },
      }),
    ])
      .then(async ([usersRes, chatsRes]) => {
        if (usersRes.status === 401 || chatsRes.status === 401) {
          onUnauthorized();
          return;
        }
        const usersData = await usersRes.json().catch(() => ({}));
        const chatsData = await chatsRes.json().catch(() => ({}));
        if (!usersRes.ok) {
          throw new Error(
            typeof usersData.message === 'string'
              ? usersData.message
              : 'Unable to load members.'
          );
        }
        if (!chatsRes.ok) {
          throw new Error(
            typeof chatsData.message === 'string'
              ? chatsData.message
              : 'Unable to load chats.'
          );
        }
        if (active) {
          setMembers(Array.isArray(usersData.users) ? usersData.users : []);
          setChats(Array.isArray(chatsData.chats) ? chatsData.chats : []);
          if (usersData.storage === 'memory') {
            setStorageWarning(
              'Running in temporary server memory. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Secrets / Vercel env vars to sync permanently to Supabase.'
            );
          } else if (typeof usersData.warning === 'string' && usersData.warning) {
            setStorageWarning(`Supabase sync issue: ${usersData.warning}`);
          } else {
            setStorageWarning(null);
          }
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load admin data.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, authToken, onUnauthorized, refreshTick]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedChat) {
          setSelectedChat(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, selectedChat]);

  const ownerOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of members) {
      map.set(m.email, m.name ? `${m.name} (${m.email})` : m.email);
    }
    for (const c of chats) {
      if (!map.has(c.ownerEmail)) {
        map.set(
          c.ownerEmail,
          c.ownerName ? `${c.ownerName} (${c.ownerEmail})` : c.ownerEmail
        );
      }
    }
    return Array.from(map.entries());
  }, [members, chats]);

  const filteredChats = useMemo(() => {
    const q = query.trim().toLowerCase();
    return chats.filter((c) => {
      if (ownerFilter !== 'all' && c.ownerEmail !== ownerFilter) return false;
      if (!q) return true;
      const hay = [
        c.title,
        c.ownerEmail,
        c.ownerName,
        getModeDef(c.mode).label,
        ...c.messages.map((m) => m.content),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [chats, ownerFilter, query]);

  if (!open) return null;

  const handleDeleteMember = async (email: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(email)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.message === 'string' ? data.message : 'Could not remove member.');
        return;
      }
      setMembers((prev) => prev.filter((m) => m.email !== email));
      setChats((prev) => prev.filter((c) => c.ownerEmail !== email));
      if (selectedChat?.ownerEmail === email) setSelectedChat(null);
      if (ownerFilter === email) setOwnerFilter('all');
      setConfirmEmail(null);
    } catch {
      setError('Network error while removing member.');
    }
  };

  const handleDeleteChat = async (ownerEmail: string, chatId: string) => {
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/chats/${encodeURIComponent(ownerEmail)}/${encodeURIComponent(chatId)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${authToken}` },
        }
      );
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.message === 'string' ? data.message : 'Could not delete chat.');
        return;
      }
      setChats((prev) =>
        prev.filter((c) => !(c.ownerEmail === ownerEmail && c.id === chatId))
      );
      setMembers((prev) =>
        prev.map((m) => {
          if (m.email !== ownerEmail) return m;
          const remaining = chats.filter(
            (c) => c.ownerEmail === ownerEmail && c.id !== chatId
          );
          return {
            ...m,
            chatCount: remaining.length,
            messageCount: remaining.reduce((sum, c) => sum + c.messages.length, 0),
          };
        })
      );
      if (selectedChat?.ownerEmail === ownerEmail && selectedChat?.id === chatId) {
        setSelectedChat(null);
      }
      setConfirmChatKey(null);
    } catch {
      setError('Network error while deleting chat.');
    }
  };

  const totalMessages = chats.reduce((sum, c) => sum + c.messages.length, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/65 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-overview-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[760px] max-h-[86dvh] flex flex-col overflow-hidden rounded-xl border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#F6F4EE] dark:bg-[#161613] text-[#191815] dark:text-[#EFECE4] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[#DCD7CA] dark:border-[#2C2B25] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {selectedChat ? (
              <button
                type="button"
                onClick={() => setSelectedChat(null)}
                aria-label="Back to all chats"
                className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#5C5950] dark:text-[#9A968A] hover:bg-[#EFECE3] dark:hover:bg-[#23231E] shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : (
              <Users className="w-4 h-4 text-[#4F6413] dark:text-[#B8CF5E] shrink-0" />
            )}
            <div className="min-w-0">
              <h2
                id="admin-overview-modal-title"
                className="font-editorial text-xl font-semibold truncate"
              >
                {selectedChat ? selectedChat.title || 'Untitled Chat' : 'Admin Overview'}
              </h2>
              {selectedChat ? (
                <p className="text-[11px] font-mono text-[#7D796F] truncate">
                  {selectedChat.ownerName ? `${selectedChat.ownerName} · ` : ''}
                  {selectedChat.ownerEmail} · {getModeDef(selectedChat.mode).shortLabel} ·{' '}
                  {selectedChat.messages.length} msgs
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setRefreshTick((t) => t + 1)}
              disabled={loading}
              aria-label="Refresh users and chats"
              className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#5C5950] dark:text-[#9A968A] hover:bg-[#EFECE3] dark:hover:bg-[#23231E] disabled:opacity-50 shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close admin panel"
              className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#5C5950] dark:text-[#9A968A] hover:bg-[#EFECE3] dark:hover:bg-[#23231E] shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Admin-only storage status notice */}
        {!selectedChat && storageWarning ? (
          <div className="mx-5 mt-3 rounded-lg border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#EFECE3]/80 dark:bg-[#1D1D18] px-3.5 py-2 text-xs leading-relaxed text-[#5C5950] dark:text-[#A9A497] shrink-0">
            {storageWarning}
          </div>
        ) : null}

        {/* Tabs (hidden when inspecting a single chat transcript) */}
        {!selectedChat ? (
          <div className="flex items-center gap-1 px-5 pt-3 pb-2 border-b border-[#DCD7CA] dark:border-[#2C2B25] shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('users')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                activeTab === 'users'
                  ? 'bg-[#4F6413] text-[#FAF9F5] dark:bg-[#B8CF5E] dark:text-[#11110F]'
                  : 'text-[#5C5950] dark:text-[#9A968A] hover:bg-[#EFECE3] dark:hover:bg-[#23231E]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Users ({members.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('chats')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                activeTab === 'chats'
                  ? 'bg-[#4F6413] text-[#FAF9F5] dark:bg-[#B8CF5E] dark:text-[#11110F]'
                  : 'text-[#5C5950] dark:text-[#9A968A] hover:bg-[#EFECE3] dark:hover:bg-[#23231E]'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>All Chats ({chats.length})</span>
            </button>
          </div>
        ) : null}

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 space-y-4">
          {error ? (
            <div className="rounded-lg border border-[#8F2D22]/40 dark:border-[#E57368]/40 bg-[#8F2D22]/10 dark:bg-[#E57368]/10 px-3 py-2 text-xs text-[#6B1F17] dark:text-[#F4B4AE]">
              {error}
            </div>
          ) : null}

          {loading ? (
            <div className="flex items-center gap-1.5 py-10 justify-center text-[#4F6413] dark:text-[#B8CF5E]">
              <span className="pear-typing-dot" />
              <span className="pear-typing-dot" />
              <span className="pear-typing-dot" />
            </div>
          ) : selectedChat ? (
            <div className="space-y-4">
              {selectedChat.characterSheet?.characterName ||
              selectedChat.characterSheet?.scenario ? (
                <div className="rounded-lg border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#EFECE3]/60 dark:bg-[#1E1E1A] p-3 text-xs space-y-1 text-[#5C5950] dark:text-[#9A968A]">
                  {selectedChat.characterSheet.characterName ? (
                    <p>
                      <span className="font-semibold text-[#191815] dark:text-[#EFECE4]">
                        Character:
                      </span>{' '}
                      {selectedChat.characterSheet.characterName}
                    </p>
                  ) : null}
                  {selectedChat.characterSheet.scenario ? (
                    <p>
                      <span className="font-semibold text-[#191815] dark:text-[#EFECE4]">
                        Scenario:
                      </span>{' '}
                      {selectedChat.characterSheet.scenario}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {selectedChat.messages.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#5C5950] dark:text-[#9A968A]">
                  No messages in this chat yet.
                </p>
              ) : (
                <div className="space-y-4">
                  {selectedChat.messages.map((msg) => {
                    const isUser = msg.role === 'user';
                    return (
                      <div
                        key={msg.id}
                        className={`space-y-1 ${isUser ? 'flex flex-col items-end' : ''}`}
                      >
                        <p className="text-[11px] font-mono text-[#7D796F]">
                          {isUser
                            ? selectedChat.ownerName || selectedChat.ownerEmail
                            : msg.speaker || 'Pear'}{' '}
                          · {formatRelativeTime(msg.createdAt)}
                        </p>
                        {isUser ? (
                          <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#E8E4D8] dark:bg-[#22221C] px-3.5 py-2.5 text-sm leading-relaxed text-[#191815] dark:text-[#EFECE4] whitespace-pre-wrap break-words">
                            {msg.content}
                          </div>
                        ) : (
                          <div className="max-w-[92%] rounded-xl border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#11110F] px-3.5 py-2.5 text-sm text-[#191815] dark:text-[#EFECE4]">
                            <MarkdownProse text={msg.content} variant="chat" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : activeTab === 'users' ? (
            members.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#5C5950] dark:text-[#9A968A]">
                No accounts found yet.
              </p>
            ) : (
              <div className="divide-y divide-[#DCD7CA] dark:divide-[#2C2B25] border-y border-[#DCD7CA] dark:border-[#2C2B25]">
                {members.map((m) => (
                  <div key={m.email} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#191815] dark:text-[#EFECE4] truncate">
                        {m.name ? `${m.name} · ${m.email}` : m.email}
                      </p>
                      <p className="text-[11px] font-mono text-[#7D796F]">
                        {m.role} · {m.chatCount} chats · {m.messageCount} msgs
                        {m.createdAt > 0 ? ` · joined ${formatRelativeTime(m.createdAt)}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setOwnerFilter(m.email);
                          setActiveTab('chats');
                        }}
                        className="px-2.5 py-1 rounded-md border border-[#DCD7CA] dark:border-[#2C2B25] text-[11px] font-medium text-[#191815] dark:text-[#EFECE4] hover:bg-[#EFECE3] dark:hover:bg-[#23231E] whitespace-nowrap cursor-pointer"
                      >
                        View chats
                      </button>

                      {m.role !== 'admin' ? (
                        confirmEmail === m.email ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleDeleteMember(m.email)}
                              className="px-2.5 py-1 rounded text-xs font-semibold bg-[#8F2D22] text-white cursor-pointer"
                            >
                              Remove
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmEmail(null)}
                              className="px-2 py-1 rounded text-xs text-[#5C5950] dark:text-[#9A968A] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmEmail(m.email)}
                            aria-label={`Remove ${m.email}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#5C5950] dark:text-[#9A968A] hover:text-[#8F2D22] dark:hover:text-[#E57368] hover:bg-[#EFECE3] dark:hover:bg-[#23231E] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#5C5950] dark:text-[#9A968A]" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search user, title, mode, or message..."
                    className="w-full pl-8 pr-3 py-2 rounded-lg text-xs bg-[#FAF9F5] dark:bg-[#11110F] border border-[#DCD7CA] dark:border-[#2C2B25] focus:outline-none focus:border-[#4F6413] dark:focus:border-[#B8CF5E]"
                  />
                </div>
                <select
                  value={ownerFilter}
                  onChange={(e) => setOwnerFilter(e.target.value)}
                  className="rounded-lg border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#FAF9F5] dark:bg-[#11110F] px-2.5 py-2 text-xs focus:outline-none focus:border-[#4F6413] dark:focus:border-[#B8CF5E]"
                >
                  <option value="all">All users</option>
                  {ownerOptions.map(([email, label]) => (
                    <option key={email} value={email}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              {filteredChats.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#5C5950] dark:text-[#9A968A]">
                  {chats.length === 0
                    ? 'No synced chats yet. Chats appear here automatically once users open or send messages.'
                    : 'No chats match your filter.'}
                </p>
              ) : (
                <div className="divide-y divide-[#DCD7CA] dark:divide-[#2C2B25] border-y border-[#DCD7CA] dark:border-[#2C2B25]">
                  {filteredChats.map((c) => {
                    const chatKey = `${c.ownerEmail}::${c.id}`;
                    const lastMsg = c.messages[c.messages.length - 1]?.content || '';
                    return (
                      <div key={chatKey} className="flex items-start justify-between gap-3 py-3">
                        <button
                          type="button"
                          onClick={() => setSelectedChat(c)}
                          className="flex-1 min-w-0 text-left space-y-1 group cursor-pointer"
                        >
                          <p className="font-editorial text-base font-medium text-[#191815] dark:text-[#EFECE4] group-hover:text-[#4F6413] dark:group-hover:text-[#B8CF5E] truncate">
                            {c.title || 'New Chat'}
                          </p>
                          <p className="text-[11px] font-mono text-[#7D796F] truncate">
                            {c.ownerName ? `${c.ownerName} · ` : ''}
                            {c.ownerEmail} · {getModeDef(c.mode).shortLabel} · {c.messages.length} msgs ·{' '}
                            {formatRelativeTime(c.updatedAt)}
                          </p>
                          {lastMsg ? (
                            <p className="text-xs text-[#5C5950] dark:text-[#9A968A] line-clamp-1">
                              {lastMsg}
                            </p>
                          ) : null}
                        </button>

                        <div className="flex items-center gap-1 shrink-0 pt-0.5">
                          {confirmChatKey === chatKey ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleDeleteChat(c.ownerEmail, c.id)}
                                className="px-2 py-1 rounded text-[11px] font-semibold bg-[#8F2D22] text-white cursor-pointer"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmChatKey(null)}
                                className="px-1.5 py-1 rounded text-[11px] text-[#5C5950] dark:text-[#9A968A] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmChatKey(chatKey)}
                              aria-label={`Delete chat ${c.title}`}
                              className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#5C5950] dark:text-[#9A968A] hover:text-[#8F2D22] dark:hover:text-[#E57368] hover:bg-[#EFECE3] dark:hover:bg-[#23231E] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#DCD7CA] dark:border-[#2C2B25] flex items-center justify-between text-xs text-[#5C5950] dark:text-[#9A968A] shrink-0">
          <span className="font-mono tabular-nums">
            {members.length} users · {chats.length} chats · {totalMessages} messages
          </span>
          <button
            type="button"
            onClick={selectedChat ? () => setSelectedChat(null) : onClose}
            className="px-3 py-1.5 rounded-md border border-[#DCD7CA] dark:border-[#2C2B25] text-xs font-medium text-[#191815] dark:text-[#EFECE4] hover:bg-[#EFECE3] dark:hover:bg-[#23231E] cursor-pointer"
          >
            {selectedChat ? 'Back' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}
