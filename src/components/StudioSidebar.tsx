import React from 'react';
import { Moon, Sun, X, BookOpen, MessageSquare, Library, Home, LogOut, Users } from 'lucide-react';
import type { AppView, ThemeMode } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface StudioSidebarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  children?: React.ReactNode;
  footerAction?: React.ReactNode;
  userEmail?: string;
  userRole?: 'admin' | 'user';
  onLogout?: () => void;
  onOpenAdminUsers?: () => void;
}

const NAV_ITEMS: Array<{ view: AppView; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { view: 'home', label: 'Home', icon: Home },
  { view: 'story', label: 'Write Story', icon: BookOpen },
  { view: 'chat', label: 'Chat', icon: MessageSquare },
  { view: 'library', label: 'Library', icon: Library },
];

export function StudioSidebar({
  activeView,
  onNavigate,
  theme,
  onToggleTheme,
  mobileOpen,
  onCloseMobile,
  children,
  footerAction,
  userEmail,
  userRole,
  onLogout,
  onOpenAdminUsers,
}: StudioSidebarProps) {
  const sidebarBody = (
    <div className="flex h-full flex-col bg-[#EFECE3] dark:bg-[#161613] text-[#191815] dark:text-[#EFECE4] border-r border-[#DCD7CA] dark:border-[#2C2B25] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-[#DCD7CA] dark:border-[#2C2B25] shrink-0">
        <button
          type="button"
          onClick={() => {
            onNavigate('home');
            onCloseMobile();
          }}
          className="font-editorial text-xl font-semibold tracking-tight text-[#191815] dark:text-[#EFECE4] hover:text-[#4F6413] dark:hover:text-[#B8CF5E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Pear
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Switch to Paper (light)' : 'Switch to Ink (dark)'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-[#5C5950] dark:text-[#9A968A] hover:text-[#191815] dark:hover:text-[#EFECE4] hover:bg-[#E4E0D5] dark:hover:bg-[#23231E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{theme === 'dark' ? 'Paper' : 'Ink'}</span>
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close sidebar"
            className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded-md text-[#5C5950] dark:text-[#9A968A] hover:bg-[#E4E0D5] dark:hover:bg-[#23231E] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Primary View Navigation */}
      <nav aria-label="Primary studio navigation" className="grid grid-cols-2 gap-1 px-3 py-2.5 border-b border-[#DCD7CA] dark:border-[#2C2B25] shrink-0">
        {NAV_ITEMS.map(({ view, label, icon: Icon }) => {
          const isActive = activeView === view;
          return (
            <button
              key={view}
              type="button"
              onClick={() => {
                onNavigate(view);
                onCloseMobile();
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-[#4F6413] text-[#FAF9F5] dark:bg-[#B8CF5E] dark:text-[#11110F]'
                  : 'text-[#5C5950] dark:text-[#9A968A] hover:text-[#191815] dark:hover:text-[#EFECE4] hover:bg-[#E4E0D5] dark:hover:bg-[#23231E]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Independently scrolling contextual controls */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3 space-y-5">
        {children}
      </div>

      <div className="px-3 py-2.5 border-t border-[#DCD7CA] dark:border-[#2C2B25] shrink-0 empty:hidden">
        <PWAInstallButton variant="full" label="Download Pear App" />
      </div>

      {footerAction ? (
        <div className="px-3 py-3 border-t border-[#DCD7CA] dark:border-[#2C2B25] shrink-0">
          {footerAction}
        </div>
      ) : null}

      {userEmail && onLogout ? (
        <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-t border-[#DCD7CA] dark:border-[#2C2B25] shrink-0">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#191815] dark:text-[#EFECE4] truncate">
              {userEmail}
            </p>
            <p className="text-[10px] font-mono text-[#7D796F]">
              {userRole === 'admin' ? 'admin' : 'member'}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {userRole === 'admin' && onOpenAdminUsers ? (
              <button
                type="button"
                onClick={() => {
                  onOpenAdminUsers();
                  onCloseMobile();
                }}
                title="Admin panel: users and all chats"
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs text-[#4F6413] dark:text-[#B8CF5E] hover:bg-[#4F6413]/10 dark:hover:bg-[#B8CF5E]/12 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Admin</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={onLogout}
              title="Sign out"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs text-[#5C5950] dark:text-[#9A968A] hover:text-[#191815] dark:hover:text-[#EFECE4] hover:bg-[#E4E0D5] dark:hover:bg-[#23231E] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );

  return (
    <>
      {/* Desktop fixed left rail */}
      <aside className="hidden lg:block w-[320px] xl:w-[340px] shrink-0 h-full overflow-hidden">
        {sidebarBody}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[86vw] max-w-[340px] h-dvh overflow-hidden shadow-2xl">
            {sidebarBody}
          </aside>
        </div>
      ) : null}
    </>
  );
}
