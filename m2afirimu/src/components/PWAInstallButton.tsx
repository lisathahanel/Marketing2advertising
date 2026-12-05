import { useEffect, useState } from 'react';
import { Download, MonitorSmartphone, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'mobile' | 'footer';
  onAction?: () => void;
}

export function PWAInstallButton({
  variant = 'header',
  onAction,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    if (!guideOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setGuideOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [guideOpen]);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'accepted') {
        onAction?.();
        return;
      }
      if (outcome === 'dismissed') {
        onAction?.();
        return;
      }
    }
    setGuideOpen(true);
  };

  let triggerButton: React.ReactNode;
  if (variant === 'mobile') {
    triggerButton = (
      <button
        type="button"
        onClick={handleClick}
        className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-amber-400/35 bg-amber-400/12 px-3 py-2.5 text-sm font-semibold text-amber-300 transition-colors hover:bg-amber-400/20"
      >
        <Download className="h-4 w-4" />
        <span>Install App</span>
      </button>
    );
  } else if (variant === 'footer') {
    triggerButton = (
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-400/20"
      >
        <Download className="h-3.5 w-3.5" />
        <span>Install App</span>
      </button>
    );
  } else {
    triggerButton = (
      <button
        type="button"
        onClick={handleClick}
        title="Install M2A FIRIMU App"
        className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-400/10 px-3 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-400/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span className="sm:hidden">Install</span>
        <span className="hidden sm:inline">Install App</span>
      </button>
    );
  }

  return (
    <>
      {triggerButton}

      {guideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-pwa-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setGuideOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-white/10 bg-[#10131A] p-6 text-[#F4F4F6] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="M2A FIRIMU app icon"
                  className="h-12 w-12 rounded-xl border border-amber-400/25 object-cover"
                />
                <div>
                  <h2
                    id="install-pwa-title"
                    className="font-display text-base font-bold text-[#F4F4F6]"
                  >
                    Install M2A FIRIMU
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Launch directly from your home screen in full-screen app mode.
                  </p>
                </div>
              </div>

              <button
                type="button"
                aria-label="Close install instructions"
                onClick={() => setGuideOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-5 space-y-3 rounded-lg border border-white/[0.08] bg-[#08090C] p-4 text-xs leading-relaxed text-zinc-300">
                <li className="flex items-start gap-2.5">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-amber-400/15 font-mono text-[11px] font-bold text-amber-300">
                    1
                  </span>
                  <span>
                    Tap the <strong className="text-white">Share</strong> button{' '}
                    <Share className="inline h-3.5 w-3.5 text-amber-300" /> in Safari&apos;s toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-amber-400/15 font-mono text-[11px] font-bold text-amber-300">
                    2
                  </span>
                  <span>
                    Scroll down and select <strong className="text-white">Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-amber-400/15 font-mono text-[11px] font-bold text-amber-300">
                    3
                  </span>
                  <span>
                    Tap <strong className="text-white">Add</strong> in the top-right corner to install M2A FIRIMU.
                  </span>
                </li>
              </ol>
            ) : (
              <div className="mt-5 space-y-3 rounded-lg border border-white/[0.08] bg-[#08090C] p-4 text-xs leading-relaxed text-zinc-300">
                <div className="flex items-start gap-2.5">
                  <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <p>
                    <strong className="text-white">Android (Chrome / Edge):</strong> Open the browser menu (&#8942;) and tap <strong className="text-white">Install app</strong> or <strong className="text-white">Add to Home screen</strong>.
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <MonitorSmartphone className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <p>
                    <strong className="text-white">Desktop (Chrome / Edge):</strong> Click the install icon in the address bar or open browser settings and choose <strong className="text-white">Install M2A FIRIMU</strong>.
                  </p>
                </div>
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setGuideOpen(false);
                  onAction?.();
                }}
                className="inline-flex h-9 items-center justify-center rounded-lg bg-amber-400 px-4 text-xs font-semibold text-[#08090C] transition-colors hover:bg-amber-300"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
