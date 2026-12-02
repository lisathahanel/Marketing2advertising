import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  DownloadCloud,
  Globe,
  Grid,
  History,
  Languages,
  LayoutGrid,
  List,
  Maximize2,
  Menu,
  PictureInPicture2,
  Search,
  Shuffle,
  Sparkles,
  Star,
  TrendingUp,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdSenseBanner } from './components/AdSenseBanner';
import { ChannelCard } from './components/ChannelCard';
import { formatGlyphLabel } from './components/ChannelGlyph';
import { ChannelRow } from './components/ChannelRow';
import { LegalModal, type LegalTab } from './components/LegalModal';
import { MultiviewWall } from './components/MultiviewWall';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OfflineLibraryView } from './components/OfflineLibraryView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { TvGuideView } from './components/TvGuideView';
import { VideoPlayer } from './components/VideoPlayer';
import { listOfflineRecordings, type OfflineRecordingMeta } from './lib/offlineDvr';
import type {
  BootstrapData,
  ChannelDetail,
  ChannelListResponse,
  ChannelSummary,
  CountryRegion,
  PopularChannelItem,
} from './types';

type ActiveFilter =
  | { type: 'collection'; value: 'home' | 'all' | 'trending' | 'new' | 'favorites' | 'recent' }
  | { type: 'category'; value: string; label: string }
  | { type: 'country'; value: string; label: string }
  | { type: 'language'; value: string; label: string }
  | { type: 'search'; value: string };

const FAVORITES_KEY = 'm2a_favorites_v1';
const RECENT_KEY = 'm2a_recent_v1';
const BOOTSTRAP_CACHE_KEY = 'm2a_bootstrap_cache_v1';

const BOUQUET_TABS: Array<{ id: string; label: string; category?: string; collection?: 'home' | 'all' }> = [
  { id: 'home', label: 'Regions', collection: 'home' },
  { id: 'all', label: 'All Channels', collection: 'all' },
  { id: 'news', label: 'News', category: 'news' },
  { id: 'sports', label: 'Sports', category: 'sports' },
  { id: 'movies', label: 'Movies', category: 'movies' },
  { id: 'series', label: 'Series', category: 'series' },
  { id: 'kids', label: 'Kids', category: 'kids' },
  { id: 'music', label: 'Music', category: 'music' },
  { id: 'documentary', label: 'Documentary', category: 'documentary' },
  { id: 'entertainment', label: 'Entertainment', category: 'entertainment' },
];

async function readApiJson<T>(response: Response): Promise<T> {
  const contentType = response.headers.get('content-type') || '';
  const body = await response.text();
  if (!contentType.toLowerCase().includes('application/json')) {
    const preview = body.replace(/\s+/g, ' ').slice(0, 180);
    throw new Error(`TV API returned non-JSON content (HTTP ${response.status}). ${preview || 'Check the API worker route.'}`);
  }
  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    throw new Error(`TV API returned invalid JSON (HTTP ${response.status}).`);
  }
  if (!response.ok) {
    const detail = payload && typeof payload === 'object'
      ? String((payload as { detail?: string; error?: string }).detail || (payload as { error?: string }).error || '')
      : '';
    throw new Error(detail || `TV API request failed (HTTP ${response.status}).`);
  }
  return payload as T;
}

function loadStoredChannels(key: string): ChannelSummary[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const POPULAR_BOUQUETS: Array<'All' | PopularChannelItem['bouquet']> = [
  'All',
  'Sports',
  'Movies',
  'Series',
  'Kids',
  'Music',
  'Documentary',
  'Entertainment',
];

function upsertMeta(attribute: 'name' | 'property', key: string, content: string): void {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.content = content;
}

function upsertCanonical(url: string): void {
  let element = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!element) {
    element = document.createElement('link');
    element.rel = 'canonical';
    document.head.appendChild(element);
  }
  element.href = url;
}

export default function App() {
  const [bootstrap, setBootstrap] = useState<BootstrapData | null>(null);
  const [bootstrapLoading, setBootstrapLoading] = useState(true);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);

  const [filter, setFilter] = useState<ActiveFilter>({ type: 'collection', value: 'home' });
  const [selectedRegionSlug, setSelectedRegionSlug] = useState<string | null>(null);
  const [regionCountrySearch, setRegionCountrySearch] = useState('');
  const [regionSort, setRegionSort] = useState<'popular' | 'alpha'>('popular');
  const [localGenreFilter, setLocalGenreFilter] = useState<string>('all');
  const [popularBouquet, setPopularBouquet] = useState<'All' | PopularChannelItem['bouquet']>('All');
  const [playerDockedOnHome, setPlayerDockedOnHome] = useState(false);

  const [page, setPage] = useState(1);
  const [directoryData, setDirectoryData] = useState<ChannelListResponse | null>(null);
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [directoryError, setDirectoryError] = useState<string | null>(null);
  const [directoryRetry, setDirectoryRetry] = useState(0);

  const [searchInput, setSearchInput] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [stageMode, setStageMode] = useState<'single' | 'guide' | 'multiview' | 'countries' | 'offline'>('single');
  const [isTheater, setIsTheater] = useState(false);
  const [pipPinned, setPipPinned] = useState(false);
  const [pipDismissed, setPipDismissed] = useState(false);
  const [autoPip, setAutoPip] = useState(true);
  const [scrolledPastStage, setScrolledPastStage] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalTab | null>(null);
  const [offlineRecordings, setOfflineRecordings] = useState<OfflineRecordingMeta[]>([]);

  const [openGroups, setOpenGroups] = useState<{
    categories: boolean;
    countries: boolean;
    languages: boolean;
  }>({
    categories: true,
    countries: false,
    languages: false,
  });

  const [activeChannel, setActiveChannel] = useState<ChannelSummary | null>(null);
  const [channelDetail, setChannelDetail] = useState<ChannelDetail | null>(null);
  useEffect(() => {
    const channel = activeChannel;
    const detail = channelDetail?.slug === channel?.slug ? channelDetail : null;
    const baseUrl = 'https://marketing2advertising.com';
    const homeTitle = 'm2a — Live TV & Global Broadcasts';
    const homeDescription = 'Watch thousands of live television channels from around the world on m2a.';

    if (!channel) {
      // Keep the channel-specific metadata already rendered into this route's HTML
      // until the client-side channel directory has resolved the selected channel.
      const routeSlug = window.location.pathname.startsWith('/tv/') ? window.location.pathname.slice(4).split('/')[0] : '';
      if (routeSlug && /^[a-z0-9-]+$/.test(routeSlug)) return;

      document.title = homeTitle;
      upsertMeta('name', 'description', homeDescription);
      upsertMeta('property', 'og:title', homeTitle);
      upsertMeta('property', 'og:description', homeDescription);
      upsertMeta('property', 'og:url', `${baseUrl}/tv/`);
      upsertMeta('name', 'twitter:title', homeTitle);
      upsertMeta('name', 'twitter:description', homeDescription);
      upsertCanonical(`${baseUrl}/tv/`);
      const oldSchema = document.getElementById('m2a-channel-seo-schema');
      oldSchema?.remove();
      return;
    }

    const channelName = detail?.name || channel.name;
    const countryName = detail?.countryName || channel.countryName || '';
    const locationText = countryName ? ` in ${countryName}` : '';
    const title = `Watch ${channelName} Live Online${countryName ? ` – ${countryName}` : ''} | M2A TV`;
    const description = `Watch ${channelName}${locationText} live online on M2A TV. Find channel information and access its live television broadcast when available, alongside thousands of channels from around the world.`;
    const canonical = `${baseUrl}/tv/${channel.slug}`;

    document.title = title;
    upsertMeta('name', 'description', description);
    upsertMeta('name', 'robots', 'index,follow,max-image-preview:large');
    upsertMeta('name', 'keywords', [channelName, `${channelName} live`, 'watch live TV online', countryName, 'M2A TV'].filter(Boolean).join(', '));
    upsertMeta('property', 'og:type', 'website');
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', description);
    upsertMeta('property', 'og:url', canonical);
    upsertMeta('property', 'og:site_name', 'M2A TV');
    upsertMeta('name', 'twitter:card', 'summary');
    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', description);
    upsertCanonical(canonical);

    let schema = document.getElementById('m2a-channel-seo-schema') as HTMLScriptElement | null;
    if (!schema) {
      schema = document.createElement('script');
      schema.id = 'm2a-channel-seo-schema';
      schema.type = 'application/ld+json';
      document.head.appendChild(schema);
    }
    schema.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: title,
      description,
      url: canonical,
      isPartOf: {
        '@type': 'WebSite',
        name: 'M2A TV',
        url: `${baseUrl}/tv/`,
      },
      mainEntity: {
        '@type': 'TelevisionChannel',
        name: channelName,
        description,
        url: canonical,
        ...(countryName ? { areaServed: { '@type': 'Country', name: countryName } } : {}),
      },
      publisher: {
        '@type': 'Organization',
        name: 'Marketing2Advertising',
        url: baseUrl,
      },
    });
  }, [activeChannel, channelDetail]);

  const [streamLoading, setStreamLoading] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);

  const [favorites, setFavorites] = useState<ChannelSummary[]>(() => loadStoredChannels(FAVORITES_KEY));
  const [recent, setRecent] = useState<ChannelSummary[]>(() => loadStoredChannels(RECENT_KEY));
  const [wallChannels, setWallChannels] = useState<ChannelSummary[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const refreshOfflineRecordings = useCallback(() => {
    void listOfflineRecordings().then(setOfflineRecordings);
  }, []);

  useEffect(() => {
    refreshOfflineRecordings();
  }, [refreshOfflineRecordings]);

  const directoryRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const stageAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const interval = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(interval);
  }, []);

  const favoriteSet = useMemo(() => new Set(favorites.map((f) => f.slug)), [favorites]);

  const persistFavorites = (next: ChannelSummary[]) => {
    setFavorites(next);
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const pushRecent = (ch: ChannelSummary) => {
    setRecent((prev) => {
      const next = [ch, ...prev.filter((item) => item.slug !== ch.slug)].slice(0, 36);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const toggleFavorite = useCallback(
    (ch: ChannelSummary) => {
      const exists = favorites.some((f) => f.slug === ch.slug);
      const next = exists
        ? favorites.filter((f) => f.slug !== ch.slug)
        : [ch, ...favorites];
      persistFavorites(next);
    },
    [favorites]
  );

  const tuneChannel = useCallback(async (ch: ChannelSummary, scrollToPlayer = false, dockHome = true) => {
    setStageMode('single');
    if (dockHome) setPlayerDockedOnHome(true);
    setActiveChannel(ch);
    setStreamLoading(true);
    setStreamError(null);
    setPipDismissed(false);
    pushRecent(ch);

    if (scrollToPlayer) {
      setPipPinned(false);
      requestAnimationFrame(() => {
        stageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }

    try {
      const url = new URL(window.location.href);
      url.pathname = `/tv/${ch.slug}`;
      url.search = '';
      url.hash = '';
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore
    }

    try {
      const res = await fetch(`/api/m2a/channels/${encodeURIComponent(ch.slug)}`, { headers: { Accept: 'application/json' }, cache: 'no-store' });
      const data = await readApiJson<ChannelDetail & { error?: string }>(res);
      if (!res.ok) {
        throw new Error(data.error || 'Could not load broadcast streams.');
      }
      setChannelDetail(data);
    } catch (err) {
      setChannelDetail(null);
      setStreamError(err instanceof Error ? err.message : 'Unable to tune channel.');
    } finally {
      setStreamLoading(false);
    }
  }, []);

  const handleRandomChannel = useCallback(async () => {
    setStageMode('single');
    setPlayerDockedOnHome(true);
    setStreamLoading(true);
    setStreamError(null);
    try {
      const res = await fetch('/api/m2a/random', { headers: { Accept: 'application/json' }, cache: 'no-store' });
      const data = await readApiJson<ChannelDetail & { error?: string }>(res);
      if (!res.ok) throw new Error(data.error || 'Could not find a live channel.');
      const summary: ChannelSummary = {
        slug: data.slug,
        name: data.name,
        glyph: data.glyph,
        countryCode: data.countryCode,
        countryName: data.countryName ?? undefined,
      };
      setActiveChannel(summary);
      setChannelDetail(data);
      pushRecent(summary);
    } catch (err) {
      setStreamError(err instanceof Error ? err.message : 'Failed to load random channel.');
    } finally {
      setStreamLoading(false);
    }
  }, []);

  const handleAddToWall = useCallback((ch: ChannelSummary) => {
    setWallChannels((prev) => {
      if (prev.some((item) => item.slug === ch.slug)) return prev;
      if (prev.length >= 4) return [...prev.slice(1), ch];
      return [...prev, ch];
    });
    setStageMode('multiview');
  }, []);

  // Scroll-aware Auto-PiP on desktop/tablet when scrolling down past the main broadcast stage
  useEffect(() => {
    if (stageMode !== 'single' || !autoPip) {
      setScrolledPastStage(false);
      return;
    }
    const target = stageAnchorRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const isWide = window.matchMedia('(min-width: 640px)').matches;
        if (!isWide) {
          setScrolledPastStage(false);
          return;
        }
        const past = !entry.isIntersecting && entry.boundingClientRect.bottom < 80;
        setScrolledPastStage(past);
        if (!past) {
          setPipDismissed(false);
        }
      },
      { threshold: [0, 0.15] }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [stageMode, autoPip]);

  const isHomeStep =
    stageMode === 'single' && filter.type === 'collection' && filter.value === 'home';

  const effectivePip = Boolean(
    activeChannel &&
      stageMode !== 'multiview' &&
      !pipDismissed &&
      (pipPinned ||
        stageMode !== 'single' ||
        (isHomeStep && !playerDockedOnHome) ||
        (autoPip && scrolledPastStage))
  );

  const handleExpandFromPip = useCallback(() => {
    setPipPinned(false);
    setPipDismissed(false);
    setStageMode('single');
    setPlayerDockedOnHome(true);
    requestAnimationFrame(() => {
      stageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    setBootstrapLoading(true);
    fetch('/api/m2a/bootstrap', { headers: { Accept: 'application/json' }, cache: 'no-store' })
      .then((r) => readApiJson<BootstrapData>(r))
      .then((data: BootstrapData) => {
        if (cancelled) return;
        setBootstrap(data);
        setBootstrapError(null);
        try {
          localStorage.setItem(BOOTSTRAP_CACHE_KEY, JSON.stringify(data));
        } catch {
          // ignore storage quota
        }

        const params = new URLSearchParams(window.location.search);
        const rawPath = window.location.pathname.replace(/^\/tv(?=\/|$)/, '').replace(/^\/+|\/+$/g, '');
        const querySlug = params.get('channel');

        const findKnownChannel = (slug: string): ChannelSummary =>
          [...data.featured, ...data.trending, ...data.onNow, ...(data.popularNow ?? [])].find(
            (c) => c.slug === slug
          ) || {
            slug,
            name: slug.replace(/-/g, ' '),
            glyph: 'tv',
            countryCode: '',
          };

        if (querySlug && /^[a-z0-9-]+$/.test(querySlug)) {
          void tuneChannel(findKnownChannel(querySlug));
        } else if (rawPath === 'countries') {
          setStageMode('countries');
        } else if (rawPath === 'guide') {
          setStageMode('guide');
        } else if (rawPath === 'offline') {
          setStageMode('offline');
        } else if (rawPath === 'categories') {
          setFilter({ type: 'collection', value: 'all' });
        } else if (rawPath.startsWith('country/')) {
          const slug = rawPath.slice('country/'.length);
          if (/^[a-z0-9-]+$/.test(slug)) {
            const match = data.regions.flatMap((r) => r.countries).find((c) => c.slug === slug);
            setFilter({ type: 'country', value: slug, label: match ? `${match.flag} ${match.name}` : slug });
          }
        } else if (rawPath.startsWith('category/')) {
          const slug = rawPath.slice('category/'.length);
          if (/^[a-z0-9-]+$/.test(slug)) {
            const match = data.categories.find((c) => c.slug === slug);
            setFilter({ type: 'category', value: slug, label: match ? match.name : slug });
          }
        } else if (rawPath.startsWith('language/')) {
          const slug = rawPath.slice('language/'.length);
          if (/^[a-z0-9-]+$/.test(slug)) {
            const match = data.languages.find((l) => l.slug === slug);
            setFilter({ type: 'language', value: slug, label: match ? match.name : slug });
          }
        } else if (rawPath && /^[a-z0-9-]+$/.test(rawPath)) {
          void tuneChannel(findKnownChannel(rawPath));
        }
      })
      .catch((err) => {
        if (cancelled) return;
        try {
          const cachedRaw = localStorage.getItem(BOOTSTRAP_CACHE_KEY);
          if (cachedRaw) {
            const cachedData = JSON.parse(cachedRaw) as BootstrapData;
            if (
              !Array.isArray(cachedData.featured) ||
              cachedData.featured.length === 0 ||
              !Array.isArray(cachedData.regions) ||
              cachedData.regions.length === 0 ||
              !Array.isArray(cachedData.categories)
            ) {
              throw new Error('Saved TV catalogue is incomplete');
            }
            setBootstrap(cachedData);
            setBootstrapError('Live TV catalogue is temporarily unavailable. Showing your last saved catalogue.');
            return;
          }
        } catch {
          // ignore
        }
        setBootstrapError(err instanceof Error ? err.message : 'Connection failed');
      })
      .finally(() => {
        if (!cancelled) setBootstrapLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [tuneChannel]);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed.length === 0) {
      if (filter.type === 'search') {
        setFilter({ type: 'collection', value: 'home' });
        setPage(1);
      }
      return;
    }
    if (trimmed.length < 2) return;
    const timer = setTimeout(() => {
      setFilter({ type: 'search', value: trimmed });
      setPage(1);
    }, 280);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (filter.type === 'collection' && filter.value === 'home') {
      setDirectoryData(null);
      setDirectoryLoading(false);
      return;
    }

    if (filter.type === 'collection' && (filter.value === 'favorites' || filter.value === 'recent')) {
      const list = filter.value === 'favorites' ? favorites : recent;
      setDirectoryData({
        channels: list,
        page: 1,
        totalPages: 1,
        total: list.length,
        label: filter.value === 'favorites' ? 'My List' : 'Recently Watched',
      });
      setDirectoryLoading(false);
      return;
    }

    let cancelled = false;
    setDirectoryLoading(true);
    setDirectoryError(null);
    const params = new URLSearchParams();
    params.set('page', String(page));

    if (filter.type === 'search') params.set('q', filter.value);
    else if (filter.type === 'category') params.set('category', filter.value);
    else if (filter.type === 'country') params.set('country', filter.value);
    else if (filter.type === 'language') params.set('language', filter.value);
    else params.set('collection', filter.value);

    fetch(`/api/m2a/channels?${params.toString()}`, { headers: { Accept: 'application/json' }, cache: 'no-store' })
      .then((r) => readApiJson<ChannelListResponse>(r))
      .then((data: ChannelListResponse) => {
        if (!cancelled) setDirectoryData(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setDirectoryError(err instanceof Error ? err.message : 'Unable to load the channel directory.');
          setDirectoryData(null);
        }
      })
      .finally(() => {
        if (!cancelled) setDirectoryLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [filter, page, favorites, recent, directoryRetry]);

  const countryToRegionMap = useMemo(() => {
    const map = new Map<string, CountryRegion>();
    for (const region of bootstrap?.regions ?? []) {
      for (const cnt of region.countries) {
        map.set(cnt.slug, region);
      }
    }
    return map;
  }, [bootstrap]);

  const applyFilter = (next: ActiveFilter, explicitRegionSlug?: string | null) => {
    setFilter(next);
    setPage(1);
    setLocalGenreFilter('all');
    setStageMode('single');
    setMobileSidebarOpen(false);

    if (next.type === 'collection' && next.value === 'home') {
      setPlayerDockedOnHome(false);
      if (explicitRegionSlug !== undefined) {
        setSelectedRegionSlug(explicitRegionSlug);
      }
    } else if (next.type === 'country') {
      const parent = explicitRegionSlug ?? countryToRegionMap.get(next.value)?.slug ?? null;
      setSelectedRegionSlug(parent);
    } else {
      setSelectedRegionSlug(null);
    }

    if (next.type !== 'search') {
      setSearchInput('');
    }
  };

  const goToRegionsHome = () => {
    setRegionCountrySearch('');
    applyFilter({ type: 'collection', value: 'home' }, null);
  };

  const selectRegion = (regionSlug: string) => {
    setRegionCountrySearch('');
    applyFilter({ type: 'collection', value: 'home' }, regionSlug);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const selectCountry = (countrySlug: string, name: string, flag: string, regionSlug?: string) => {
    setRegionCountrySearch('');
    applyFilter(
      {
        type: 'country',
        value: countrySlug,
        label: `${flag} ${name}`,
      },
      regionSlug
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeRegion = useMemo(() => {
    if (!bootstrap) return null;
    if (selectedRegionSlug) {
      return bootstrap.regions.find((r) => r.slug === selectedRegionSlug) ?? null;
    }
    if (filter.type === 'country') {
      return countryToRegionMap.get(filter.value) ?? null;
    }
    return null;
  }, [bootstrap, selectedRegionSlug, filter, countryToRegionMap]);

  const allCountriesList = useMemo(() => {
    const seen = new Map<string, { slug: string; name: string; flag: string; count: number; region: CountryRegion }>();
    for (const region of bootstrap?.regions ?? []) {
      for (const cnt of region.countries) {
        if (!seen.has(cnt.slug)) {
          seen.set(cnt.slug, { ...cnt, region });
        }
      }
    }
    return Array.from(seen.values());
  }, [bootstrap]);

  const homeCountryMatches = useMemo(() => {
    const q = regionCountrySearch.trim().toLowerCase();
    if (!q || activeRegion) return [];
    return allCountriesList
      .filter((c) => c.name.toLowerCase().includes(q))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);
  }, [regionCountrySearch, activeRegion, allCountriesList]);

  const regionCountriesFiltered = useMemo(() => {
    if (!activeRegion) return [];
    const q = regionCountrySearch.trim().toLowerCase();
    const list = q
      ? activeRegion.countries.filter((c) => c.name.toLowerCase().includes(q))
      : [...activeRegion.countries];
    return list.sort((a, b) =>
      regionSort === 'popular' ? b.count - a.count : a.name.localeCompare(b.name)
    );
  }, [activeRegion, regionCountrySearch, regionSort]);

  const availableLocalGenres = useMemo(() => {
    const channels = directoryData?.channels ?? [];
    if (channels.length === 0) return [];
    const counts = new Map<string, number>();
    for (const ch of channels) {
      const g = ch.glyph || 'tv';
      counts.set(g, (counts.get(g) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([glyph, count]) => ({ glyph, label: formatGlyphLabel(glyph), count }))
      .sort((a, b) => b.count - a.count);
  }, [directoryData]);

  const displayedDirectoryChannels = useMemo(() => {
    const channels = directoryData?.channels ?? [];
    if (localGenreFilter === 'all') return channels;
    return channels.filter((ch) => (ch.glyph || 'tv') === localGenreFilter);
  }, [directoryData, localGenreFilter]);

  const onNowBySlug = useMemo(() => {
    return new Map((bootstrap?.onNow ?? []).map((entry) => [entry.slug, entry]));
  }, [bootstrap]);

  const queueChannels = useMemo(() => {
    if (!bootstrap) return [];
    const merged: ChannelSummary[] = [];
    const seen = new Set<string>();
    for (const ch of [...(bootstrap.popularNow ?? []), ...bootstrap.onNow, ...bootstrap.trending]) {
      if (seen.has(ch.slug)) continue;
      seen.add(ch.slug);
      merged.push(ch);
      if (merged.length >= 60) break;
    }
    return merged;
  }, [bootstrap]);

  const filteredPopularNow = useMemo(() => {
    const list = bootstrap?.popularNow ?? [];
    if (popularBouquet === 'All') return list;
    return list.filter((item) => item.bouquet === popularBouquet);
  }, [bootstrap, popularBouquet]);

  const surfPool = useMemo(() => {
    const dirList = directoryData?.channels ?? [];
    if (dirList.length > 0) return dirList;
    return queueChannels;
  }, [directoryData, queueChannels]);

  const activeChannelNumber = useMemo(() => {
    if (!activeChannel) return null;
    const idxInDir = (directoryData?.channels ?? []).findIndex((c) => c.slug === activeChannel.slug);
    if (idxInDir !== -1) {
      return 101 + (page - 1) * 60 + idxInDir;
    }
    const idxInQueue = queueChannels.findIndex((c) => c.slug === activeChannel.slug);
    if (idxInQueue !== -1) return 101 + idxInQueue;
    return 100;
  }, [activeChannel, directoryData, page, queueChannels]);

  const handleStepChannel = useCallback(
    (delta: number) => {
      if (surfPool.length === 0) {
        void handleRandomChannel();
        return;
      }
      const idx = activeChannel
        ? surfPool.findIndex((c) => c.slug === activeChannel.slug)
        : -1;
      const nextIdx =
        idx === -1
          ? 0
          : (idx + delta + surfPool.length) % surfPool.length;
      void tuneChannel(surfPool[nextIdx]);
    },
    [surfPool, activeChannel, tuneChannel, handleRandomChannel]
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#050B16] text-white">
      {/* Top Bar Contract: 1-row, 3-zone DStv Broadcast Header */}
      <header className="sticky top-0 z-30 h-14 border-b border-[#152745] bg-[#060E1D]/95 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-[1600px] items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Brand Wordmark */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen((v) => !v)}
              aria-label="Toggle channel menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#9BB2D1] hover:bg-white/[0.06]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                goToRegionsHome();
              }}
              className="font-display text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0"
            >
              m2a
            </a>
          </div>

          {/* Zone 2: Single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#8AA5C8]">
            <button
              type="button"
              onClick={goToRegionsHome}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-white ${
                isHomeStep && !selectedRegionSlug ? 'text-[#38BDF8]' : ''
              }`}
            >
              Regions
            </button>
            <button
              type="button"
              onClick={() => setStageMode('guide')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-white ${
                stageMode === 'guide' ? 'text-[#38BDF8]' : ''
              }`}
            >
              TV Guide
            </button>
            <button
              type="button"
              onClick={() => setStageMode('countries')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-white ${
                stageMode === 'countries' ? 'text-[#38BDF8]' : ''
              }`}
            >
              Countries
            </button>
            <button
              type="button"
              onClick={() => {
                applyFilter({ type: 'collection', value: 'favorites' });
                directoryRef.current?.scrollIntoView({ behavior: 'smooth' });
              }}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-white ${
                stageMode === 'single' && filter.type === 'collection' && filter.value === 'favorites'
                  ? 'text-[#38BDF8]'
                  : ''
              }`}
            >
              My List
            </button>
            <button
              type="button"
              onClick={() => setStageMode('offline')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-white ${
                stageMode === 'offline' ? 'text-[#38BDF8]' : ''
              }`}
            >
              Watch Offline{offlineRecordings.length > 0 ? ` (${offlineRecordings.length})` : ''}
            </button>
          </nav>

          {/* Zone 3: Install App + Multiview CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setStageMode((m) => (m === 'multiview' ? 'single' : 'multiview'))}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                stageMode === 'multiview'
                  ? 'bg-[#0099FF] text-white hover:bg-[#0080D6]'
                  : 'border border-[#233E68] bg-[#0B182E] text-white hover:border-[#0099FF] hover:bg-[#102240]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>
                Multiview
                {wallChannels.length > 0 ? ` (${wallChannels.length})` : ''}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Super-App Canvas */}
      <div className="mx-auto flex w-full max-w-[1600px] flex-1">
        {mobileSidebarOpen && (
          <div
            onClick={() => setMobileSidebarOpen(false)}
            className="fixed inset-0 z-40 bg-black/75 lg:hidden"
          />
        )}

        {/* Left Bouquets & Decoder Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 z-50 w-[264px] shrink-0 border-r border-[#152745] bg-[#07101F] transition-transform duration-200 lg:static lg:translate-x-0 ${
            mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="flex h-full max-h-screen flex-col lg:sticky lg:top-14 lg:max-h-[calc(100vh-3.5rem)]">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#152745] lg:hidden">
              <span className="font-display text-lg font-bold text-white">m2a</span>
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(false)}
                className="p-1.5 rounded text-[#8AA5C8] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Channel Search */}
            <div className="p-3.5 border-b border-[#152745]">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7C98BD]" />
                <input
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Find channels or shows..."
                  aria-label="Search live TV channels"
                  className="w-full rounded-lg border border-[#1B3154] bg-[#0A1629] py-2 pl-9 pr-3 text-sm text-white placeholder:text-[#6682A8] focus:border-[#0099FF] focus:outline-none"
                />
              </div>
            </div>

            {/* Bouquets & Regions */}
            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
              <div>
                <p className="px-2.5 mb-1.5 text-xs font-medium text-[#6682A8]">Explore</p>
                <div className="space-y-0.5">
                  {[
                    { id: 'home', label: 'Broadcast Regions', icon: Globe },
                    { id: 'all', label: 'All Channels', icon: Grid },
                    { id: 'trending', label: 'Trending Now', icon: TrendingUp },
                    { id: 'new', label: 'New Additions', icon: Sparkles },
                    { id: 'favorites', label: `My List (${favorites.length})`, icon: Star },
                    { id: 'recent', label: `Recent (${recent.length})`, icon: History },
                  ].map((item) => {
                    const Icon = item.icon;
                    const active =
                      stageMode === 'single' &&
                      filter.type === 'collection' &&
                      filter.value === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          item.id === 'home'
                            ? goToRegionsHome()
                            : applyFilter({
                                type: 'collection',
                                value: item.id as
                                  | 'all'
                                  | 'trending'
                                  | 'new'
                                  | 'favorites'
                                  | 'recent',
                              })
                        }
                        className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${
                          active
                            ? 'bg-[#0E203C] text-white font-medium'
                            : 'text-[#8AA5C8] hover:bg-white/[0.04] hover:text-white'
                        }`}
                      >
                        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#38BDF8]' : ''}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      setStageMode('offline');
                      setMobileSidebarOpen(false);
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${
                      stageMode === 'offline'
                        ? 'bg-[#0E203C] text-white font-medium'
                        : 'text-[#8AA5C8] hover:bg-white/[0.04] hover:text-white'
                    }`}
                  >
                    <DownloadCloud
                      className={`w-4 h-4 shrink-0 ${stageMode === 'offline' ? 'text-[#38BDF8]' : ''}`}
                    />
                    <span className="truncate">
                      Watch Offline ({offlineRecordings.length})
                    </span>
                  </button>
                </div>
                <div className="mt-3 px-1 lg:hidden">
                  <PWAInstallButton compact />
                </div>
              </div>

              {/* Categories */}
              <div>
                <button
                  type="button"
                  onClick={() => setOpenGroups((g) => ({ ...g, categories: !g.categories }))}
                  className="flex w-full items-center justify-between px-2.5 py-1 text-xs font-medium text-[#8AA5C8] hover:text-white"
                >
                  <span>Genres</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      openGroups.categories ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openGroups.categories && (
                  <div className="mt-1 space-y-0.5">
                    {(bootstrap?.categories ?? []).map((cat) => {
                      const active = filter.type === 'category' && filter.value === cat.slug;
                      return (
                        <button
                          key={cat.slug}
                          type="button"
                          onClick={() =>
                            applyFilter({ type: 'category', value: cat.slug, label: cat.name })
                          }
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors ${
                            active
                              ? 'bg-[#0E203C] text-white font-medium'
                              : 'text-[#8AA5C8] hover:bg-white/[0.04] hover:text-white'
                          }`}
                        >
                          <span className="truncate capitalize">{cat.name}</span>
                          <span className="font-mono text-[11px] tabular-nums text-[#6682A8] shrink-0">
                            {cat.count.toLocaleString()}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Countries */}
              <div>
                <button
                  type="button"
                  onClick={() => setOpenGroups((g) => ({ ...g, countries: !g.countries }))}
                  className="flex w-full items-center justify-between px-2.5 py-1 text-xs font-medium text-[#8AA5C8] hover:text-white"
                >
                  <span>Countries</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      openGroups.countries ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openGroups.countries && (
                  <div className="mt-1 space-y-0.5">
                    {Array.from(
                      new Map(
                        (bootstrap?.regions ?? [])
                          .flatMap((r) => r.countries)
                          .map((c) => [c.slug, c])
                      ).values()
                    )
                      .sort((a, b) => b.count - a.count)
                      .slice(0, 40)
                      .map((cnt) => {
                        const active = filter.type === 'country' && filter.value === cnt.slug;
                        return (
                          <button
                            key={cnt.slug}
                            type="button"
                            onClick={() => selectCountry(cnt.slug, cnt.name, cnt.flag)}
                            className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors ${
                              active
                                ? 'bg-[#0E203C] text-white font-medium'
                                : 'text-[#8AA5C8] hover:bg-white/[0.04] hover:text-white'
                            }`}
                          >
                            <span className="truncate">
                              <span className="mr-1.5">{cnt.flag}</span>
                              {cnt.name}
                            </span>
                            <span className="font-mono text-[11px] tabular-nums text-[#6682A8] shrink-0">
                              {cnt.count.toLocaleString()}
                            </span>
                          </button>
                        );
                      })}
                    <button
                      type="button"
                      onClick={() => {
                        setStageMode('countries');
                        setMobileSidebarOpen(false);
                      }}
                      className="w-full px-2.5 py-1.5 text-left text-xs font-medium text-[#38BDF8] hover:underline"
                    >
                      Browse all {bootstrap?.totalCountries || 179} countries →
                    </button>
                  </div>
                )}
              </div>

              {/* Languages */}
              <div>
                <button
                  type="button"
                  onClick={() => setOpenGroups((g) => ({ ...g, languages: !g.languages }))}
                  className="flex w-full items-center justify-between px-2.5 py-1 text-xs font-medium text-[#8AA5C8] hover:text-white"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Languages className="w-3.5 h-3.5" />
                    <span>Languages</span>
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      openGroups.languages ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openGroups.languages && (
                  <div className="mt-1 space-y-0.5">
                    {(bootstrap?.languages ?? []).slice(0, 30).map((lang) => {
                      const active = filter.type === 'language' && filter.value === lang.slug;
                      return (
                        <button
                          key={lang.slug}
                          type="button"
                          onClick={() =>
                            applyFilter({ type: 'language', value: lang.slug, label: lang.name })
                          }
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors ${
                            active
                              ? 'bg-[#0E203C] text-white font-medium'
                              : 'text-[#8AA5C8] hover:bg-white/[0.04] hover:text-white'
                          }`}
                        >
                          <span className="truncate">{lang.name}</span>
                          <span className="font-mono text-[11px] tabular-nums text-[#6682A8] shrink-0">
                            {lang.count.toLocaleString()}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </aside>

        {/* Main Broadcast Viewport */}
        <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8 space-y-7">
          {/* Bouquet Ribbon + Quick Broadcast Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#152745] pb-3.5">
            <div
              role="tablist"
              aria-label="Channel bouquets"
              className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0"
            >
              {BOUQUET_TABS.map((tab) => {
                const isSelected = tab.category
                  ? stageMode === 'single' && filter.type === 'category' && filter.value === tab.category
                  : stageMode === 'single' && filter.type === 'collection' && filter.value === tab.collection;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => {
                      if (tab.category) {
                        applyFilter({
                          type: 'category',
                          value: tab.category,
                          label: `${tab.label} Bouquet`,
                        });
                      } else if (tab.collection === 'home') {
                        goToRegionsHome();
                      } else {
                        applyFilter({ type: 'collection', value: tab.collection ?? 'all' });
                      }
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-[#0099FF] text-white font-semibold'
                        : 'text-[#8AA5C8] hover:bg-[#0D1A30] hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {bootstrap && (
                <span className="hidden xl:inline font-mono text-xs tabular-nums text-[#7C98BD]">
                  {bootstrap.totalChannels.toLocaleString()} Channels · {bootstrap.totalCountries} Countries
                </span>
              )}
              <button
                type="button"
                onClick={handleRandomChannel}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#223C65] bg-[#0B172C] px-3 py-1.5 text-xs font-medium text-white hover:border-[#0099FF] hover:bg-[#102240] transition-colors whitespace-nowrap shrink-0"
              >
                <Shuffle className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>Zap Channel</span>
              </button>
            </div>
          </div>

          {bootstrapError && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
              {bootstrapError}
            </div>
          )}

          {/* Mode 1: TV Guide EPG Grid */}
          {stageMode === 'guide' && bootstrap && (
            <TvGuideView
              onNow={bootstrap.onNow}
              popularNow={bootstrap.popularNow}
              channels={[...bootstrap.featured, ...bootstrap.trending]}
              activeSlug={activeChannel?.slug ?? null}
              nowMs={nowMs}
              onTune={(ch) => void tuneChannel(ch, true)}
              onCloseGuide={() => setStageMode('single')}
            />
          )}

          {/* Mode 2: Countries World Atlas */}
          {stageMode === 'countries' && (
            <section aria-label="Countries directory" className="space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-semibold text-white">
                  Global Broadcast Regions
                </h2>
                <button
                  type="button"
                  onClick={() => setStageMode('single')}
                  className="text-xs font-medium text-[#38BDF8] hover:underline"
                >
                  Back to Live Stage
                </button>
              </div>

              {(bootstrap?.regions ?? []).map((region) => (
                <div key={region.code} className="space-y-3">
                  <h3 className="text-sm font-semibold text-[#9BB2D1] border-b border-[#152745] pb-2">
                    {region.name}
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5">
                    {region.countries.map((cnt) => (
                      <button
                        key={cnt.slug}
                        type="button"
                        onClick={() => selectCountry(cnt.slug, cnt.name, cnt.flag, region.slug)}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[#182B49] bg-[#0A1426] px-3 py-2.5 text-left hover:border-[#0099FF] hover:bg-[#0E1E38] transition-colors"
                      >
                        <span className="truncate text-xs font-medium text-white">
                          <span className="mr-1.5">{cnt.flag}</span>
                          {cnt.name}
                        </span>
                        <span className="font-mono text-[11px] tabular-nums text-[#7C98BD] shrink-0">
                          {cnt.count}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </section>
          )}

          {/* Mode 3: Multiview 2x2 Wall */}
          {stageMode === 'multiview' && (
            <MultiviewWall
              channels={wallChannels}
              onRemove={(slug) =>
                setWallChannels((prev) => prev.filter((c) => c.slug !== slug))
              }
              onFocusMain={(ch) => void tuneChannel(ch, true)}
              onCloseWall={() => setStageMode('single')}
            />
          )}

          {/* Mode 4: Watch Offline DVR Library */}
          {stageMode === 'offline' && (
            <OfflineLibraryView
              recordings={offlineRecordings}
              onRecordingsChanged={refreshOfflineRecordings}
              onClose={() => setStageMode('single')}
            />
          )}

          {/* Persistent Live Broadcast Stage (stays mounted whenever a channel is active) */}
          {stageMode !== 'multiview' && stageMode !== 'offline' && activeChannel && (
            <div ref={stageRef}>
              <div ref={stageAnchorRef} className="min-w-0">
                <VideoPlayer
                  channel={activeChannel}
                  channelNumber={activeChannelNumber}
                  programTitle={onNowBySlug.get(activeChannel.slug)?.title}
                  detail={channelDetail}
                  loading={streamLoading}
                  error={streamError}
                  isFavorite={favoriteSet.has(activeChannel.slug)}
                  isTheater={isTheater}
                  isPip={effectivePip}
                  autoPip={autoPip}
                  onToggleFavorite={toggleFavorite}
                  onToggleTheater={() => setIsTheater((t) => !t)}
                  onTogglePip={() => {
                    setPipDismissed(false);
                    setPipPinned((p) => !p);
                  }}
                  onExpandFromPip={handleExpandFromPip}
                  onClosePip={() => {
                    setPipPinned(false);
                    setPipDismissed(true);
                  }}
                  onToggleAutoPip={() => setAutoPip((v) => !v)}
                  onAddToWall={handleAddToWall}
                  onRecordingSaved={refreshOfflineRecordings}
                  onOpenOffline={() => setStageMode('offline')}
                  onRandomChannel={handleRandomChannel}
                  onPrevChannel={() => handleStepChannel(-1)}
                  onNextChannel={() => handleStepChannel(1)}
                  onRetry={() => void tuneChannel(activeChannel)}
                />

                {!(isHomeStep && effectivePip) && (
                  <AdSenseBanner rotationKey={activeChannel.slug} />
                )}

                {stageMode === 'single' && !isHomeStep && effectivePip && (
                  <div className="aspect-video w-full rounded-xl border border-dashed border-[#1E355C] bg-[#071122] flex flex-col items-center justify-center p-6 text-center">
                    <PictureInPicture2 className="w-8 h-8 text-[#38BDF8] mb-3" />
                    <p className="font-display text-base font-semibold text-white">
                      {activeChannel.name} is playing in Picture-in-Picture
                    </p>
                    <p className="text-xs text-[#8AA5C8] mt-1 mb-4 max-w-sm">
                      Browse channels, regions, or the TV Guide while your broadcast stays floating in the corner.
                    </p>
                    <button
                      type="button"
                      onClick={handleExpandFromPip}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#0099FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0080D6] transition-colors"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                      <span>Return to Stage</span>
                    </button>
                  </div>
                )}
              </div>

            </div>
          )}

          {/* Home Step 1 & Step 2: Global Broadcast Regions -> Region Countries */}
          {isHomeStep && (
            <section aria-label="Global broadcast regions navigation" className="space-y-6">
              {!activeRegion ? (
                <>
                  {/* Step 1: Pick Your Region */}
                  <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-[#152745] pb-5">
                    <div className="space-y-1.5">
                      <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                        Global Broadcast Regions
                      </h1>
                      <p className="text-sm text-[#8AA5C8] max-w-2xl">
                        Pick your region first, choose a country, and tune straight into live television channels.
                      </p>
                    </div>

                    <div className="relative w-full md:w-72 shrink-0">
                      <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7C98BD]" />
                      <input
                        type="search"
                        value={regionCountrySearch}
                        onChange={(e) => setRegionCountrySearch(e.target.value)}
                        placeholder="Quick jump to a country..."
                        aria-label="Jump directly to a country"
                        className="w-full rounded-lg border border-[#1B3154] bg-[#0A1629] py-2 pl-9 pr-3 text-sm text-white placeholder:text-[#6682A8] focus:border-[#0099FF] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Direct Country Quick Matches when typing on Home */}
                  {regionCountrySearch.trim().length > 0 && (
                    <div className="space-y-2.5">
                      <p className="text-xs font-medium text-[#8AA5C8]">
                        Matching countries ({homeCountryMatches.length})
                      </p>
                      {homeCountryMatches.length === 0 ? (
                        <p className="text-sm text-[#7C98BD]">
                          No countries match "{regionCountrySearch.trim()}".
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
                          {homeCountryMatches.map((cnt) => (
                            <button
                              key={cnt.slug}
                              type="button"
                              onClick={() =>
                                selectCountry(cnt.slug, cnt.name, cnt.flag, cnt.region.slug)
                              }
                              className="flex items-center justify-between gap-2 rounded-xl border border-[#182B49] bg-[#0A1426] px-3.5 py-3 text-left hover:border-[#0099FF] hover:bg-[#0E1E38] transition-colors"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-white">
                                  <span className="mr-1.5">{cnt.flag}</span>
                                  {cnt.name}
                                </p>
                                <p className="text-xs text-[#7C98BD] truncate">
                                  {cnt.region.name}
                                </p>
                              </div>
                              <span className="font-mono text-xs tabular-nums text-[#38BDF8] shrink-0">
                                {cnt.count.toLocaleString()}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* 6 Global Regions Grid */}
                  {bootstrapLoading ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                      {Array.from({ length: 6 }).map((_, idx) => (
                        <div
                          key={idx}
                          className="h-[154px] rounded-xl border border-[#182B49] bg-[#0A1426] animate-pulse"
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                      {(bootstrap?.regions ?? []).map((region) => {
                        const totalRegionalChannels = region.countries.reduce(
                          (sum, c) => sum + c.count,
                          0
                        );
                        const topCountries = [...region.countries]
                          .sort((a, b) => b.count - a.count)
                          .slice(0, 4);
                        return (
                          <button
                            key={region.code}
                            type="button"
                            onClick={() => selectRegion(region.slug)}
                            className="group flex flex-col justify-between rounded-xl border border-[#182B49] bg-[#0A1426] p-5 text-left transition-colors hover:border-[#0099FF] hover:bg-[#0E1E38]"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <h2 className="font-display text-xl font-semibold text-white group-hover:text-[#38BDF8] transition-colors">
                                  {region.name}
                                </h2>
                                <p className="mt-1 font-mono text-xs tabular-nums text-[#8AA5C8]">
                                  {region.countries.length} countries ·{' '}
                                  {totalRegionalChannels.toLocaleString()} channels
                                </p>
                              </div>
                              <span className="font-mono text-xs font-semibold text-[#6682A8] group-hover:text-[#38BDF8] transition-colors">
                                {region.code}
                              </span>
                            </div>

                            <div className="mt-5 pt-3.5 border-t border-[#152745] flex items-center justify-between gap-3">
                              <p className="truncate text-xs text-[#9BB2D1]">
                                {topCountries.map((c) => `${c.flag} ${c.name}`).join(' · ')}
                              </p>
                              <ChevronRight className="w-4 h-4 shrink-0 text-[#7C98BD] group-hover:text-[#38BDF8] group-hover:translate-x-0.5 transition-all" />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : (
                <>
                  {/* Step 2: Countries inside Selected Region */}
                  <nav aria-label="Breadcrumb" className="flex flex-wrap items-center justify-between gap-3 border-b border-[#152745] pb-4">
                    <div className="flex items-center gap-2 text-xs sm:text-sm">
                      <button
                        type="button"
                        onClick={goToRegionsHome}
                        className="text-[#8AA5C8] hover:text-white transition-colors"
                      >
                        Global Regions
                      </button>
                      <span className="text-[#4B6488]" aria-hidden="true">/</span>
                      <span className="font-semibold text-white">{activeRegion.name}</span>
                    </div>

                    <button
                      type="button"
                      onClick={goToRegionsHome}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#1C3254] bg-[#0A1426] px-3 py-1.5 text-xs font-medium text-[#9BB2D1] hover:text-white transition-colors whitespace-nowrap shrink-0"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Change Region</span>
                    </button>
                  </nav>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h1 className="font-display text-2xl font-bold text-white">
                        {activeRegion.name}
                      </h1>
                      <p className="text-xs text-[#8AA5C8] font-mono tabular-nums mt-0.5">
                        {activeRegion.countries.length} countries · Select a country to view live TV channels
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <div className="relative w-full sm:w-56">
                        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#7C98BD]" />
                        <input
                          type="search"
                          value={regionCountrySearch}
                          onChange={(e) => setRegionCountrySearch(e.target.value)}
                          placeholder={`Filter in ${activeRegion.name}...`}
                          aria-label={`Filter countries in ${activeRegion.name}`}
                          className="w-full rounded-lg border border-[#1B3154] bg-[#0A1629] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-[#6682A8] focus:border-[#0099FF] focus:outline-none"
                        />
                      </div>

                      <div
                        role="group"
                        aria-label="Sort countries"
                        className="flex items-center rounded-lg border border-[#1C3254] bg-[#0A1426] p-0.5"
                      >
                        <button
                          type="button"
                          onClick={() => setRegionSort('popular')}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                            regionSort === 'popular'
                              ? 'bg-[#0099FF] text-white'
                              : 'text-[#8AA5C8] hover:text-white'
                          }`}
                        >
                          Most Channels
                        </button>
                        <button
                          type="button"
                          onClick={() => setRegionSort('alpha')}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                            regionSort === 'alpha'
                              ? 'bg-[#0099FF] text-white'
                              : 'text-[#8AA5C8] hover:text-white'
                          }`}
                        >
                          A–Z
                        </button>
                      </div>
                    </div>
                  </div>

                  {regionCountriesFiltered.length === 0 ? (
                    <div className="rounded-xl border border-[#182B49] bg-[#0A1426] py-10 px-6 text-center">
                      <p className="text-sm font-medium text-white">
                        No countries match "{regionCountrySearch.trim()}" in {activeRegion.name}.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                      {regionCountriesFiltered.map((cnt) => (
                        <button
                          key={cnt.slug}
                          type="button"
                          onClick={() =>
                            selectCountry(cnt.slug, cnt.name, cnt.flag, activeRegion.slug)
                          }
                          className="group flex items-center justify-between gap-3 rounded-xl border border-[#182B49] bg-[#0A1426] px-4 py-3.5 text-left hover:border-[#0099FF] hover:bg-[#0E1E38] transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-white group-hover:text-[#38BDF8] transition-colors">
                              <span className="mr-2">{cnt.flag}</span>
                              {cnt.name}
                            </p>
                            <p className="mt-0.5 font-mono text-xs tabular-nums text-[#7C98BD]">
                              {cnt.count.toLocaleString()} live channels
                            </p>
                          </div>
                          <ChevronRight className="w-4 h-4 shrink-0 text-[#6682A8] group-hover:text-[#38BDF8] transition-colors" />
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {/* Step 3 / Filtered Channel Directory (Country Channels, Genres, Search, Collections) */}
          {stageMode === 'single' && !isHomeStep && (
          <section ref={directoryRef} aria-label="Channel directory" className="space-y-4">
            {/* Progressive Breadcrumb Trail */}
            <nav aria-label="Breadcrumb" className="flex flex-wrap items-center justify-between gap-3 border-b border-[#152745] pb-3.5">
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                <button
                  type="button"
                  onClick={goToRegionsHome}
                  className="text-[#8AA5C8] hover:text-white transition-colors"
                >
                  Global Regions
                </button>
                {activeRegion && (
                  <>
                    <span className="text-[#4B6488]" aria-hidden="true">/</span>
                    <button
                      type="button"
                      onClick={() => selectRegion(activeRegion.slug)}
                      className="text-[#8AA5C8] hover:text-white transition-colors"
                    >
                      {activeRegion.name}
                    </button>
                  </>
                )}
                <span className="text-[#4B6488]" aria-hidden="true">/</span>
                <span className="font-semibold text-white">
                  {directoryData?.label || (filter.type === 'country' ? filter.label : 'Channels')}
                </span>
              </div>

              <button
                type="button"
                onClick={() =>
                  activeRegion ? selectRegion(activeRegion.slug) : goToRegionsHome()
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#1C3254] bg-[#0A1426] px-3 py-1.5 text-xs font-medium text-[#9BB2D1] hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{activeRegion ? `All ${activeRegion.name}` : 'All Regions'}</span>
              </button>
            </nav>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="font-display text-xl font-semibold text-white">
                  {directoryData?.label || 'Channel Directory'}
                </h1>
                {directoryData && (
                  <p className="text-xs text-[#8AA5C8] font-mono tabular-nums mt-0.5">
                    {displayedDirectoryChannels.length.toLocaleString()}
                    {localGenreFilter !== 'all'
                      ? ` of ${directoryData.total.toLocaleString()} channels`
                      : ` channels`}
                    {directoryData.totalPages > 1
                      ? ` · Page ${directoryData.page} of ${directoryData.totalPages}`
                      : ''}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2">
                <div
                  role="group"
                  aria-label="Directory layout"
                  className="flex items-center rounded-lg border border-[#1C3254] bg-[#0A1426] p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    aria-pressed={viewMode === 'grid'}
                    aria-label="Grid view"
                    className={`rounded-md p-1.5 transition-colors ${
                      viewMode === 'grid'
                        ? 'bg-[#0099FF] text-white'
                        : 'text-[#8AA5C8] hover:text-white'
                    }`}
                  >
                    <Grid className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    aria-pressed={viewMode === 'list'}
                    aria-label="List view"
                    className={`rounded-md p-1.5 transition-colors ${
                      viewMode === 'list'
                        ? 'bg-[#0099FF] text-white'
                        : 'text-[#8AA5C8] hover:text-white'
                    }`}
                  >
                    <List className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Instant In-Country / In-Directory Genre Filter */}
            {!directoryLoading && availableLocalGenres.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setLocalGenreFilter('all')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    localGenreFilter === 'all'
                      ? 'bg-[#0099FF] text-white'
                      : 'border border-[#182B49] bg-[#0A1426] text-[#8AA5C8] hover:text-white'
                  }`}
                >
                  All ({directoryData?.channels.length ?? 0})
                </button>
                {availableLocalGenres.map((g) => (
                  <button
                    key={g.glyph}
                    type="button"
                    onClick={() => setLocalGenreFilter(g.glyph)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      localGenreFilter === g.glyph
                        ? 'bg-[#0099FF] text-white'
                        : 'border border-[#182B49] bg-[#0A1426] text-[#8AA5C8] hover:text-white'
                    }`}
                  >
                    {g.label} ({g.count})
                  </button>
                ))}
              </div>
            )}

            {directoryLoading && (
              <div
                className={
                  viewMode === 'grid'
                    ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-6'
                    : 'rounded-xl border border-[#182B49] bg-[#081222] divide-y divide-[#162844]'
                }
              >
                {Array.from({ length: 12 }).map((_, i) =>
                  viewMode === 'grid' ? (
                    <div key={i} className="space-y-2.5">
                      <div className="aspect-video w-full rounded-xl border border-[#182B49] bg-[#0A1426] animate-pulse" />
                      <div className="flex items-start gap-2.5">
                        <div className="h-9 w-9 shrink-0 rounded-full bg-[#0E1E38] animate-pulse" />
                        <div className="flex-1 space-y-1.5 pt-0.5">
                          <div className="h-3.5 w-3/4 rounded bg-[#0E1E38] animate-pulse" />
                          <div className="h-3 w-1/2 rounded bg-[#0A1629] animate-pulse" />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div key={i} className="h-[52px] bg-[#0A1426] animate-pulse" />
                  )
                )}
              </div>
            )}

            {!directoryLoading && directoryError && (
              <div role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 py-6 px-6 text-center">
                <p className="font-display text-base font-semibold text-amber-200 mb-2">Channel catalogue temporarily unavailable</p>
                <p className="text-sm text-[#C5D4E8]">{directoryError}</p>
                <button type="button" onClick={() => setDirectoryRetry((value) => value + 1)} className="mt-4 rounded-lg bg-[#0099FF] px-4 py-2 text-xs font-semibold text-white">Retry</button>
              </div>
            )}

            {!directoryLoading && !directoryError && directoryData && displayedDirectoryChannels.length === 0 && (
              <div className="rounded-xl border border-[#182B49] bg-[#0A1426] py-14 px-6 text-center">
                <p className="font-display text-base font-semibold text-white mb-1">
                  No matching channels found
                </p>
                <p className="text-sm text-[#8AA5C8] mb-5">
                  {filter.type === 'collection' && filter.value === 'favorites'
                    ? 'Save channels while watching to build your My List lineup.'
                    : 'Try another genre tab or switch countries.'}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    localGenreFilter !== 'all'
                      ? setLocalGenreFilter('all')
                      : goToRegionsHome()
                  }
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0099FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0080D6] transition-colors"
                >
                  {localGenreFilter !== 'all' ? 'Show All Genres' : 'Back to Global Regions'}
                </button>
              </div>
            )}

            {!directoryLoading && directoryData && displayedDirectoryChannels.length > 0 && (
              <>
                {viewMode === 'grid' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-6">
                    {displayedDirectoryChannels.map((ch, idx) => (
                      <ChannelCard
                        key={ch.slug}
                        channel={ch}
                        channelNumber={101 + (directoryData.page - 1) * 60 + idx}
                        isActive={activeChannel?.slug === ch.slug}
                        isFavorite={favoriteSet.has(ch.slug)}
                        onNow={onNowBySlug.get(ch.slug)}
                        nowMs={nowMs}
                        onSelect={(c) => void tuneChannel(c, !effectivePip)}
                        onToggleFavorite={toggleFavorite}
                        onAddToWall={handleAddToWall}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#1B3155] bg-[#081222] overflow-hidden">
                    {displayedDirectoryChannels.map((ch, idx) => (
                      <ChannelRow
                        key={ch.slug}
                        channel={ch}
                        channelNumber={101 + (directoryData.page - 1) * 60 + idx}
                        isActive={activeChannel?.slug === ch.slug}
                        isFavorite={favoriteSet.has(ch.slug)}
                        onSelect={(c) => void tuneChannel(c, !effectivePip)}
                        onToggleFavorite={toggleFavorite}
                        onAddToWall={handleAddToWall}
                      />
                    ))}
                  </div>
                )}

                {directoryData.totalPages > 1 && (
                  <div className="flex items-center justify-between pt-3 border-t border-[#152745]">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => {
                        setPage((p) => Math.max(1, p - 1));
                        directoryRef.current?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#1C3254] bg-[#0A1426] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#11223E] disabled:opacity-40 disabled:pointer-events-none transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>Previous</span>
                    </button>

                    <span className="font-mono text-xs tabular-nums text-[#8AA5C8]">
                      Page {directoryData.page} / {directoryData.totalPages}
                    </span>

                    <button
                      type="button"
                      disabled={page >= directoryData.totalPages}
                      onClick={() => {
                        setPage((p) => Math.min(directoryData.totalPages, p + 1));
                        directoryRef.current?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#1C3254] bg-[#0A1426] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#11223E] disabled:opacity-40 disabled:pointer-events-none transition-colors"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
          )}

          {/* Popular Now (50 Curated Channels across Sports, Movies, Series, Kids, Music, Documentary & Entertainment) */}
          {stageMode === 'single' && (bootstrapLoading || (bootstrap && (bootstrap.popularNow?.length ?? 0) > 0)) && (
            <section aria-label="Popular now" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold text-white">
                    Popular Now
                  </h2>
                  {bootstrap?.popularNow && (
                    <p className="text-xs text-[#8AA5C8] font-mono tabular-nums mt-0.5">
                      {filteredPopularNow.length} live channels
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setStageMode('guide')}
                  className="text-xs font-medium text-[#38BDF8] hover:underline"
                >
                  Open TV Guide →
                </button>
              </div>

              {!bootstrapLoading && bootstrap?.popularNow && (
                <div
                  role="tablist"
                  aria-label="Popular now categories"
                  className="flex items-center gap-1.5 overflow-x-auto pb-1"
                >
                  {POPULAR_BOUQUETS.map((b) => {
                    const count =
                      b === 'All'
                        ? bootstrap.popularNow.length
                        : bootstrap.popularNow.filter((c) => c.bouquet === b).length;
                    const active = popularBouquet === b;
                    return (
                      <button
                        key={b}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setPopularBouquet(b)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-[#0099FF] text-white'
                            : 'border border-[#182B49] bg-[#0A1426] text-[#8AA5C8] hover:text-white'
                        }`}
                      >
                        {b} ({count})
                      </button>
                    );
                  })}
                </div>
              )}

              {bootstrapLoading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-6">
                  {Array.from({ length: 12 }).map((_, i) => (
                    <div key={i} className="space-y-2.5">
                      <div className="aspect-video w-full rounded-xl border border-[#182B49] bg-[#0A1426] animate-pulse" />
                      <div className="flex items-start gap-2.5">
                        <div className="h-9 w-9 shrink-0 rounded-full bg-[#0E1E38] animate-pulse" />
                        <div className="flex-1 space-y-1.5 pt-0.5">
                          <div className="h-3.5 w-3/4 rounded bg-[#0E1E38] animate-pulse" />
                          <div className="h-3 w-1/2 rounded bg-[#0A1629] animate-pulse" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-6">
                  {filteredPopularNow.map((item, idx) => (
                    <ChannelCard
                      key={`${item.bouquet}-${item.slug}`}
                      channel={item}
                      channelNumber={201 + idx}
                      isActive={activeChannel?.slug === item.slug}
                      isFavorite={favoriteSet.has(item.slug)}
                      onNow={onNowBySlug.get(item.slug)}
                      subtitle={item.tagline}
                      nowMs={nowMs}
                      onSelect={(c) => void tuneChannel(c, true)}
                      onToggleFavorite={toggleFavorite}
                      onAddToWall={handleAddToWall}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          <footer className="border-t border-[#152745] pt-6 pb-10 space-y-4 text-xs text-[#7C98BD]">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-display text-sm font-semibold text-white">m2a tv</span>
                <span className="text-[#35527C]" aria-hidden="true">·</span>
                <a
                  href="mailto:m2a@marketing2advertising.com"
                  className="font-mono text-[#9BB2D1] hover:text-[#38BDF8] transition-colors"
                >
                  m2a@marketing2advertising.com
                </a>
              </div>

              <nav aria-label="Footer legal links" className="flex flex-wrap items-center gap-y-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setLegalTab('takedown')}
                  className="text-[#9BB2D1] hover:text-[#38BDF8] transition-colors"
                >
                  Takedown
                </button>
                <span className="text-[#4B6488] mr-2.5" aria-hidden="true">,</span>
                <button
                  type="button"
                  onClick={() => setLegalTab('contact')}
                  className="text-[#9BB2D1] hover:text-[#38BDF8] transition-colors"
                >
                  Contact
                </button>
                <span className="mx-2.5 text-[#35527C]" aria-hidden="true">|</span>
                <button
                  type="button"
                  onClick={() => setLegalTab('privacy')}
                  className="text-[#9BB2D1] hover:text-[#38BDF8] transition-colors"
                >
                  Privacy
                </button>
                <span className="mx-2.5 text-[#35527C]" aria-hidden="true">|</span>
                <button
                  type="button"
                  onClick={() => setLegalTab('disclosure')}
                  className="text-[#9BB2D1] hover:text-[#38BDF8] transition-colors"
                >
                  Disclosure
                </button>
                <span className="mx-2.5 text-[#35527C]" aria-hidden="true">|</span>
                <button
                  type="button"
                  onClick={() => setLegalTab('terms')}
                  className="text-[#9BB2D1] hover:text-[#38BDF8] transition-colors"
                >
                  Terms
                </button>
              </nav>
            </div>

            <p className="max-w-5xl text-[12px] leading-relaxed text-[#7C98BD]">
              m2a tv is a directory of publicly available live TV streams. It does not host, store, upload, or own any of the content, and is not affiliated with, endorsed by, or sponsored by the channels shown. Channel names, trademarks and broadcasts remain the property of their respective owners; channels are shown with a generic symbol for their genre, not the broadcaster&apos;s logo. Every stream is served by an independent third-party source that m2a tv does not control. Copyright holders should raise any concern with the originating source that hosts the stream; you may also request removal from our index through the{' '}
              <button
                type="button"
                onClick={() => setLegalTab('takedown')}
                className="text-[#38BDF8] hover:underline font-medium"
              >
                Takedown page
              </button>
              . m2a tv also displays third-party advertisements (including Google AdSense) labeled Advertisement; see our{' '}
              <button
                type="button"
                onClick={() => setLegalTab('disclosure')}
                className="text-[#38BDF8] hover:underline font-medium"
              >
                Disclosure
              </button>{' '}
              for details.
            </p>
          </footer>
        </main>
      </div>

      <LegalModal
        activeTab={legalTab}
        onSelectTab={setLegalTab}
        onClose={() => setLegalTab(null)}
      />

      <OfflineIndicator
        savedCount={offlineRecordings.length}
        onOpenOffline={() => setStageMode('offline')}
      />
    </div>
  );
}
