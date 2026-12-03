import { ArrowLeft } from 'lucide-react';

export type PolicySlug = 'privacy-policy' | 'terms-and-conditions' | 'affiliate-disclosure';

interface PolicyPageProps {
  policy: PolicySlug;
  onNavigateHome: () => void;
  onNavigatePolicy: (policy: PolicySlug) => void;
}

export function PolicyPage({ policy, onNavigateHome, onNavigatePolicy }: PolicyPageProps) {
  return (
    <section className="py-10 sm:py-14 max-w-3xl mx-auto space-y-8">
      <div className="space-y-3 border-b border-zinc-800/80 pb-6">
        <button
          onClick={onNavigateHome}
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Home Mix
        </button>

        <p className="text-xs font-mono-tabular uppercase tracking-widest text-orange-400">
          Policies & Disclosures
        </p>

        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-50">
          {policy === 'privacy-policy'
            ? 'Privacy Policy'
            : policy === 'terms-and-conditions'
              ? 'Terms & Conditions'
              : 'Affiliate Disclosure'}
        </h1>
        <p className="text-xs text-zinc-500 font-mono-tabular">Last updated: December 2026</p>
      </div>

      {policy === 'privacy-policy' && (
        <div className="space-y-5 text-sm text-zinc-300 leading-relaxed">
          <p>
            marketing2advertising respects your privacy and keeps data collection minimal. We do not require account registration to stream live radio stations or play browser games.
          </p>
          <div className="space-y-2">
            <h2 className="font-display text-lg font-bold text-zinc-100">Local Browser Storage</h2>
            <p className="text-zinc-400">
              Bookmarked radio stations, saved games, and volume preferences are stored locally in your browser via localStorage so your favorites stay available across visits without creating a user profile.
            </p>
          </div>
          <div className="space-y-2">
            <h2 className="font-display text-lg font-bold text-zinc-100">Advertising & Cookies (Google AdSense)</h2>
            <p className="text-zinc-400">
              Third-party vendors, including Google, use cookies to serve ads based on your prior visits to this site or other websites. You may opt out of personalized advertising by visiting Google Ads Settings.
            </p>
          </div>
          <div className="space-y-2">
            <h2 className="font-display text-lg font-bold text-zinc-100">External Links</h2>
            <p className="text-zinc-400">
              Menu links to external tools, portals, and contact forms are governed by the privacy practices of their respective destinations. For inquiries, reach out via the Contact Us page in the menu.
            </p>
          </div>
        </div>
      )}

      {policy === 'terms-and-conditions' && (
        <div className="space-y-5 text-sm text-zinc-300 leading-relaxed">
          <p>
            By accessing marketing2advertising, you agree to use the live radio directory, browser arcade, and linked network tools strictly for lawful, personal, non-commercial entertainment.
          </p>
          <div className="space-y-2">
            <h2 className="font-display text-lg font-bold text-zinc-100">Broadcasts & Game Availability</h2>
            <p className="text-zinc-400">
              Live radio streams and playable HTML5 titles are provided on an "as-is" and "as-available" basis. Stream uptime, bitrate, and catalog availability depend on upstream broadcasters and publishers.
            </p>
          </div>
          <div className="space-y-2">
            <h2 className="font-display text-lg font-bold text-zinc-100">Intellectual Property</h2>
            <p className="text-zinc-400">
              All trademarks, station names, broadcast audio, and game titles remain the property of their respective owners. You may not redistribute streams or reverse-engineer site services for automated scraping.
            </p>
          </div>
          <div className="space-y-2">
            <h2 className="font-display text-lg font-bold text-zinc-100">Limitation of Liability</h2>
            <p className="text-zinc-400">
              marketing2advertising is not liable for interruptions, third-party stream outages, or temporary unavailability of external linked tools.
            </p>
          </div>
        </div>
      )}

      {policy === 'affiliate-disclosure' && (
        <div className="space-y-5 text-sm text-zinc-300 leading-relaxed">
          <p>
            To keep marketing2advertising free to listen and play without subscriptions or paywalls, this platform participates in advertising networks and affiliate or sponsorship partnerships.
          </p>
          <div className="space-y-2">
            <h2 className="font-display text-lg font-bold text-zinc-100">Sponsored Placements & Ad Revenue</h2>
            <p className="text-zinc-400">
              Display advertisements shown across the site (including Google AdSense units) and select outbound links to partner apps, tools, or sponsored opportunities may generate a commission or advertising revenue at zero extra cost to you.
            </p>
          </div>
          <div className="space-y-2">
            <h2 className="font-display text-lg font-bold text-zinc-100">Editorial Independence</h2>
            <p className="text-zinc-400">
              Radio station listings and browser arcade curation remain independent of advertising partnerships, and paid or sponsored placements are clearly separated from station playback and game controls.
            </p>
          </div>
        </div>
      )}

      <div className="pt-6 border-t border-zinc-800/80 flex flex-wrap items-center gap-3 text-xs">
        <button
          onClick={() => onNavigatePolicy('privacy-policy')}
          className={`px-3.5 py-2 rounded-lg border transition-colors cursor-pointer ${
            policy === 'privacy-policy'
              ? 'bg-zinc-100 text-zinc-950 border-zinc-100 font-semibold'
              : 'border-zinc-800 bg-zinc-900/60 text-zinc-300 hover:border-zinc-700'
          }`}
        >
          Privacy Policy
        </button>
        <button
          onClick={() => onNavigatePolicy('terms-and-conditions')}
          className={`px-3.5 py-2 rounded-lg border transition-colors cursor-pointer ${
            policy === 'terms-and-conditions'
              ? 'bg-zinc-100 text-zinc-950 border-zinc-100 font-semibold'
              : 'border-zinc-800 bg-zinc-900/60 text-zinc-300 hover:border-zinc-700'
          }`}
        >
          Terms & Conditions
        </button>
        <button
          onClick={() => onNavigatePolicy('affiliate-disclosure')}
          className={`px-3.5 py-2 rounded-lg border transition-colors cursor-pointer ${
            policy === 'affiliate-disclosure'
              ? 'bg-zinc-100 text-zinc-950 border-zinc-100 font-semibold'
              : 'border-zinc-800 bg-zinc-900/60 text-zinc-300 hover:border-zinc-700'
          }`}
        >
          Affiliate Disclosure
        </button>
      </div>
    </section>
  );
}
