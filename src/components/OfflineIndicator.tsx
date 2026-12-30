import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-1/2 -translate-x-1/2 bottom-[max(4.75rem,calc(env(safe-area-inset-bottom)+4.25rem))] md:bottom-5 z-50 inline-flex items-center gap-2 rounded-lg border border-[#DCD7CA] dark:border-[#2C2B25] bg-[#191815] dark:bg-[#EFECE4] text-[#FAF9F5] dark:text-[#11110F] px-3.5 py-2 text-xs font-medium shadow-lg whitespace-nowrap"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline — saved drafts still available</span>
    </div>
  );
}
