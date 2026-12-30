import { BookOpen, Home, Library, MessageSquare } from 'lucide-react';
import type { AppView } from '../types';

interface MobileBottomNavProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
}

const ITEMS: Array<{
  view: AppView;
  label: string;
  icon: typeof Home;
}> = [
  { view: 'home', label: 'Home', icon: Home },
  { view: 'story', label: 'Write', icon: BookOpen },
  { view: 'chat', label: 'Chat', icon: MessageSquare },
  { view: 'library', label: 'Library', icon: Library },
];

export function MobileBottomNav({ activeView, onNavigate }: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[#DCD7CA] dark:border-[#2C2B25] bg-[#F6F4EE]/95 dark:bg-[#11110F]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-4 h-15">
        {ITEMS.map(({ view, label, icon: Icon }) => {
          const active = activeView === view;
          return (
            <button
              key={view}
              type="button"
              onClick={() => onNavigate(view)}
              className={`flex flex-col items-center justify-center gap-1 min-h-[48px] text-[11px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'text-[#4F6413] dark:text-[#B8CF5E]'
                  : 'text-[#5C5950] dark:text-[#9A968A] active:text-[#191815] dark:active:text-[#EFECE4]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="leading-none">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
