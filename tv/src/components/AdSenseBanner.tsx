import { useEffect, useRef } from 'react';

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

interface AdSenseBannerProps {
  rotationKey?: string;
}

/**
 * The AdSense library is loaded once in tv/index.html.
 * This component renders the "Vertical New" responsive ad unit and queues
 * one request for this specific <ins> element.
 */
export function AdSenseBanner(_props: AdSenseBannerProps) {
  const insRef = useRef<HTMLModElement | null>(null);

  useEffect(() => {
    const insEl = insRef.current;
    if (!insEl) return;

    // Prevent duplicate requests if React re-runs effects in development.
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
      insEl.removeAttribute('data-m2a-ads-requested');
      console.error('M2A TV AdSense request failed:', error);
    }
  }, []);

  return (
    <aside
      aria-label="Advertisement"
      className="mt-4 block w-full min-w-0 max-w-full overflow-visible rounded-xl border border-[#162844] bg-[#07101F] px-3 py-2.5 sm:px-4 sm:py-3"
    >
      <div className="mb-1.5 flex items-center justify-between">
        <span className="font-mono text-[10px] font-medium uppercase tracking-widest text-[#6682A8]">
          Advertisement
        </span>
      </div>

      <div className="block min-h-[250px] w-full min-w-0 overflow-visible">
        <ins
          ref={insRef}
          className="adsbygoogle"
          style={{ display: 'block', width: '100%', minHeight: '250px' }}
          data-ad-client="ca-pub-2269884583846743"
          data-ad-slot="2906167922"
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      </div>
    </aside>
  );
}
