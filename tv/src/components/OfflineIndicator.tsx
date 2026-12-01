import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface OfflineIndicatorProps {
  savedCount: number;
  onOpenOffline: () => void;
}

export function OfflineIndicator({ savedCount, onOpenOffline }: OfflineIndicatorProps) {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex flex-wrap items-center gap-3 rounded-xl border border-amber-500/40 bg-[#1A1307]/95 px-3.5 py-2.5 text-xs text-amber-100 shadow-[0_12px_32px_rgba(0,0,0,0.6)] backdrop-blur-sm"
    >
      <div className="flex items-center gap-2">
        <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
        <span>
          Offline Mode · Cached guide active
          {savedCount > 0 ? ` · ${savedCount} saved broadcast${savedCount === 1 ? '' : 's'}` : ''}
        </span>
      </div>
      <button
        type="button"
        onClick={onOpenOffline}
        className="rounded-md bg-amber-400 px-2.5 py-1 text-[11px] font-semibold text-[#050B16] hover:bg-amber-300 transition-colors"
      >
        Watch Offline
      </button>
    </div>
  );
}
