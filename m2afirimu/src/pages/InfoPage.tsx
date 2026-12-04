import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';

export type InfoSectionKey =
  | 'about'
  | 'contact'
  | 'privacy'
  | 'terms'
  | 'affiliate';

interface InfoPageProps {
  section: InfoSectionKey;
}

const SECTION_TABS: Array<{ key: InfoSectionKey; label: string; to: string }> = [
  { key: 'about', label: 'About', to: '/about' },
  { key: 'contact', label: 'Contact Us', to: '/contact' },
  { key: 'privacy', label: 'Privacy Policy', to: '/privacy' },
  { key: 'terms', label: 'Terms & Conditions', to: '/terms' },
  { key: 'affiliate', label: 'Affiliate Disclosure', to: '/affiliate-disclosure' },
];

export function InfoPage({ section }: InfoPageProps) {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [section]);

  return (
    <div className="mx-auto max-w-[1000px] px-4 py-10 pb-16 sm:px-6 lg:px-8">
      <div className="mb-6 flex items-center gap-2 text-xs text-zinc-400">
        <Link
          to="/"
          className="inline-flex items-center gap-1 transition-colors hover:text-amber-400"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span>Home</span>
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-zinc-200">
          {SECTION_TABS.find((t) => t.key === section)?.label}
        </span>
      </div>

      {/* Section Navigation */}
      <div className="mb-8 flex flex-wrap gap-2 border-b border-white/[0.08] pb-5">
        {SECTION_TABS.map((tab) => (
          <Link
            key={tab.key}
            to={tab.to}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              tab.key === section
                ? 'bg-amber-400 text-[#08090C]'
                : 'border border-white/10 bg-[#11131A] text-zinc-300 hover:border-amber-400/40 hover:text-white'
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      <div className="rounded-2xl border border-white/[0.08] bg-[#11131A] p-6 sm:p-10">
        {section === 'contact' && (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-3xl font-bold tracking-tight text-[#F4F4F6]">
                Contact Us
              </h1>
              <p className="mt-3 text-[15px] leading-relaxed text-zinc-300">
                We welcome feedback, broken stream reports, and general inquiries regarding
                M2a Movies (Firimu).
              </p>
            </div>
            <div className="border-t border-white/[0.08] pt-6">
              <h2 className="font-display text-lg font-semibold text-[#F4F4F6]">
                Reaching Support
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                For general inquiries, takedown notices, or technical assistance, reach our
                editorial team at{' '}
                <a
                  href="mailto:m2a@marketing2advertising.com"
                  className="font-medium text-amber-400 hover:underline"
                >
                  m2a@marketing2advertising.com
                </a>
                .
              </p>
            </div>
          </div>
        )}

        {section === 'privacy' && (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-3xl font-bold tracking-tight text-[#F4F4F6]">
                Privacy Policy
              </h1>
              <p className="mt-3 text-[15px] leading-relaxed text-zinc-300">
                Your privacy matters. M2a Movies (Firimu) does not require account
                registration and stores your Watch History and offline catalogue cache
                strictly in your own browser storage.
              </p>
            </div>
            <div className="border-t border-white/[0.08] pt-6">
              <h2 className="font-display text-lg font-semibold text-[#F4F4F6]">
                Local Storage &amp; Offline Cache
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                When you watch a movie or series, your last watched part or episode is
                saved locally on your device so you can resume playback later. You can clear
                this history at any time from the Home page.
              </p>
            </div>
            <div className="border-t border-white/[0.08] pt-6">
              <h2 className="font-display text-lg font-semibold text-[#F4F4F6]">
                Advertising &amp; Cookies
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                This application displays advertisements through Google AdSense. Third-party
                vendors, including Google, may use cookies to serve ads based on prior
                visits to this or other websites.
              </p>
            </div>
          </div>
        )}

        {section === 'terms' && (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-3xl font-bold tracking-tight text-[#F4F4F6]">
                Terms and Conditions
              </h1>
              <p className="mt-3 text-[15px] leading-relaxed text-zinc-300">
                By accessing and using M2a Movies (Firimu), you agree to comply with these
                Terms and Conditions and all applicable laws.
              </p>
            </div>
            <div className="border-t border-white/[0.08] pt-6">
              <h2 className="font-display text-lg font-semibold text-[#F4F4F6]">
                Service Usage
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                Content indexed on this application is provided for personal streaming and
                discovery. Automated scraping, redistribution, or unauthorized commercial
                framing of streams is prohibited.
              </p>
            </div>
            <div className="border-t border-white/[0.08] pt-6">
              <h2 className="font-display text-lg font-semibold text-[#F4F4F6]">
                Third-Party Media &amp; Advertising
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                Video streams and advertisements may be served by third-party media hosts
                and ad networks. We reserve the right to update or remove listings at any
                time without prior notice.
              </p>
            </div>
          </div>
        )}

        {section === 'about' && (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-3xl font-bold tracking-tight text-[#F4F4F6]">
                About M2a Movies (Firimu)
              </h1>
              <p className="mt-3 text-[15px] leading-relaxed text-zinc-300">
                M2a Movies (Firimu) is a fast, mobile-friendly streaming web application
                built for discovering and watching Luganda translated movies and
                multi-episode series across all top Ugandan VJs.
              </p>
            </div>
            <div className="border-t border-white/[0.08] pt-6">
              <h2 className="font-display text-lg font-semibold text-[#F4F4F6]">
                What You Can Watch
              </h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-zinc-300">
                <li>
                  Action, Adventure, Sci-Fi, Comedy, Crime, Horror, and Animation &amp;
                  Fantasy feature films.
                </li>
                <li>
                  Full Luganda translated series with sequential episode navigation.
                </li>
                <li>
                  All leading VJs including Vj Junior, Vj Emmy, Vj Mark, Vj KeVo, Vj Jingo,
                  Vj Muba, and Vj Ulio.
                </li>
                <li>
                  Instant full-catalogue search and installable Progressive Web App support.
                </li>
              </ul>
            </div>
          </div>
        )}

        {section === 'affiliate' && (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-3xl font-bold tracking-tight text-[#F4F4F6]">
                Affiliate Disclosure
              </h1>
              <p className="mt-1.5 font-mono text-xs text-zinc-400">
                Last updated: December 2026
              </p>
              <p className="mt-3 text-[15px] leading-relaxed text-zinc-300">
                To keep m2a firimu without subscriptions or paywalls, this platform
                participates in advertising networks and affiliate or sponsorship
                partnerships.
              </p>
            </div>
            <div className="border-t border-white/[0.08] pt-6">
              <h2 className="font-display text-lg font-semibold text-[#F4F4F6]">
                Sponsored Placements &amp; Ad Revenue
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                Display advertisements shown across the site (including Google AdSense
                units) and select outbound links to partner apps, tools, or sponsored
                opportunities may generate a commission or advertising revenue at zero
                extra cost to you.
              </p>
            </div>
            <div className="border-t border-white/[0.08] pt-6">
              <h2 className="font-display text-lg font-semibold text-[#F4F4F6]">
                Editorial Independence
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                Radio station listings remain independent of advertising partnerships, and
                paid or sponsored placements are clearly separated from station playback
                controls.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
