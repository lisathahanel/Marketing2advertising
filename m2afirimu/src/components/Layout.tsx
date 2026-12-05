import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Menu, Search, X } from 'lucide-react';
import { prefetchJson } from '../lib/apiCache';
import { PWAInstallButton } from './PWAInstallButton';

interface LayoutProps {
  children: React.ReactNode;
}

const NAV_LINKS = [
  { to: '/', label: 'Home', end: true, api: '/api/home' },
  { to: '/movies', label: 'Movies', end: false, api: '/api/movies?page=1&limit=36&sort=new' },
  { to: '/series', label: 'Series', end: false, api: '/api/series?page=1&limit=36&sort=new' },
  { to: '/vjs', label: 'VJs', end: false, api: '/api/vjs' },
  { to: '/watchlist', label: 'Watchlist', end: false, api: '' },
];

export function Layout({ children }: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();

  return (
    <div className="flex min-h-screen flex-col bg-[#08090C] text-[#F4F4F6]">
      {/* Strictly 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#08090C]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1380px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <Link
            to="/"
            onMouseEnter={() => prefetchJson('/api/home')}
            className="whitespace-nowrap shrink-0 font-display text-lg font-bold tracking-tight text-[#F4F4F6] transition-colors hover:text-amber-400"
          >
            M2A FIRIMU
          </Link>

          {/* Zone 2: Clean single-line text nav links */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {NAV_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                onMouseEnter={() => {
                  if (link.api) prefetchJson(link.api);
                }}
                onFocus={() => {
                  if (link.api) prefetchJson(link.api);
                }}
                className={({ isActive }) =>
                  `whitespace-nowrap shrink-0 py-1 transition-colors ${
                    isActive
                      ? 'text-amber-400 underline decoration-amber-400 underline-offset-8'
                      : 'text-zinc-300 hover:text-[#F4F4F6] hover:underline hover:decoration-white/30 hover:underline-offset-8'
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>

          {/* Zone 3: Primary Actions + mobile menu toggle */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <PWAInstallButton variant="header" />

            <button
              type="button"
              onClick={() => navigate('/search')}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-amber-400 px-3 sm:px-4 text-xs font-semibold text-[#08090C] transition-colors hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 whitespace-nowrap shrink-0"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Search</span>
            </button>

            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 text-zinc-200 transition-colors hover:bg-white/[0.06] md:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile Navigation"
            className="border-t border-white/[0.08] bg-[#0D0F15] px-4 py-3 md:hidden"
          >
            <div className="flex flex-col gap-1">
              {NAV_LINKS.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.end}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-amber-400/10 text-amber-400'
                        : 'text-zinc-300 hover:bg-white/[0.05] hover:text-white'
                    }`
                  }
                >
                  {link.label}
                </NavLink>
              ))}
              <PWAInstallButton variant="mobile" onAction={() => setMobileMenuOpen(false)} />
            </div>
          </nav>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-white/[0.08] bg-[#0A0B0F] pt-12 pb-10">
        <div className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-8">
          {/* Top Brand & Quick Nav Bar */}
          <div className="flex flex-col items-start justify-between gap-4 border-b border-white/[0.08] pb-8 sm:flex-row sm:items-center">
            <div>
              <Link
                to="/"
                className="font-display text-lg font-bold tracking-tight text-[#F4F4F6] hover:text-amber-400 transition-colors"
              >
                M2A FIRIMU
              </Link>
              <p className="mt-1 text-xs text-zinc-400">
                M2a Movies (Firimu) — Luganda translated movies, series, and Video Jockey collections.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-zinc-300">
              <Link to="/movies" className="hover:text-amber-400 transition-colors">
                Movies
              </Link>
              <Link to="/series" className="hover:text-amber-400 transition-colors">
                Series
              </Link>
              <Link to="/vjs" className="hover:text-amber-400 transition-colors">
                VJs
              </Link>
              <Link to="/search" className="hover:text-amber-400 transition-colors">
                Search
              </Link>
              <Link to="/watchlist" className="hover:text-amber-400 transition-colors">
                Watchlist
              </Link>
              <PWAInstallButton variant="footer" />
            </div>
          </div>

          {/* 5 Editorial & Legal Footer Sections */}
          <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
            {/* About M2a Movies (Firimu) */}
            <section className="space-y-3">
              <h2 className="font-display text-sm font-bold text-[#F4F4F6]">
                <Link to="/about" className="hover:text-amber-400 transition-colors">
                  About M2a Movies (Firimu)
                </Link>
              </h2>
              <p className="text-xs leading-relaxed text-zinc-400">
                M2a Movies (Firimu) is a fast, mobile-friendly streaming web application
                built for discovering and watching Luganda translated movies and
                multi-episode series across all top Ugandan VJs.
              </p>
              <div className="pt-1">
                <h3 className="text-xs font-semibold text-zinc-200">What You Can Watch</h3>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-zinc-400">
                  <li>
                    Action, Adventure, Sci-Fi, Comedy, Crime, Horror, and Animation &amp;
                    Fantasy feature films.
                  </li>
                  <li>
                    Full Luganda translated series with sequential episode navigation.
                  </li>
                  <li>
                    All leading VJs including Vj Junior, Vj Emmy, Vj Mark, Vj KeVo, Vj
                    Jingo, Vj Muba, and Vj Ulio.
                  </li>
                  <li>
                    Instant full-catalogue search and installable Progressive Web App
                    support.
                  </li>
                </ul>
              </div>
            </section>

            {/* Contact Us */}
            <section className="space-y-3">
              <h2 className="font-display text-sm font-bold text-[#F4F4F6]">
                <Link to="/contact" className="hover:text-amber-400 transition-colors">
                  Contact Us
                </Link>
              </h2>
              <p className="text-xs leading-relaxed text-zinc-400">
                We welcome feedback, broken stream reports, and general inquiries regarding
                M2a Movies (Firimu).
              </p>
              <div className="pt-1">
                <h3 className="text-xs font-semibold text-zinc-200">Reaching Support</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                  For general inquiries, takedown notices, or technical assistance, reach our
                  editorial team at{' '}
                  <a
                    href="mailto:m2a@marketing2advertising.com"
                    className="font-medium text-amber-400 hover:underline break-all"
                  >
                    m2a@marketing2advertising.com
                  </a>
                  .
                </p>
              </div>
            </section>

            {/* Privacy Policy */}
            <section className="space-y-3">
              <h2 className="font-display text-sm font-bold text-[#F4F4F6]">
                <Link to="/privacy" className="hover:text-amber-400 transition-colors">
                  Privacy Policy
                </Link>
              </h2>
              <p className="text-xs leading-relaxed text-zinc-400">
                Your privacy matters. M2a Movies (Firimu) does not require account
                registration and stores your Watch History and offline catalogue cache
                strictly in your own browser storage.
              </p>
              <div className="pt-1">
                <h3 className="text-xs font-semibold text-zinc-200">
                  Local Storage &amp; Offline Cache
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                  When you watch a movie or series, your last watched part or episode is
                  saved locally on your device so you can resume playback later. You can
                  clear this history at any time from the Home page.
                </p>
              </div>
              <div className="pt-1">
                <h3 className="text-xs font-semibold text-zinc-200">
                  Advertising &amp; Cookies
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                  This application displays advertisements through Google AdSense.
                  Third-party vendors, including Google, may use cookies to serve ads based
                  on prior visits to this or other websites.
                </p>
              </div>
            </section>

            {/* Terms and Conditions */}
            <section className="space-y-3">
              <h2 className="font-display text-sm font-bold text-[#F4F4F6]">
                <Link to="/terms" className="hover:text-amber-400 transition-colors">
                  Terms and Conditions
                </Link>
              </h2>
              <p className="text-xs leading-relaxed text-zinc-400">
                By accessing and using M2a Movies (Firimu), you agree to comply with these
                Terms and Conditions and all applicable laws.
              </p>
              <div className="pt-1">
                <h3 className="text-xs font-semibold text-zinc-200">Service Usage</h3>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                  Content indexed on this application is provided for personal streaming and
                  discovery. Automated scraping, redistribution, or unauthorized commercial
                  framing of streams is prohibited.
                </p>
              </div>
              <div className="pt-1">
                <h3 className="text-xs font-semibold text-zinc-200">
                  Third-Party Media &amp; Advertising
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                  Video streams and advertisements may be served by third-party media hosts
                  and ad networks. We reserve the right to update or remove listings at any
                  time without prior notice.
                </p>
              </div>
            </section>

            {/* Affiliate Disclosure */}
            <section className="space-y-3 lg:col-span-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-[#F4F4F6]">
                  <Link
                    to="/affiliate-disclosure"
                    className="hover:text-amber-400 transition-colors"
                  >
                    Affiliate Disclosure
                  </Link>
                </h2>
                <span className="font-mono text-[11px] text-zinc-500">
                  Last updated: December 2026
                </span>
              </div>
              <p className="text-xs leading-relaxed text-zinc-400">
                To keep m2a firimu without subscriptions or paywalls, this platform
                participates in advertising networks and affiliate or sponsorship
                partnerships.
              </p>
              <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
                <div>
                  <h3 className="text-xs font-semibold text-zinc-200">
                    Sponsored Placements &amp; Ad Revenue
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                    Display advertisements shown across the site (including Google AdSense
                    units) and select outbound links to partner apps, tools, or sponsored
                    opportunities may generate a commission or advertising revenue at zero
                    extra cost to you.
                  </p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-zinc-200">
                    Editorial Independence
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                    Radio station listings remain independent of advertising partnerships,
                    and paid or sponsored placements are clearly separated from station
                    playback controls.
                  </p>
                </div>
              </div>
            </section>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.08] pt-6 text-xs text-zinc-500">
            <p>© {new Date().getFullYear()} M2a Movies (Firimu). All rights reserved.</p>
            <div className="flex flex-wrap items-center gap-4">
              <Link to="/contact" className="hover:text-zinc-300 transition-colors">
                Contact Us
              </Link>
              <Link to="/privacy" className="hover:text-zinc-300 transition-colors">
                Privacy Policy
              </Link>
              <Link to="/terms" className="hover:text-zinc-300 transition-colors">
                Terms and Conditions
              </Link>
              <Link to="/about" className="hover:text-zinc-300 transition-colors">
                About
              </Link>
              <Link
                to="/affiliate-disclosure"
                className="hover:text-zinc-300 transition-colors"
              >
                Affiliate Disclosure
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
