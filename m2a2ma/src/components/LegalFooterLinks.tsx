import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export type LegalDocId = 'privacy' | 'terms' | 'affiliate';

const LEGAL_DOCS: Record<
  LegalDocId,
  {
    title: string;
    updated: string;
    sections: { heading: string; body: string }[];
  }
> = {
  privacy: {
    title: 'Privacy Policy',
    updated: 'Last updated: December 2026',
    sections: [
      {
        heading: '1. Local Browser Processing',
        body: 'marketing2advertising runs utilities directly inside your web browser. Uploaded PDFs, photos, passwords, text, and audio/video files are processed locally on your device and are never uploaded to or stored on our servers.',
      },
      {
        heading: '2. Browser Storage & Preferences',
        body: 'We store only lightweight preferences in your browser localStorage, such as your pinned favorite tools and light/dark theme choice. You can clear this data anytime through your browser settings.',
      },
      {
        heading: '3. Advertising & Cookies (Google AdSense)',
        body: 'This site displays third-party advertisements served by Google AdSense. Google and its partners may use cookies or device identifiers to serve ads based on your prior visits to this website or other websites. You can manage or opt out of personalized advertising via Google Ads Settings.',
      },
      {
        heading: '4. External Links & Public Feeds',
        body: 'Live exchange rate lookups, optional translation queries, and external menu links connect to third-party services subject to their respective privacy policies.',
      },
    ],
  },
  terms: {
    title: 'Terms & Conditions',
    updated: 'Last updated: December 2026',
    sections: [
      {
        heading: '1. Acceptance of Terms',
        body: 'By accessing or using marketing2advertising, you agree to use the provided calculators, converters, PDF utilities, media tools, and external resources responsibly and in compliance with applicable laws.',
      },
      {
        heading: '2. Informational & Utility Purpose',
        body: 'All market session clocks, currency/crypto estimates, forex position sizing, loan schedules, and fee calculators are provided for informational and educational purposes only and do not constitute financial, investment, tax, or legal advice.',
      },
      {
        heading: '3. Accuracy & User Responsibility',
        body: 'While tools are engineered for accuracy, you should independently verify critical financial calculations, exchange rates, and processed documents before relying on them for commercial or regulatory decisions.',
      },
      {
        heading: '4. Third-Party Services & Links',
        body: 'Navigation links to external channels, apps, games, jobs, and resources open third-party websites over which marketing2advertising exercises no control and assumes no liability.',
      },
    ],
  },
  affiliate: {
    title: 'Affiliate Disclosure',
    updated: 'Last updated: December 2026',
    sections: [
      {
        heading: '1. Advertising & Reader Support',
        body: 'marketing2advertising is free to use with no paywalls or subscriptions. To cover hosting, maintenance, and continuous tool development, this platform displays advertisements through Google AdSense.',
      },
      {
        heading: '2. Affiliate & Partner Links',
        body: 'Certain outbound links featured across our menu, tools, apps, or sponsorships pages may be affiliate or referral links. If you click through and make a qualifying purchase, sign up, or engage with a partner service, we may earn a commission at no additional cost to you.',
      },
      {
        heading: '3. Editorial Independence',
        body: 'Calculator outputs, market data, and client-side file utilities operate independently of advertising or affiliate partnerships.',
      },
    ],
  },
};

export default function LegalFooterLinks() {
  const [activeDoc, setActiveDoc] = useState<LegalDocId | null>(null);

  useEffect(() => {
    if (!activeDoc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveDoc(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDoc]);

  const doc = activeDoc ? LEGAL_DOCS[activeDoc] : null;

  const modal =
    doc && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
            onClick={() => setActiveDoc(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="legal-modal-title"
              data-testid="legal-doc-modal"
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl"
            >
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-4 shrink-0">
                <div>
                  <h2
                    id="legal-modal-title"
                    className="font-display text-base font-bold text-slate-900 dark:text-white"
                  >
                    {doc.title}
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{doc.updated}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveDoc(null)}
                  aria-label="Close legal dialog"
                  data-testid="close-legal-modal-btn"
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="overflow-y-auto px-5 py-4 space-y-4">
                {doc.sections.map((sec) => (
                  <div key={sec.heading} className="space-y-1">
                    <h3 className="font-display text-xs font-bold text-slate-900 dark:text-white">
                      {sec.heading}
                    </h3>
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {sec.body}
                    </p>
                  </div>
                ))}
              </div>

              <div className="border-t border-slate-200 dark:border-slate-800 px-5 py-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveDoc(null)}
                  className="w-full min-h-[40px] rounded-lg bg-teal-700 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  Close
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <nav aria-label="Legal and Disclosures" className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <button
          type="button"
          onClick={() => setActiveDoc('privacy')}
          data-testid="footer-privacy-btn"
          className="py-1 font-medium text-slate-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300 transition-colors"
        >
          Privacy Policy
        </button>
        <button
          type="button"
          onClick={() => setActiveDoc('terms')}
          data-testid="footer-terms-btn"
          className="py-1 font-medium text-slate-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300 transition-colors"
        >
          Terms &amp; Conditions
        </button>
        <button
          type="button"
          onClick={() => setActiveDoc('affiliate')}
          data-testid="footer-affiliate-btn"
          className="py-1 font-medium text-slate-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300 transition-colors"
        >
          Affiliate Disclosure
        </button>
      </nav>
      {modal}
    </>
  );
}
