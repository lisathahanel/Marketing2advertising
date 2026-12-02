import { useEffect, useRef } from 'react';

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

interface AdSenseBannerProps {
  rotationKey?: string;
}

const ADSENSE_SCRIPT_SRC =
  'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-2269884583846743';

export function AdSenseBanner(_props: AdSenseBannerProps) {
  const insRef = useRef<HTMLModElement | null>(null);

  useEffect(() => {
    const insEl = insRef.current;
    if (!insEl) return;

    // The script is normally loaded once from tv/index.html. Keep a fallback
    // for routes or embeds where the document-level script is not present.
    const scriptSelector =
      'script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]';
    if (!document.querySelector(scriptSelector)) {
      const script = document.createElement('script');
      script.async = true;
      script.src = ADSENSE_SCRIPT_SRC;
      script.crossOrigin = 'anonymous';
      document.head.appendChild(script);
    }

    // React StrictMode can run effects more than once in development. Mark
    // this specific <ins> before pushing so it can never be queued twice.
    if (
      insEl.getAttribute('data-adsbygoogle-status') ||
      insEl.getAttribute('data-m2a-ads-requested') === 'true'
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      if (!insEl.isConnected) return;
      if (
        insEl.getAttribute('data-adsbygoogle-status') ||
        insEl.getAttribute('data-m2a-ads-requested') === 'true'
      ) {
        return;
      }

      insEl.setAttribute('data-m2a-ads-requested', 'true');
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch (error) {
        // Do not silently retry a failed request and create duplicate slots.
        insEl.setAttribute('data-m2a-ads-error', 'true');
        console.warn('M2A TV AdSense request failed:', error);
      }
    }, 100);

    return () => window.clearTimeout(timer);
  }, []);

  return (
    <aside
      aria-label="Advertisement"
      className="mt-4 w-full max-w-full rounded-xl border border-[#162844] bg-[#07101F] px-3 py-2.5 sm:px-4 sm:py-3"
    >
      <div className="mb-1.5 flex items-center justify-between">
        <span className="font-mono text-[10px] font-medium uppercase tracking-widest text-[#6682A8]">
          Advertisement
        </span>
      </div>

      <div className="flex min-h-[90px] w-full min-w-0 items-center justify-center sm:min-h-[100px] md:min-h-[110px]">
        <ins
          ref={insRef}
          className="adsbygoogle"
          style={{ display: 'block', width: '100%', maxWidth: '100%', minWidth: 0 }}
          data-ad-client="ca-pub-2269884583846743"
          data-ad-slot="2906167922"
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      </div>
    </aside>
  );
}
