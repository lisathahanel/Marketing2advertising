import { Download } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [installing, setInstalling] = useState(false);

  if (isInstalled) return null;

  const handleInstall = async () => {
    if (!isInstallable || installing) return;
    setInstalling(true);
    try {
      await install();
    } finally {
      setInstalling(false);
    }
  };

  const buttonClass = compact
    ? 'inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#233E68] bg-[#0B182E] px-3 py-2 text-xs font-semibold text-white hover:border-[#0099FF] hover:bg-[#102240] transition-colors whitespace-nowrap'
    : 'inline-flex items-center gap-1.5 rounded-lg border border-[#233E68] bg-[#0B182E] px-3 py-2 text-xs font-semibold text-white hover:border-[#0099FF] hover:bg-[#102240] transition-colors whitespace-nowrap shrink-0';

  return (
    <div className={compact ? 'flex w-full flex-col gap-2' : 'flex items-center gap-2'}>
      <button
        type="button"
        onClick={() => void handleInstall()}
        disabled={!isInstallable || installing}
        aria-label="Install m2a tv"
        className={buttonClass + ' disabled:cursor-not-allowed disabled:opacity-60'}
      >
        <Download className="w-3.5 h-3.5 text-[#38BDF8]" />
        <span>{installing ? 'Opening install…' : 'Install App'}</span>
      </button>

      {isInstallable && (
        <button
          type="button"
          onClick={() => void handleInstall()}
          disabled={installing}
          className="inline-flex items-center justify-center rounded-lg bg-[#0099FF] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0080D6] disabled:opacity-60 transition-colors whitespace-nowrap"
        >
          {installing ? 'Opening install…' : 'Install m2a tv now'}
        </button>
      )}
    </div>
  );
}
