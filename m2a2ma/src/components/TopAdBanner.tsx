import { useEffect, useRef, useState } from 'react';

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

export default function TopAdBanner() {
  const insRef = useRef<HTMLModElement | null>(null);
  const pushedRef = useRef(false);
  const [adStatus, setAdStatus] = useState<'loading' | 'filled' | 'unfilled'>('loading');

  useEffect(() => {
    const el = insRef.current;
    if (!el) return;

    const syncStatus = () => {
      const status = el.getAttribute('data-ad-status');
      if (status === 'filled' || status === 'unfilled') {
        setAdStatus(status);
      }
    };
    syncStatus();

    const observer = new MutationObserver(syncStatus);
    observer.observe(el, { attributes: true, attributeFilter: ['data-ad-status'] });

    let rafId = 0;
    const initAd = () => {
      const node = insRef.current;
      if (!node || pushedRef.current) return;

      if (node.offsetWidth === 0) {
        rafId = requestAnimationFrame(initAd);
        return;
      }

      if (node.getAttribute('data-adsbygoogle-status')) {
        pushedRef.current = true;
        syncStatus();
        return;
      }

      try {
        pushedRef.current = true;
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch {
        setAdStatus('unfilled');
      }
    };

    if (!pushedRef.current) {
      rafId = requestAnimationFrame(initAd);
    }

    return () => {
      observer.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <aside
      aria-label="Top Advertisement"
      data-testid="top-ad-banner"
      data-ad-render-status={adStatus}
      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2"
    >
      <div className="mb-1 flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
        <span>Advertisement</span>
        <span>Sponsored</span>
      </div>

      <div
        className={`w-full flex items-center justify-center ${
          adStatus === 'unfilled' ? 'min-h-[48px]' : 'min-h-[90px]'
        }`}
      >
        {/* Vertical New */}
        <ins
          ref={insRef}
          className="adsbygoogle w-full"
          style={{ display: 'block', width: '100%' }}
          data-ad-client="ca-pub-2269884583846743"
          data-ad-slot="2906167922"
          data-ad-format="auto"
          data-full-width-responsive="true"
        />

        {adStatus === 'unfilled' && (
          <p className="text-center text-xs text-slate-500 dark:text-slate-400 py-2">
            AdSense Top Unit active (<span className="font-mono">ca-pub-2269884583846743</span> · Slot{' '}
            <span className="font-mono">2906167922</span>) — live ads display automatically on approved domain.
          </p>
        )}
      </div>
    </aside>
  );
}
