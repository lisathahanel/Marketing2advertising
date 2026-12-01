import { Download, MonitorSmartphone, Share, Smartphone, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        aria-label="Install m2a tv app"
        className={
          compact
            ? 'inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#233E68] bg-[#0B182E] px-3 py-2 text-xs font-semibold text-white hover:border-[#0099FF] hover:bg-[#102240] transition-colors whitespace-nowrap'
            : 'inline-flex items-center gap-1.5 rounded-lg border border-[#233E68] bg-[#0B182E] px-3 py-2 text-xs font-semibold text-white hover:border-[#0099FF] hover:bg-[#102240] transition-colors whitespace-nowrap shrink-0'
        }
      >
        <Download className="w-3.5 h-3.5 text-[#38BDF8]" />
        <span>Install App</span>
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install m2a tv app"
          onClick={() => setShowGuide(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-[#1E355C] bg-[#081222] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.75)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#0099FF]/40 bg-[#0099FF]/15 text-[#38BDF8]">
                  {isIOS ? <Smartphone className="w-4 h-4" /> : <MonitorSmartphone className="w-4 h-4" />}
                </div>
                <div>
                  <h3 className="font-display text-base font-semibold text-white">
                    Install m2a tv
                  </h3>
                  <p className="text-xs text-[#8AA5C8]">
                    Add to your home screen or desktop for offline access
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="rounded-lg p-1.5 text-[#8AA5C8] hover:bg-white/[0.06] hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs leading-relaxed text-[#B7CAE4]">
              {isIOS ? (
                <div className="rounded-lg border border-[#182B49] bg-[#0A1629] p-3.5 space-y-2">
                  <p className="font-semibold text-white">On iPhone &amp; iPad (Safari)</p>
                  <p className="flex items-center gap-1.5">
                    <span>1. Tap the</span>
                    <span className="inline-flex items-center gap-1 rounded bg-[#102240] px-1.5 py-0.5 font-medium text-[#38BDF8]">
                      <Share className="w-3 h-3" /> Share
                    </span>
                    <span>button in your Safari toolbar.</span>
                  </p>
                  <p>
                    2. Scroll down and tap <strong className="text-white">Add to Home Screen</strong>, then confirm <strong className="text-white">Add</strong>.
                  </p>
                </div>
              ) : (
                <div className="rounded-lg border border-[#182B49] bg-[#0A1629] p-3.5 space-y-2">
                  <p className="font-semibold text-white">Desktop &amp; Android Installation</p>
                  <p>
                    1. Open this app directly in its own browser tab (outside an embedded preview frame) in Chrome, Edge, or Android Chrome.
                  </p>
                  <p>
                    2. Click the <strong className="text-white">Install</strong> icon in the address bar or open your browser menu and choose <strong className="text-white">Install m2a tv</strong> / <strong className="text-white">Add to Home screen</strong>.
                  </p>
                </div>
              )}

              <p className="text-[11px] text-[#7C98BD]">
                Once installed, m2a tv launches in standalone mode and caches your saved DVR broadcasts and channel directory for offline playback.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full rounded-lg bg-[#0099FF] py-2 text-xs font-semibold text-white hover:bg-[#0080D6] transition-colors"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
}
