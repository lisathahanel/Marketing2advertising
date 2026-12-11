import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  Link2,
  Moon,
  Search,
  Star,
  Sun,
  X,
} from 'lucide-react';
import {
  DEFAULT_FAVORITES,
  getToolById,
  SUITES,
  SuiteId,
  ToolDefinition,
  ToolId,
  TOOLS,
} from './data/tools';
import { MENU_LINKS } from './data/menuLinks';
import {
  AppRoute,
  getToolPath,
  parseRouteLocation,
  TOOL_SEO_DETAILS,
} from './utils/seo';

import SeoHead from './components/SeoHead';
import AppMenu from './components/AppMenu';
import LegalFooterLinks from './components/LegalFooterLinks';
import { MediaTranscriberProvider } from './context/MediaTranscriberContext';

import SessionClockTool from './components/tools/SessionClockTool';
import TimezonePlannerTool from './components/tools/TimezonePlannerTool';
import MarketTickerTool from './components/tools/MarketTickerTool';
import FocusTimerTool from './components/tools/FocusTimerTool';
import CurrencyConverterTool from './components/tools/CurrencyConverterTool';
import ForexCalculatorTool from './components/tools/ForexCalculatorTool';
import LoanCompoundTool from './components/tools/LoanCompoundTool';
import MarginFeesTool from './components/tools/MarginFeesTool';
import PdfMergeSplitTool from './components/tools/PdfMergeSplitTool';
import PdfCompressRotateTool from './components/tools/PdfCompressRotateTool';
import PdfConverterTool from './components/tools/PdfConverterTool';
import PdfEditSignTool from './components/tools/PdfEditSignTool';
import PdfSecurityTool from './components/tools/PdfSecurityTool';
import MediaTranscriberTool from './components/tools/MediaTranscriberTool';
import ImageCompressorTool from './components/tools/ImageCompressorTool';
import ImageConverterPdfTool from './components/tools/ImageConverterPdfTool';
import QrBarcodeTool from './components/tools/QrBarcodeTool';
import WordCounterTool from './components/tools/WordCounterTool';
import PasswordGeneratorTool from './components/tools/PasswordGeneratorTool';
import DateCalculatorTool from './components/tools/DateCalculatorTool';
import CodeMetaTools from './components/tools/CodeMetaTools';

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

const FAVORITES_KEY = 'meridian_favorites_v1';
const THEME_KEY = 'meridian_theme_v1';

function loadInitialFavorites(): ToolId[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        const valid = parsed.filter((id): id is ToolId =>
          TOOLS.some((t) => t.id === id)
        );
        return valid.slice(0, 3);
      }
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_FAVORITES;
}

function getInitialRoute(): AppRoute {
  try {
    return parseRouteLocation(window.location.pathname, window.location.search);
  } catch {
    return { type: 'home' };
  }
}

function renderActiveTool(toolId: ToolId) {
  switch (toolId) {
    case 'session-clock':
      return <SessionClockTool />;
    case 'timezone-planner':
      return <TimezonePlannerTool />;
    case 'market-ticker':
      return <MarketTickerTool />;
    case 'focus-timer':
      return <FocusTimerTool />;
    case 'currency-converter':
      return <CurrencyConverterTool />;
    case 'forex-calculator':
      return <ForexCalculatorTool />;
    case 'loan-compound':
      return <LoanCompoundTool />;
    case 'margin-fees':
      return <MarginFeesTool />;
    case 'pdf-merge-split':
      return <PdfMergeSplitTool />;
    case 'pdf-compress-rotate':
      return <PdfCompressRotateTool />;
    case 'pdf-converter':
      return <PdfConverterTool />;
    case 'pdf-edit-sign':
      return <PdfEditSignTool />;
    case 'pdf-security':
      return <PdfSecurityTool />;
    case 'media-transcriber':
      return null; // Rendered persistently in AppShell for continuous background playback & listening
    case 'image-compressor':
      return <ImageCompressorTool />;
    case 'image-converter-pdf':
      return <ImageConverterPdfTool />;
    case 'qr-barcode':
      return <QrBarcodeTool />;
    case 'word-counter':
      return <WordCounterTool />;
    case 'password-generator':
      return <PasswordGeneratorTool />;
    case 'date-calculator':
      return <DateCalculatorTool />;
    case 'code-meta-tools':
      return <CodeMetaTools />;
  }
}

function AppShell() {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const horizontalAdRef = useRef<HTMLModElement>(null);
  const horizontalAdPushedRef = useRef(false);

  const [route, setRoute] = useState<AppRoute>(() => getInitialRoute());
  const [favorites, setFavorites] = useState<ToolId[]>(() => loadInitialFavorites());
  const [pinNotice, setPinNotice] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const ad = horizontalAdRef.current;
    if (!ad || horizontalAdPushedRef.current || ad.getAttribute('data-adsbygoogle-status')) return;

    try {
      horizontalAdPushedRef.current = true;
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch (error) {
      horizontalAdPushedRef.current = false;
      console.warn('M2A horizontal AdSense ad could not be initialized:', error);
    }
  }, []);

  // Normalize legacy ?tool=<id> or /<id> URLs to canonical /tools/<id> on initial load
  useEffect(() => {
    try {
      if (route.type === 'tool') {
        const canonicalPath = getToolPath(route.toolId);
        if (window.location.pathname !== canonicalPath || window.location.search.includes('tool=')) {
          window.history.replaceState(null, '', canonicalPath);
        }
      }
    } catch {
      // ignore history errors
    }
  }, [route]);

  // Listen to browser Back / Forward navigation
  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRouteLocation(window.location.pathname, window.location.search));
      setSearchQuery('');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
    } catch {
      // ignore
    }
  }, [favorites]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const navigateHome = useCallback((suiteFilter?: SuiteId) => {
    const targetUrl = suiteFilter ? `/?suite=${suiteFilter}` : '/';
    try {
      if (`${window.location.pathname}${window.location.search}` !== targetUrl) {
        window.history.pushState(null, '', targetUrl);
      }
    } catch {
      // ignore
    }
    setRoute(suiteFilter ? { type: 'home', suiteFilter } : { type: 'home' });
    setSearchQuery('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const navigateToTool = useCallback((tool: ToolDefinition) => {
    const targetUrl = getToolPath(tool.id);
    try {
      if (window.location.pathname !== targetUrl || window.location.search !== '') {
        window.history.pushState(null, '', targetUrl);
      }
    } catch {
      // ignore
    }
    setRoute({ type: 'tool', toolId: tool.id });
    setSearchQuery('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const homeSuiteFilter = route.type === 'home' ? route.suiteFilter : undefined;

  const activeTool = useMemo(
    () => (route.type === 'tool' ? getToolById(route.toolId) : null),
    [route]
  );

  const activeSuiteId: SuiteId = useMemo(() => {
    if (activeTool) return activeTool.suiteId;
    if (homeSuiteFilter) return homeSuiteFilter;
    return 'markets-time';
  }, [activeTool, homeSuiteFilter]);

  const toggleFavorite = (toolId: ToolId) => {
    setFavorites((prev) => {
      if (prev.includes(toolId)) {
        setPinNotice('');
        return prev.filter((id) => id !== toolId);
      }
      if (prev.length >= 3) {
        const replaced = getToolById(prev[0]).shortName;
        setPinNotice(`Max 3 pinned — replaced ${replaced}`);
        setTimeout(() => setPinNotice(''), 2500);
        return [...prev.slice(1), toolId];
      }
      setPinNotice('');
      return [...prev, toolId];
    });
  };

  const copyCanonicalUrl = async (toolId: ToolId) => {
    try {
      const shareUrl = `${window.location.origin}${getToolPath(toolId)}`;
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore
    }
  };

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return TOOLS.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.shortName.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.keywords.some((k) => k.includes(q))
    );
  }, [searchQuery]);

  const homeSuites = useMemo(() => {
    if (route.type === 'home' && route.suiteFilter) {
      return SUITES.filter((s) => s.id === route.suiteFilter);
    }
    return SUITES;
  }, [route]);

  const activeToolSuite = useMemo(
    () => (activeTool ? SUITES.find((s) => s.id === activeTool.suiteId) ?? SUITES[0] : null),
    [activeTool]
  );

  const siblingSuiteTools = useMemo(
    () => (activeTool ? TOOLS.filter((t) => t.suiteId === activeTool.suiteId) : []),
    [activeTool]
  );

  const activeToolSeo = activeTool ? TOOL_SEO_DETAILS[activeTool.id] : null;
  const isPinned = activeTool ? favorites.includes(activeTool.id) : false;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <SeoHead route={route} />

      {/* Top Bar (Strict 3-zone contract, optimized for mobile & tablet) */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 sm:gap-4 px-3 py-2.5 sm:px-6 sm:py-3">
          {/* Zone 1: Single-element Brand Wordmark */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigateHome();
            }}
            className="font-display text-[15px] sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            marketing2advertising
          </a>

          {/* Zone 2: Clean Category Suite Tabs (Desktop >= 1024px) */}
          <nav
            aria-label="Tool Suites"
            className="hidden lg:flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-1"
          >
            {SUITES.map((suite) => {
              const active =
                (route.type === 'home' && route.suiteFilter === suite.id) ||
                (route.type === 'tool' && activeTool?.suiteId === suite.id);
              return (
                <a
                  key={suite.id}
                  href={`/?suite=${suite.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigateHome(suite.id);
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-teal-800 shadow-sm dark:bg-slate-800 dark:text-teal-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {suite.label}
                </a>
              );
            })}
          </nav>

          {/* Zone 3: Theme Switch + Install & Menu Drawer */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex min-h-[38px] sm:min-h-0 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{isDark ? 'Light' : 'Dark'}</span>
            </button>
            <AppMenu
              activeSuiteId={activeSuiteId}
              onSelectSuite={(suiteId) => navigateHome(suiteId)}
            />
          </div>
        </div>

        {/* Mobile & Tablet Category Tabs Row */}
        <div className="grid grid-cols-5 gap-1 lg:hidden border-t border-slate-100 dark:border-slate-800 px-2.5 py-2">
          {SUITES.map((suite) => {
            const active =
              (route.type === 'home' && route.suiteFilter === suite.id) ||
              (route.type === 'tool' && activeTool?.suiteId === suite.id);
            return (
              <a
                key={suite.id}
                href={`/?suite=${suite.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  navigateHome(suite.id);
                }}
                className={`flex items-center justify-center min-h-[36px] rounded-md px-1.5 py-1.5 text-[11px] font-semibold text-center whitespace-nowrap truncate ${
                  active
                    ? 'bg-teal-700 text-white'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                {suite.shortLabel}
              </a>
            );
          })}
        </div>
      </header>

      {/* Main Workspace */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-4 sm:px-6 sm:py-5 space-y-5">
        {/* Top Above-the-Fold Ad Placement */}

        {/* Smart Search & Pinned Favorites Bar */}
        <section aria-label="Quick Search and Pinned Favorites" className="space-y-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            {/* Pinned Favorites (Top 3) */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Pinned ({favorites.length}/3):
              </span>
              {favorites.length === 0 ? (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Star any tool to pin it here.
                </span>
              ) : (
                favorites.map((favId) => {
                  const tool = getToolById(favId);
                  const isCurrent = activeTool?.id === favId;
                  return (
                    <a
                      key={favId}
                      href={getToolPath(tool.id)}
                      onClick={(e) => {
                        e.preventDefault();
                        navigateToTool(tool);
                      }}
                      data-testid={`pinned-tool-${favId}`}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        isCurrent
                          ? 'border-teal-700 bg-teal-50 text-teal-900 dark:border-teal-500 dark:bg-teal-950/40 dark:text-teal-200'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
                      }`}
                    >
                      <Star className="h-3 w-3 fill-amber-400 text-amber-500 shrink-0" />
                      <span>{tool.shortName}</span>
                    </a>
                  );
                })
              )}
              {pinNotice && (
                <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                  {pinNotice}
                </span>
              )}
            </div>

            {/* Smart Search / Quick-Jump Box */}
            <div className="relative w-full lg:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <label htmlFor="global-tool-search" className="sr-only">
                Search 21 free tools
              </label>
              <input
                ref={searchInputRef}
                id="global-tool-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search 21 free tools... (Press /)"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-2 pl-9 pr-8 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear tool search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Live Search Results Panel */}
          {searchQuery.trim() !== '' && (
            <div
              data-testid="search-results-panel"
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"
            >
              {searchResults.length === 0 ? (
                <p className="px-2 py-3 text-sm text-slate-500 dark:text-slate-400">
                  No matching tools found for &ldquo;{searchQuery}&rdquo;. Try &ldquo;transcribe&rdquo;, &ldquo;forex&rdquo;, &ldquo;pdf&rdquo;, or &ldquo;qr&rdquo;.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {searchResults.map((tool) => {
                    const starred = favorites.includes(tool.id);
                    const suite = SUITES.find((s) => s.id === tool.suiteId);
                    return (
                      <div
                        key={tool.id}
                        className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 p-3 hover:border-teal-600 dark:hover:border-teal-500 transition-colors"
                      >
                        <a
                          href={getToolPath(tool.id)}
                          onClick={(e) => {
                            e.preventDefault();
                            navigateToTool(tool);
                          }}
                          className="text-left flex-1 min-w-0"
                        >
                          <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
                            {suite?.label}
                          </p>
                          <p className="mt-0.5 font-display text-sm font-semibold text-slate-900 dark:text-white">
                            {tool.name}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                            {tool.description}
                          </p>
                        </a>
                        <button
                          type="button"
                          onClick={() => toggleFavorite(tool.id)}
                          aria-label={starred ? `Unpin ${tool.shortName}` : `Pin ${tool.shortName}`}
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                        >
                          <Star
                            className={`h-4 w-4 ${
                              starred ? 'fill-amber-400 text-amber-500' : 'text-slate-400'
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Horizontal 2027 AdSense unit directly below Pinned Favorites */}
        <div className="w-full overflow-hidden rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
          <ins
            ref={horizontalAdRef}
            className="adsbygoogle"
            style={{ display: 'block', width: '100%' }}
            data-ad-client="ca-pub-2269884583846743"
            data-ad-slot="2144680430"
            data-ad-format="auto"
            data-full-width-responsive="true"
          />
        </div>

        {/* Dedicated Route View: Home Directory vs. Standalone Tool Page */}
        {route.type === 'home' || !activeTool ? (
          <section aria-label="All 21 Apps Directory" className="space-y-6">
            {/* Hub Hero + Suite Filter */}
            <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
                    21 Free Tools — Each on Its Own Page
                  </h1>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    Open any market clock, calculator, PDF utility, media transcriber, or web tool in its own dedicated SEO-indexed page.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="/"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateHome();
                  }}
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    !homeSuiteFilter
                      ? 'bg-teal-700 text-white shadow-sm'
                      : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  All Suites ({TOOLS.length})
                </a>
                {SUITES.map((suite) => {
                  const selected = homeSuiteFilter === suite.id;
                  const count = TOOLS.filter((t) => t.suiteId === suite.id).length;
                  return (
                    <a
                      key={suite.id}
                      href={`/?suite=${suite.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        navigateHome(suite.id);
                      }}
                      className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                        selected
                          ? 'bg-teal-700 text-white shadow-sm'
                          : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {suite.label} ({count})
                    </a>
                  );
                })}
              </div>
            </div>

            {/* Suite Sections with Individual Page Cards */}
            <div className="space-y-8">
              {homeSuites.map((suite) => {
                const suiteItems = TOOLS.filter((t) => t.suiteId === suite.id);
                return (
                  <div key={suite.id} className="space-y-3">
                    <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between">
                      <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                        {suite.label}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {suite.description}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {suiteItems.map((tool) => {
                        const starred = favorites.includes(tool.id);
                        return (
                          <div
                            key={tool.id}
                            className="group relative flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-teal-600 dark:hover:border-teal-500 transition-colors"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <a
                                href={getToolPath(tool.id)}
                                onClick={(e) => {
                                  e.preventDefault();
                                  navigateToTool(tool);
                                }}
                                data-testid={`tool-card-${tool.id}`}
                                className="flex-1 min-w-0 focus:outline-none"
                              >
                                <span className="inline-block text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                                  Tool #{tool.number}
                                </span>
                                <h3 className="mt-0.5 font-display text-base font-bold text-slate-900 dark:text-white group-hover:text-teal-700 dark:group-hover:text-teal-300 transition-colors">
                                  {tool.name}
                                </h3>
                                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                                  {tool.description}
                                </p>
                              </a>
                              <button
                                type="button"
                                onClick={() => toggleFavorite(tool.id)}
                                aria-label={starred ? `Unpin ${tool.shortName}` : `Pin ${tool.shortName}`}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                              >
                                <Star
                                  className={`h-4 w-4 ${
                                    starred ? 'fill-amber-400 text-amber-500' : 'text-slate-400'
                                  }`}
                                />
                              </button>
                            </div>

                            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                              <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500 truncate">
                                {getToolPath(tool.id)}
                              </span>
                              <a
                                href={getToolPath(tool.id)}
                                onClick={(e) => {
                                  e.preventDefault();
                                  navigateToTool(tool);
                                }}
                                className="inline-flex items-center gap-1 font-semibold text-teal-700 dark:text-teal-400 group-hover:underline whitespace-nowrap shrink-0"
                              >
                                <span>Open App</span>
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </a>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ) : (
          <section aria-label={activeTool.name} className="space-y-5">
            {/* Breadcrumb & Back to All Apps */}
            <nav
              aria-label="Breadcrumb"
              className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3 text-xs"
            >
              <div className="flex flex-wrap items-center gap-1.5 text-slate-500 dark:text-slate-400">
                <a
                  href="/"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateHome();
                  }}
                  data-testid="back-to-hub-link"
                  className="inline-flex items-center gap-1 font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>All Apps</span>
                </a>
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                {activeToolSuite && (
                  <>
                    <a
                      href={`/?suite=${activeToolSuite.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        navigateHome(activeToolSuite.id);
                      }}
                      className="hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      {activeToolSuite.label}
                    </a>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                  </>
                )}
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {activeTool.shortName}
                </span>
              </div>

              <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                {getToolPath(activeTool.id)}
              </span>
            </nav>

            {/* Standalone Tool Header */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white text-balance">
                  {activeTool.name}
                </h1>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  {activeTool.description}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => copyCanonicalUrl(activeTool.id)}
                  data-testid="copy-tool-link-btn"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  {copiedLink ? <Check className="h-3.5 w-3.5 text-teal-600" /> : <Link2 className="h-3.5 w-3.5" />}
                  <span>{copiedLink ? 'Link Copied' : 'Share Page'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleFavorite(activeTool.id)}
                  data-testid="pin-active-tool-btn"
                  className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    isPinned
                      ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-600/50 dark:bg-amber-950/30 dark:text-amber-300'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <Star
                    className={`h-4 w-4 ${
                      isPinned ? 'fill-amber-400 text-amber-500' : 'text-slate-400'
                    }`}
                  />
                  <span>{isPinned ? 'Pinned Favorite' : 'Pin Tool'}</span>
                </button>
              </div>
            </div>

            {/* Standalone Tool Interactive Viewport */}
            <div className="pt-1">{renderActiveTool(activeTool.id)}</div>

            {/* Sibling Suite Tools Bar */}
            {activeToolSuite && (
              <div className="border-t border-slate-200 dark:border-slate-800 pt-5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    More Apps in {activeToolSuite.label}
                  </h2>
                  <a
                    href="/"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateHome();
                    }}
                    className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                  >
                    Browse All 21 Tools →
                  </a>
                </div>
                <div className="flex flex-wrap gap-2">
                  {siblingSuiteTools.map((tool) => {
                    const isCurrent = tool.id === activeTool.id;
                    return (
                      <a
                        key={tool.id}
                        href={getToolPath(tool.id)}
                        onClick={(e) => {
                          e.preventDefault();
                          navigateToTool(tool);
                        }}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          isCurrent
                            ? 'bg-teal-700 text-white'
                            : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-teal-600'
                        }`}
                      >
                        {tool.number}. {tool.shortName}
                      </a>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Dedicated On-Page SEO Highlights & FAQ */}
            {activeToolSeo && (
              <article
                aria-label={`About ${activeTool.shortName}`}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
              >
                <div className="space-y-2">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    About {activeTool.shortName}
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {activeToolSeo.seoDescription}
                  </p>
                  <ul className="grid grid-cols-1 gap-2 sm:grid-cols-3 pt-1">
                    {activeToolSeo.highlights.map((item) => (
                      <li
                        key={item}
                        className="rounded-lg bg-slate-50 dark:bg-slate-950/60 p-3 text-xs leading-relaxed text-slate-700 dark:text-slate-300"
                      >
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3">
                  <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Frequently Asked Questions
                  </h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {activeToolSeo.faqs.map((faq) => (
                      <div key={faq.q} className="space-y-1">
                        <h4 className="font-display text-xs font-bold text-slate-900 dark:text-white">
                          {faq.q}
                        </h4>
                        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                          {faq.a}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </article>
            )}
          </section>
        )}

        {/* Persistent Background Media Transcriber (full view on /tools/media-transcriber, floating dock elsewhere) */}
        <MediaTranscriberTool
          isActive={route.type === 'tool' && route.toolId === 'media-transcriber'}
          onOpenFull={() => navigateToTool(getToolById('media-transcriber'))}
        />
      </main>

      {/* Clean Footer with External Directory, Legal Modals & Copyright */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 py-5">
        <div className="mx-auto max-w-6xl space-y-3 px-3 sm:px-6 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            {MENU_LINKS.map((item) => (
              <a
                key={item.id}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-slate-600 hover:text-teal-700 dark:text-slate-400 dark:hover:text-teal-300 transition-colors"
              >
                {item.label}
              </a>
            ))}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <LegalFooterLinks />
            <span>© 2026 marketing2advertising. All rights reserved.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <MediaTranscriberProvider>
      <AppShell />
    </MediaTranscriberProvider>
  );
}
