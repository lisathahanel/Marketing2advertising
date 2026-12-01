import { useEffect, useRef, useState } from 'react';

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

interface AdSenseBannerProps {
  rotationKey?: string;
}

type SizeBucket = 'xs' | 'sm' | 'md' | 'lg';

function getSizeBucket(width: number): SizeBucket {
  if (width < 380) return 'xs';
  if (width < 640) return 'sm';
  if (width < 1024) return 'md';
  return 'lg';
}

const ADSENSE_SCRIPT_SRC =
  'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-2269884583846743';

export function AdSenseBanner({ rotationKey = 'default' }: AdSenseBannerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const insRef = useRef<HTMLModElement | null>(null);
  const [sizeBucket, setSizeBucket] = useState<SizeBucket>(() =>
    typeof window !== 'undefined' ? getSizeBucket(window.innerWidth) : 'lg'
  );
  const [rotationTick, setRotationTick] = useState(0);

  // Track responsive container width across all screen sizes and orientation changes
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateBucket = (width: number) => {
      if (width <= 0) return;
      const next = getSizeBucket(width);
      setSizeBucket((prev) => (prev === next ? prev : next));
    };

    updateBucket(el.clientWidth || window.innerWidth);

    if (typeof ResizeObserver !== 'undefined') {
      let timer: ReturnType<typeof setTimeout> | null = null;
      const observer = new ResizeObserver((entries) => {
        const width = entries[0]?.contentRect.width;
        if (!width) return;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => updateBucket(width), 250);
      });
      observer.observe(el);
      return () => {
        if (timer) clearTimeout(timer);
        observer.disconnect();
      };
    }

    const onResize = () => updateBucket(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Periodic rotation while viewing so responsive units refresh cleanly
  useEffect(() => {
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        setRotationTick((t) => t + 1);
      }
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  const adInstanceKey = `${rotationKey}-${sizeBucket}-${rotationTick}`;

  useEffect(() => {
    // Ensure AdSense script exists if head script was deferred
    if (
      typeof document !== 'undefined' &&
      !document.querySelector(`script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]`)
    ) {
      const script = document.createElement('script');
      script.async = true;
      script.src = ADSENSE_SCRIPT_SRC;
      script.crossOrigin = 'anonymous';
      document.head.appendChild(script);
    }

    const insEl = insRef.current;
    if (!insEl) return;
    if (insEl.getAttribute('data-adsbygoogle-status')) return;

    const timer = setTimeout(() => {
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch {
        // Ignore duplicate or blocked ad-blocker push errors
      }
    }, 60);

    return () => clearTimeout(timer);
  }, [adInstanceKey]);

  return (
    <aside
      ref={containerRef}
      aria-label="Advertisement"
      className="mt-4 w-full max-w-full rounded-xl border border-[#162844] bg-[#07101F] px-3 py-2.5 sm:px-4 sm:py-3 overflow-hidden"
    >
      <div className="mb-1.5 flex items-center justify-between">
        <span className="font-mono text-[10px] font-medium uppercase tracking-widest text-[#6682A8]">
          Advertisement
        </span>
      </div>

      <div className="w-full min-h-[90px] sm:min-h-[100px] md:min-h-[110px] flex items-center justify-center overflow-hidden">
        <ins
          key={adInstanceKey}
          ref={insRef}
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
