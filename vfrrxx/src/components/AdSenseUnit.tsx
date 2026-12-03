import { useEffect, useRef } from 'react';

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

interface AdSenseUnitProps {
  className?: string;
  variant?: 'banner' | 'vertical';
}

export function AdSenseUnit({ className = '', variant = 'banner' }: AdSenseUnitProps) {
  const adRef = useRef<HTMLModElement | null>(null);
  const pushedRef = useRef(false);

  useEffect(() => {
    const el = adRef.current;
    if (!el || pushedRef.current) return;

    const tryPush = () => {
      if (pushedRef.current || !adRef.current) return false;
      if (adRef.current.offsetWidth === 0) return false;
      if (adRef.current.getAttribute('data-adsbygoogle-status')) {
        pushedRef.current = true;
        return true;
      }

      try {
        pushedRef.current = true;
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch {
        // Ignore duplicate/ad-blocker push failures gracefully
      }
      return true;
    };

    if (tryPush()) return;

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => {
        if (tryPush()) {
          observer.disconnect();
        }
      });
      observer.observe(el);
      return () => observer.disconnect();
    }
  }, []);

  const minHeightClass = variant === 'vertical' ? 'min-h-[250px]' : 'min-h-[100px]';

  return (
    <aside
      aria-label="Advertisement"
      className={`rounded-xl border border-zinc-800/80 bg-zinc-900/35 p-3 sm:p-4 overflow-hidden ${className}`}
    >
      <p className="text-[10px] font-mono-tabular uppercase tracking-widest text-zinc-500 mb-2">
        Advertisement
      </p>
      <div className={`w-full ${minHeightClass}`}>
        <ins
          ref={adRef}
          className="adsbygoogle"
          style={{ display: 'block', width: '100%' }}
          data-ad-client="ca-pub-2269884583846743"
          data-ad-slot="2906167922"
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      </div>
    </aside>
  );
}
