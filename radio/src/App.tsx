import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppWindow,
  ArrowRight,
  ArrowUpRight,
  Bot,
  Briefcase,
  Check,
  ChevronDown,
  Download,
  Film,
  Gamepad2,
  Globe,
  Heart,
  Info,
  Loader2,
  Mail,
  Menu,
  MessageSquare,
  Pause,
  Play,
  Radio,
  Search,
  Smartphone,
  Tv,
  Video,
  X,
} from 'lucide-react';
import type { RadioPlaybackStatus, RadioStation } from './types.ts';
import { RadioDock } from './components/RadioDock.tsx';
import { RadioStationPage } from './components/RadioStationPage.tsx';
import { StationLogo } from './components/StationLogo.tsx';
import { PolicyPage, type PolicySlug } from './components/PolicyPage.tsx';
import { AdSenseUnit } from './components/AdSenseUnit.tsx';
import { usePWAInstall } from './hooks/usePWAInstall.ts';

interface ExternalMenuItem {
  label: string;
  href: string;
  description: string;
  iconKey: 'tv' | 'film' | 'apps' | 'contact' | 'about' | 'bot' | 'email' | 'games' | 'jobs' | 'videos';
}

const M2A_MENU_LINKS: ExternalMenuItem[] = [
  {
    label: 'TV',
    href: 'https://marketing2advertising.com/tv/',
    description: 'Live channels & broadcasts',
    iconKey: 'tv',
  },
  {
    label: 'Firimu',
    href: 'https://marketing2advertising.com/firimu/',
    description: 'Movies & feature streams',
    iconKey: 'film',
  },
  {
    label: 'Apps',
    href: 'https://marketing2advertising.com/apps/',
    description: 'Web & mobile tools',
    iconKey: 'apps',
  },
  {
    label: 'M2A Bot',
    href: 'https://marketing2advertising.com/m2abot-main/',
    description: 'Automated assistant tools',
    iconKey: 'bot',
  },
  {
    label: 'Email Extraction',
    href: 'https://marketing2advertising.com/m2a-emailextractor/',
    description: 'Lead discovery utility',
    iconKey: 'email',
  },
  {
    label: 'Games',
    href: 'https://marketing2advertising.com/game/',
    description: 'M2A web game portal',
    iconKey: 'games',
  },
  {
    label: 'Jobs & Sponsorships',
    href: 'https://marketing2advertising.com/jobs/',
    description: 'Open roles & partnerships',
    iconKey: 'jobs',
  },
  {
    label: 'Videos',
    href: 'https://marketing2advertising.com/vidoes/',
    description: 'Clips & video hub',
    iconKey: 'videos',
  },
  {
    label: 'About Us',
    href: 'https://marketing2advertising.com/p/about-us.html',
    description: 'Our mission & platform',
    iconKey: 'about',
  },
  {
    label: 'Contact Us',
    href: 'https://marketing2advertising.com/p/contact-us.html',
    description: 'Support & inquiries',
    iconKey: 'contact',
  },
];

function renderMenuIcon(iconKey: ExternalMenuItem['iconKey'], className = 'w-4 h-4') {
  switch (iconKey) {
    case 'tv':
      return <Tv className={className} />;
    case 'film':
      return <Film className={className} />;
    case 'apps':
      return <AppWindow className={className} />;
    case 'bot':
      return <Bot className={className} />;
    case 'email':
      return <Mail className={className} />;
    case 'games':
      return <Gamepad2 className={className} />;
    case 'jobs':
      return <Briefcase className={className} />;
    case 'videos':
      return <Video className={className} />;
    case 'about':
      return <Info className={className} />;
    case 'contact':
      return <MessageSquare className={className} />;
  }
}

interface RadioCountryOption {
  code: string;
  name: string;
  count: number;
}

type RouteState =
  | { page: 'home' }
  | { page: 'radio' }
  | { page: 'listen'; stationId: string }
  | { page: 'favorites' }
  | { page: 'install' }
  | { page: 'policy'; policy: PolicySlug };

function parseRoute(pathname: string): RouteState {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const appPath = clean === '/radio' ? '/' : clean.startsWith('/radio/') ? clean.slice('/radio'.length) : clean;
  if (appPath === '/') return { page: 'radio' };
  if (appPath === '/favorites') return { page: 'favorites' };
  if (appPath === '/install') return { page: 'install' };
  if (appPath === '/privacy-policy') return { page: 'policy', policy: 'privacy-policy' };
  if (appPath === '/terms-and-conditions') return { page: 'policy', policy: 'terms-and-conditions' };
  if (appPath === '/affiliate-disclosure') return { page: 'policy', policy: 'affiliate-disclosure' };
  if (appPath.startsWith('/listen/')) {
    const stationId = decodeURIComponent(appPath.slice('/listen/'.length));
    if (stationId) return { page: 'listen', stationId };
  }
  return { page: 'home' };
}

function upsertMeta(selector: string, attrName: 'name' | 'property', attrVal: string, content: string) {
  let el = document.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrVal);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function updateDocumentSeo(opts: {
  title: string;
  description: string;
  canonicalUrl: string;
  ogType?: string;
  jsonLd: Record<string, unknown>;
}) {
  document.title = opts.title;
  upsertMeta('meta[name="description"]', 'name', 'description', opts.description);
  upsertMeta('meta[property="og:title"]', 'property', 'og:title', opts.title);
  upsertMeta('meta[property="og:description"]', 'property', 'og:description', opts.description);
  upsertMeta('meta[property="og:type"]', 'property', 'og:type', opts.ogType || 'website');
  upsertMeta('meta[property="og:url"]', 'property', 'og:url', opts.canonicalUrl);
  upsertMeta('meta[name="twitter:title"]', 'name', 'twitter:title', opts.title);
  upsertMeta('meta[name="twitter:description"]', 'name', 'twitter:description', opts.description);

  let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', opts.canonicalUrl);

  let ldScript = document.getElementById('m2a-jsonld') as HTMLScriptElement | null;
  if (!ldScript) {
    ldScript = document.createElement('script');
    ldScript.id = 'm2a-jsonld';
    ldScript.type = 'application/ld+json';
    document.head.appendChild(ldScript);
  }
  ldScript.textContent = JSON.stringify(opts.jsonLd);
}

export default function App() {
  const [route, setRoute] = useState<RouteState>(() => parseRoute(window.location.pathname));
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const navigate = useCallback((to: string) => {
    setMenuOpen(false);
    setMobileMenuOpen(false);
    const target = to === '/' || to === '/radio'
      ? '/radio/'
      : to.startsWith('/radio/')
        ? to
        : `/radio${to.startsWith('/') ? to : `/${to}`}`;
    if (window.location.pathname !== target) {
      window.history.pushState(null, '', target);
    }
    setRoute(parseRoute(target));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRoute(window.location.pathname));
      setMobileMenuOpen(false);
      setMenuOpen(false);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleInstallApp = useCallback(async () => {
    setMenuOpen(false);
    setMobileMenuOpen(false);
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    navigate('/install');
  }, [isInstallable, install, navigate]);

  // Audio Engine
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeStationRef = useRef<RadioStation | null>(null);
  const wantsPlayingRef = useRef(false);
  const playSessionRef = useRef(0);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimerRef = useRef<number | null>(null);
  const stallWatchdogRef = useRef<number | null>(null);
  const volumeStateRef = useRef({ volume: 0.8, muted: false });
  const [stations, setStations] = useState<RadioStation[]>([]);
  const [radiosLoading, setRadiosLoading] = useState(true);
  const [activeStation, setActiveStation] = useState<RadioStation | null>(null);
  const [radioStatus, setRadioStatus] = useState<RadioPlaybackStatus>('idle');
  const [volume, setVolume] = useState(0.8);
  const [muted, setMuted] = useState(false);

  // Radio Filtering
  const [radioCountries, setRadioCountries] = useState<RadioCountryOption[]>([]);
  const [radioCountryFilter, setRadioCountryFilter] = useState<string>('ALL');
  const [radioQuery, setRadioQuery] = useState('');
  const [radioVisibleLimit, setRadioVisibleLimit] = useState(48);

  useEffect(() => {
    setRadioVisibleLimit(48);
  }, [radioCountryFilter, radioQuery]);

  const [resolvedListenStation, setResolvedListenStation] = useState<RadioStation | null>(null);

  // Favorites (persisted)
  const [favStations, setFavStations] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('m2a_fav_stations') || '[]') as string[];
    } catch {
      return [];
    }
  });

  // Load initial radio stations
  useEffect(() => {
    let cancelled = false;
    setRadiosLoading(true);
    fetch('/api/radios')
      .then((res) => res.json() as Promise<{ stations: RadioStation[]; countries?: RadioCountryOption[] }>)
      .then((data) => {
        if (cancelled) return;
        const list = data.stations || [];
        setStations(list);
        if (data.countries) {
          setRadioCountries(data.countries);
        }
        if (list.length > 0) {
          setActiveStation((prev) => prev || list[0]);
        }
        setRadiosLoading(false);
      })
      .catch(() => {
        if (!cancelled) setRadiosLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const clearAudioTimers = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (stallWatchdogRef.current !== null) {
      window.clearTimeout(stallWatchdogRef.current);
      stallWatchdogRef.current = null;
    }
  }, []);

  const connectStationStream = useCallback(
    async (station: RadioStation, sessionId: number, isRetry: boolean) => {
      const audio = audioRef.current;
      if (!audio) return;

      try {
        audio.src = `${station.streamPath}?t=${Date.now()}`;
        audio.volume = volumeStateRef.current.muted ? 0 : volumeStateRef.current.volume;
        await audio.play();
        if (sessionId === playSessionRef.current && wantsPlayingRef.current) {
          setRadioStatus('playing');
        }
      } catch (err) {
        if (sessionId !== playSessionRef.current || !wantsPlayingRef.current) {
          return;
        }
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        // Retry transient network/upstream hiccups cleanly before surfacing STREAM STALLED
        if (reconnectAttemptsRef.current < 3) {
          const attempt = ++reconnectAttemptsRef.current;
          const delayMs = [700, 1800, 3500][attempt - 1] ?? 3500;
          setRadioStatus('loading');
          clearAudioTimers();
          reconnectTimerRef.current = window.setTimeout(() => {
            if (sessionId === playSessionRef.current && wantsPlayingRef.current) {
              void connectStationStream(station, sessionId, true);
            }
          }, delayMs);
        } else if (isRetry || reconnectAttemptsRef.current >= 3) {
          wantsPlayingRef.current = false;
          setRadioStatus('error');
        }
      }
    },
    [clearAudioTimers],
  );

  // Persistent Audio Element Binding with Automatic Reconnect & Stall Watchdog
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'none';
    audioRef.current = audio;

    const triggerReconnect = (delayMs: number) => {
      const station = activeStationRef.current;
      if (!wantsPlayingRef.current || !station) return;
      if (reconnectTimerRef.current !== null) return;

      if (reconnectAttemptsRef.current >= 4) {
        wantsPlayingRef.current = false;
        clearAudioTimers();
        setRadioStatus('error');
        return;
      }

      const attempt = ++reconnectAttemptsRef.current;
      const backoff = delayMs || [600, 1600, 3200, 5000][attempt - 1] || 4000;
      const sessionId = ++playSessionRef.current;
      setRadioStatus('loading');
      clearAudioTimers();
      reconnectTimerRef.current = window.setTimeout(() => {
        reconnectTimerRef.current = null;
        if (sessionId === playSessionRef.current && wantsPlayingRef.current && activeStationRef.current) {
          void connectStationStream(activeStationRef.current, sessionId, true);
        }
      }, backoff);
    };

    const armWatchdog = (ms: number) => {
      if (stallWatchdogRef.current !== null) {
        window.clearTimeout(stallWatchdogRef.current);
      }
      stallWatchdogRef.current = window.setTimeout(() => {
        stallWatchdogRef.current = null;
        if (wantsPlayingRef.current && activeStationRef.current) {
          triggerReconnect(500);
        }
      }, ms);
    };

    const onPlaying = () => {
      if (stallWatchdogRef.current !== null) {
        window.clearTimeout(stallWatchdogRef.current);
        stallWatchdogRef.current = null;
      }
      reconnectAttemptsRef.current = 0;
      if (wantsPlayingRef.current) {
        setRadioStatus('playing');
      }
    };

    const onWaiting = () => {
      if (!wantsPlayingRef.current) return;
      setRadioStatus('loading');
      armWatchdog(14000);
    };

    const onStalled = () => {
      if (!wantsPlayingRef.current) return;
      armWatchdog(10000);
    };

    const onEnded = () => {
      if (wantsPlayingRef.current) {
        triggerReconnect(400);
      }
    };

    const onPause = () => {
      if (!wantsPlayingRef.current) {
        setRadioStatus((prev) => (prev === 'error' ? 'error' : 'paused'));
      }
    };

    const onError = () => {
      if (!wantsPlayingRef.current || !audio.getAttribute('src')) return;
      triggerReconnect(900);
    };

    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('stalled', onStalled);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('error', onError);

    return () => {
      wantsPlayingRef.current = false;
      clearAudioTimers();
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('stalled', onStalled);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('error', onError);
    };
  }, [clearAudioTimers, connectStationStream]);

  useEffect(() => {
    volumeStateRef.current = { volume, muted };
    if (audioRef.current) {
      audioRef.current.volume = muted ? 0 : volume;
    }
  }, [volume, muted]);

  const playStation = useCallback(
    async (station: RadioStation) => {
      const audio = audioRef.current;
      if (!audio) return;

      if (activeStation?.id === station.id && (radioStatus === 'playing' || radioStatus === 'loading')) {
        wantsPlayingRef.current = false;
        clearAudioTimers();
        playSessionRef.current++;
        audio.pause();
        setRadioStatus('paused');
        return;
      }

      clearAudioTimers();
      const sessionId = ++playSessionRef.current;
      wantsPlayingRef.current = true;
      reconnectAttemptsRef.current = 0;
      activeStationRef.current = station;
      setActiveStation(station);
      setRadioStatus('loading');

      await connectStationStream(station, sessionId, false);
    },
    [activeStation, radioStatus, clearAudioTimers, connectStationStream],
  );

  const togglePlayCurrent = useCallback(() => {
    if (!activeStation) return;
    if (radioStatus === 'playing' || radioStatus === 'loading') {
      wantsPlayingRef.current = false;
      clearAudioTimers();
      playSessionRef.current++;
      audioRef.current?.pause();
      setRadioStatus('paused');
    } else {
      void playStation(activeStation);
    }
  }, [activeStation, radioStatus, clearAudioTimers, playStation]);

  const stepStation = useCallback(
    (delta: number) => {
      if (stations.length === 0) return;
      const idx = activeStation ? stations.findIndex((s) => s.id === activeStation.id) : 0;
      const nextIdx = (idx + delta + stations.length) % stations.length;
      void playStation(stations[nextIdx]);
    },
    [stations, activeStation, playStation],
  );

  const toggleFavStation = (id: string) => {
    setFavStations((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      localStorage.setItem('m2a_fav_stations', JSON.stringify(next));
      return next;
    });
  };

  const openStationPage = useCallback(
    (station: RadioStation, autoPlay = true) => {
      navigate(`/radio/listen/${encodeURIComponent(station.id)}`);
      if (autoPlay && (activeStation?.id !== station.id || radioStatus !== 'playing')) {
        void playStation(station);
      }
    },
    [navigate, activeStation, radioStatus, playStation],
  );

  const tuneLiveRadio = () => {
    const target = activeStation || stations.find((s) => s.featured) || stations[0];
    if (target) {
      openStationPage(target, true);
    } else {
      navigate('/radio');
    }
  };

  // Dynamic per-station and per-route SEO meta & JSON-LD structured data
  useEffect(() => {
    const origin = window.location.origin;

    if (route.page === 'listen') {
      const st =
        stations.find((s) => s.id === route.stationId) ||
        (resolvedListenStation?.id === route.stationId ? resolvedListenStation : null);
      const canonicalUrl = `${origin}/radio/listen/${encodeURIComponent(route.stationId)}`;

      if (st) {
        const title = `${st.name} (${st.frequency}) — Live ${st.country} Radio | marketing2advertising`;
        const description = `Listen live to ${st.name} (${st.frequency}) from ${st.region}, ${st.country}. Stream ${st.genre} online free at ${st.bitrate} kbps on marketing2advertising.`;
        updateDocumentSeo({
          title,
          description,
          canonicalUrl,
          ogType: 'music.radio_station',
          jsonLd: {
            '@context': 'https://schema.org',
            '@type': 'RadioStation',
            name: st.name,
            broadcastFrequency: st.frequency,
            genre: st.genre,
            areaServed: {
              '@type': 'Country',
              name: st.country,
            },
            address: {
              '@type': 'PostalAddress',
              addressLocality: st.region,
              addressCountry: st.countryCode,
            },
            url: canonicalUrl,
            potentialAction: {
              '@type': 'ListenAction',
              target: canonicalUrl,
            },
          },
        });
      } else {
        const readableName = route.stationId
          .replace(/^rad-(?:[a-z]{2}-)?/i, '')
          .replace(/-/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase());
        updateDocumentSeo({
          title: `${readableName} — Live Radio Stream | marketing2advertising`,
          description: `Stream ${readableName} live online on marketing2advertising.`,
          canonicalUrl,
          ogType: 'music.radio_station',
          jsonLd: {
            '@context': 'https://schema.org',
            '@type': 'RadioStation',
            name: readableName,
            url: canonicalUrl,
          },
        });
      }
      return;
    }

    if (route.page === 'radio') {
      const activeCountry = radioCountries.find((c) => c.code === radioCountryFilter);
      const title = activeCountry
        ? `${activeCountry.name} Live Radio Stations (${activeCountry.count}) | marketing2advertising`
        : 'Live International FM Radio Stations | marketing2advertising';
      const description = activeCountry
        ? `Stream ${activeCountry.count} live FM and digital radio stations from ${activeCountry.name} online free on marketing2advertising.`
        : 'Browse and listen to over 1,600 live FM and digital radio stations across 18 countries with dedicated station pages.';
      updateDocumentSeo({
        title,
        description,
        canonicalUrl: `${origin}/radio/`,
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: title,
          description,
          url: `${origin}/radio/`,
        },
      });
      return;
    }

    if (route.page === 'favorites') {
      updateDocumentSeo({
        title: 'Saved Radio Stations | marketing2advertising',
        description: 'Quick access to your bookmarked FM and digital radio stations on marketing2advertising.',
        canonicalUrl: `${origin}/radio/favorites`,
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: 'Saved Radio Stations',
          url: `${origin}/radio/favorites`,
        },
      });
      return;
    }

    if (route.page === 'install') {
      updateDocumentSeo({
        title: 'Install M2A Radio App | marketing2advertising',
        description: 'Install marketing2advertising on your phone or desktop for instant one-tap live FM radio streaming.',
        canonicalUrl: `${origin}/radio/install`,
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: 'Install marketing2advertising App',
          url: `${origin}/radio/install`,
        },
      });
      return;
    }

    if (route.page === 'policy') {
      const policyTitle =
        route.policy === 'privacy-policy'
          ? 'Privacy Policy'
          : route.policy === 'terms-and-conditions'
            ? 'Terms & Conditions'
            : 'Affiliate Disclosure';
      updateDocumentSeo({
        title: `${policyTitle} | marketing2advertising`,
        description: `${policyTitle} for marketing2advertising live international FM radio streaming platform.`,
        canonicalUrl: `${origin}/radio/${route.policy}`,
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: policyTitle,
          url: `${origin}/radio/${route.policy}`,
        },
      });
      return;
    }

    updateDocumentSeo({
      title: 'marketing2advertising — Live International FM Radio Stations',
      description:
        'Listen to live FM and digital radio stations from Uganda and across the globe. Stream local broadcasts free on dedicated station pages.',
      canonicalUrl: `${origin}/radio/`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: 'marketing2advertising',
        url: `${origin}/radio/`,
        applicationCategory: 'MultimediaApplication',
        operatingSystem: 'All',
        description: 'Stream live FM and digital radio stations from Uganda and around the world.',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
      },
    });
  }, [route, stations, resolvedListenStation, radioCountries, radioCountryFilter]);

  // Filtered radio stations by country and search query
  const filteredStations = useMemo(() => {
    return stations.filter((s) => {
      if (radioCountryFilter === 'FAVORITES') {
        if (!favStations.includes(s.id)) return false;
      } else if (radioCountryFilter !== 'ALL') {
        if (s.countryCode !== radioCountryFilter) return false;
      }

      if (radioQuery.trim()) {
        const q = radioQuery.toLowerCase();
        return (
          s.name.toLowerCase().includes(q) ||
          s.country.toLowerCase().includes(q) ||
          s.region.toLowerCase().includes(q) ||
          s.genre.toLowerCase().includes(q) ||
          s.frequency.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [stations, radioCountryFilter, radioQuery, favStations]);

  const savedStationsList = useMemo(
    () => stations.filter((s) => favStations.includes(s.id)),
    [stations, favStations],
  );

  // Diverse multi-country featured stations for Home
  const homeFeaturedStations = useMemo(() => {
    const byCountry = new Map<string, RadioStation[]>();
    for (const s of stations) {
      const list = byCountry.get(s.countryCode) || [];
      list.push(s);
      byCountry.set(s.countryCode, list);
    }
    const picked: RadioStation[] = [];
    const seen = new Set<string>();
    // Round-robin 1 station per country first for true international variety
    for (let round = 0; round < 3 && picked.length < 12; round++) {
      for (const list of byCountry.values()) {
        const cand = list[round];
        if (cand && !seen.has(cand.id)) {
          seen.add(cand.id);
          picked.push(cand);
          if (picked.length >= 12) break;
        }
      }
    }
    return picked;
  }, [stations]);

  const renderRadioRow = (station: RadioStation) => {
    const isCurrent = activeStation?.id === station.id;
    const isPlaying = isCurrent && radioStatus === 'playing';
    const isFav = favStations.includes(station.id);

    return (
      <div
        key={station.id}
        className={`group flex items-center justify-between gap-3 p-3 rounded-2xl border transition-all duration-150 ${
          isCurrent
            ? 'border-orange-500/60 bg-zinc-900/90'
            : 'border-zinc-800/80 bg-zinc-900/35 hover:border-zinc-700 hover:bg-zinc-900/70'
        }`}
      >
        <button
          onClick={() => openStationPage(station)}
          className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
        >
          <StationLogo
            stationId={station.id}
            name={station.name}
            hasIcon={station.hasIcon}
            isPlaying={isPlaying}
            sizeClass="w-11 h-11 rounded-xl"
            iconClass="w-4 h-4"
          />

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono-tabular text-xs text-orange-400 shrink-0">
                {station.frequency}
              </span>
              <span className="text-sm font-semibold text-zinc-100 group-hover:text-orange-400 transition-colors truncate">
                {station.name}
              </span>
            </div>
            <p className="text-xs text-zinc-400 truncate mt-0.5">
              {station.region}, {station.country} <span aria-hidden="true">·</span> {station.genre}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => void playStation(station)}
            aria-label={isPlaying ? `Pause ${station.name}` : `Play ${station.name}`}
            title={isPlaying ? 'Pause stream' : 'Quick play stream'}
            className={`min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
              isPlaying
                ? 'text-zinc-950 bg-orange-500 hover:bg-orange-400'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/80'
            }`}
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
          </button>

          <button
            onClick={() => toggleFavStation(station.id)}
            aria-label={isFav ? `Remove ${station.name} from favorites` : `Save ${station.name}`}
            className={`min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
              isFav ? 'text-orange-400 bg-orange-500/10' : 'text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800/80'
            }`}
          >
            <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div id="top" className="min-h-screen bg-[#09090B] text-zinc-100 pb-24">
      {/* Strict 1-Row 3-Zone Top Bar */}
      <header className="sticky top-0 z-50 border-b border-zinc-800/80 bg-[#09090B]/90 backdrop-blur-xl">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-4 md:gap-8">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="/radio/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
            className="font-display text-base sm:text-lg font-bold tracking-tight text-zinc-100 whitespace-nowrap shrink-0"
          >
            marketing2advertising
          </a>

          {/* Zone 2: Clean Single-Line Nav Links + Apps Menu */}
          <nav aria-label="Primary" className="hidden md:flex items-center gap-6 text-sm font-medium">
            <a
              href="/radio/"
              onClick={(e) => {
                e.preventDefault();
                navigate('/');
              }}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                route.page === 'home' ? 'text-zinc-50' : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Home
            </a>
            <a
              href="/radio/"
              onClick={(e) => {
                e.preventDefault();
                navigate('/radio');
              }}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                route.page === 'radio' || route.page === 'listen'
                  ? 'text-orange-400'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Live Radio
            </a>
            <a
              href="/radio/favorites"
              onClick={(e) => {
                e.preventDefault();
                navigate('/favorites');
              }}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                route.page === 'favorites' ? 'text-orange-400' : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Favorites
            </a>

            <div ref={menuContainerRef} className="relative">
              <button
                type="button"
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                onClick={() => setMenuOpen((o) => !o)}
                className={`inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  menuOpen || route.page === 'install'
                    ? 'text-orange-400'
                    : 'text-zinc-300 hover:text-zinc-50'
                }`}
              >
                Apps
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${menuOpen ? 'rotate-180' : ''}`} />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full mt-3 w-[460px] rounded-2xl border border-zinc-800 bg-[#0D0D11] shadow-2xl p-3.5 z-50"
                >
                  <div className="mb-2.5 pb-2.5 border-b border-zinc-800/80">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void handleInstallApp()}
                      className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-orange-500/10 hover:bg-orange-500/20 border border-orange-500/30 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Download className="w-4 h-4 text-orange-400 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-zinc-100">
                            {isInstalled ? 'App Installed' : 'Install App'}
                          </p>
                          <p className="text-[11px] text-zinc-400 truncate">
                            {isInstalled
                              ? 'Running in standalone app mode'
                              : 'Add marketing2advertising to your device'}
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {M2A_MENU_LINKS.map((item) => (
                      <a
                        key={item.href}
                        role="menuitem"
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setMenuOpen(false)}
                        className="group flex items-start gap-2.5 p-2.5 rounded-xl hover:bg-zinc-900 transition-colors"
                      >
                        <span className="mt-0.5 text-zinc-400 group-hover:text-orange-400 transition-colors shrink-0">
                          {renderMenuIcon(item.iconKey, 'w-4 h-4')}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-zinc-100 group-hover:text-orange-400 transition-colors flex items-center gap-1 truncate">
                            <span className="truncate">{item.label}</span>
                            <ArrowUpRight className="w-3 h-3 text-zinc-500 shrink-0" />
                          </p>
                          <p className="text-[11px] text-zinc-500 truncate">{item.description}</p>
                        </div>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </nav>

          {/* Zone 3: Single Primary Action + Mobile Menu Trigger */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={tuneLiveRadio}
              className="px-3.5 py-2 sm:px-4 sm:py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Tune Live Radio
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="md:hidden min-w-[44px] min-h-[44px] rounded-xl border border-zinc-800 bg-zinc-900/90 hover:border-zinc-700 text-zinc-200 flex items-center justify-center transition-colors cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Optimized Mobile Super App Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-zinc-800 bg-[#0B0B0F] max-h-[calc(100dvh-3.5rem)] overflow-y-auto px-4 pt-4 pb-24 space-y-6 shadow-2xl">
            <button
              type="button"
              onClick={() => void handleInstallApp()}
              className="w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-orange-500/10 hover:bg-orange-500/20 border border-orange-500/30 text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Download className="w-5 h-5 text-orange-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-zinc-100">
                    {isInstalled ? 'App Installed' : 'Install App'}
                  </p>
                  <p className="text-xs text-zinc-400 truncate">
                    {isInstalled
                      ? 'Running in standalone app mode'
                      : 'Add marketing2advertising to your home screen'}
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-orange-400 shrink-0" />
            </button>

            <div>
              <p className="text-xs font-medium text-zinc-400 mb-2.5">Workspace</p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'Home', path: '/', active: route.page === 'home' },
                  { label: 'Live Radio', path: '/radio', active: route.page === 'radio' || route.page === 'listen' },
                  { label: 'Favorites', path: '/favorites', active: route.page === 'favorites' },
                ].map((item) => (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => navigate(item.path)}
                    className={`min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs font-medium text-left transition-colors cursor-pointer ${
                      item.active
                        ? 'bg-zinc-100 text-zinc-950 font-semibold'
                        : 'bg-zinc-900/80 text-zinc-200 border border-zinc-800/80 hover:border-zinc-700'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {radioCountries.length > 0 && (
              <div>
                <p className="text-xs font-medium text-zinc-400 mb-2.5">Top Radio Countries</p>
                <div className="grid grid-cols-2 gap-2">
                  {radioCountries.slice(0, 6).map((c) => (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => {
                        setRadioCountryFilter(c.code);
                        navigate('/radio');
                      }}
                      className="min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-zinc-800/80 bg-zinc-900/50 text-xs text-zinc-200 hover:border-zinc-700 cursor-pointer"
                    >
                      <span className="truncate font-medium">{c.name}</span>
                      <span className="font-mono-tabular text-[11px] text-zinc-400 ml-2">{c.count}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <p className="text-xs font-medium text-zinc-400 mb-2.5">M2A Apps & Services</p>
              <div className="grid grid-cols-2 gap-2">
                {M2A_MENU_LINKS.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setMobileMenuOpen(false)}
                    className="min-h-[44px] flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-zinc-800/80 bg-zinc-900/50 hover:border-zinc-700 text-zinc-200 transition-colors min-w-0"
                  >
                    <span className="text-orange-400 shrink-0">
                      {renderMenuIcon(item.iconKey, 'w-4 h-4')}
                    </span>
                    <span className="text-xs font-medium truncate flex-1">{item.label}</span>
                    <ArrowUpRight className="w-3 h-3 text-zinc-500 shrink-0" />
                  </a>
                ))}
              </div>
            </div>
          </div>
        )}
      </header>

      <div className="max-w-[1440px] mx-auto flex items-start">
        {/* Desktop Super App Left Navigation & Apps Rail */}
        <aside
          aria-label="Super App Launcher"
          className="hidden lg:flex lg:flex-col w-60 shrink-0 sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto border-r border-zinc-800/80 px-3.5 py-6 justify-between gap-6 bg-[#09090B]"
        >
          <div className="space-y-6">
            <div>
              <p className="px-2.5 text-xs font-medium text-zinc-500 mb-2">Studio</p>
              <div className="space-y-1">
                {[
                  { label: 'Home', path: '/', active: route.page === 'home', count: '' },
                  {
                    label: 'Live Radio',
                    path: '/radio',
                    active: route.page === 'radio' || route.page === 'listen',
                    count: stations.length > 0 ? String(stations.length) : '',
                  },
                  {
                    label: 'Favorites',
                    path: '/favorites',
                    active: route.page === 'favorites',
                    count: savedStationsList.length > 0 ? String(savedStationsList.length) : '',
                  },
                ].map((navItem) => (
                  <button
                    key={navItem.path}
                    type="button"
                    onClick={() => navigate(navItem.path)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                      navItem.active
                        ? 'bg-zinc-900 text-orange-400 border border-zinc-800'
                        : 'text-zinc-300 hover:bg-zinc-900/60 hover:text-zinc-100 border border-transparent'
                    }`}
                  >
                    <span className="truncate">{navItem.label}</span>
                    {navItem.count && (
                      <span className="font-mono-tabular text-[11px] text-zinc-500">{navItem.count}</span>
                    )}
                  </button>
                ))}
              </div>
            </div>

            {radioCountries.length > 0 && (
              <div>
                <div className="px-2.5 flex items-center justify-between mb-2">
                  <p className="text-xs font-medium text-zinc-500">Countries</p>
                  <button
                    type="button"
                    onClick={() => {
                      setRadioCountryFilter('ALL');
                      navigate('/radio');
                    }}
                    className="text-[11px] text-orange-400 hover:text-orange-300 cursor-pointer"
                  >
                    All ({radioCountries.length})
                  </button>
                </div>
                <div className="space-y-0.5">
                  {radioCountries.slice(0, 7).map((c) => {
                    const isCountryActive = route.page === 'radio' && radioCountryFilter === c.code;
                    return (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() => {
                          setRadioCountryFilter(c.code);
                          navigate('/radio');
                        }}
                        className={`w-full flex items-center justify-between px-3 py-1.5 rounded-xl text-xs transition-colors cursor-pointer ${
                          isCountryActive
                            ? 'bg-zinc-900 text-zinc-100 font-semibold'
                            : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900/50'
                        }`}
                      >
                        <span className="truncate">{c.name}</span>
                        <span className="font-mono-tabular text-[11px] text-zinc-500">{c.count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <p className="px-2.5 text-xs font-medium text-zinc-500 mb-2">M2A Apps</p>
              <div className="space-y-0.5">
                {M2A_MENU_LINKS.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl text-xs text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900/50 transition-colors"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className="text-zinc-500 group-hover:text-orange-400 transition-colors shrink-0">
                        {renderMenuIcon(item.iconKey, 'w-3.5 h-3.5')}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </span>
                    <ArrowUpRight className="w-3 h-3 text-zinc-600 group-hover:text-zinc-400 shrink-0" />
                  </a>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleInstallApp()}
            className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-orange-500/30 bg-orange-500/10 hover:bg-orange-500/20 text-xs font-semibold text-orange-300 transition-colors cursor-pointer shrink-0"
          >
            <span className="flex items-center gap-2">
              {isInstalled ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
              {isInstalled ? 'App Installed' : 'Install App'}
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </aside>

        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-10">
        {/* ================================================================ */}
        {/* ROUTE: HOME PAGE (Super App Hub: M2A Suite + Live Radio)         */}
        {/* ================================================================ */}
        {route.page === 'home' && (
          <>
            <section className="pt-8 sm:pt-12 pb-10">
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 lg:gap-8 items-stretch">
                <div className="xl:col-span-7 flex flex-col justify-between py-1">
                  <div className="space-y-4">
                    <p className="text-xs font-medium text-orange-400">
                      Live FM Broadcasts · Global Tuner · M2A Suite
                    </p>
                    <h1
                      className="font-display font-bold tracking-tight text-zinc-50 leading-[1.06]"
                      style={{ fontSize: 'clamp(2.25rem, 3.8vw, 3.45rem)', textWrap: 'balance' }}
                    >
                      One super app for live international FM radio and M2A tools.
                    </h1>
                    <p className="text-base text-zinc-400 max-w-xl leading-relaxed">
                      Stream live FM and digital radio stations across Uganda and the world, each with its own dedicated page.
                    </p>
                  </div>

                  <div className="pt-7 flex flex-wrap items-center gap-5">
                    <button
                      onClick={() => navigate('/radio')}
                      className="min-h-[44px] inline-flex items-center gap-2.5 px-6 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-sm transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Radio className="w-4 h-4" />
                      Open Live Radio
                    </button>

                    <button
                      onClick={() => navigate('/favorites')}
                      className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-medium text-zinc-300 hover:text-zinc-50 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Saved Stations
                      <ArrowRight className="w-4 h-4 text-zinc-400" />
                    </button>
                  </div>
                </div>

                {/* Right: 16:9 Studio Hero Deck */}
                <div className="xl:col-span-5">
                  <div className="relative h-full min-h-[260px] sm:min-h-[320px] rounded-2xl overflow-hidden border border-zinc-800 bg-zinc-900">
                    <img
                      src="/radio/src/assets/images/radio_studio_deck_1796278989035.jpg"
                      alt="marketing2advertising live FM radio broadcast console"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />

                    <div className="absolute bottom-0 inset-x-0 p-5 flex items-end justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {activeStation && (
                          <button
                            type="button"
                            onClick={() => openStationPage(activeStation, false)}
                            className="shrink-0 cursor-pointer"
                            title="Open Station Page"
                          >
                            <StationLogo
                              stationId={activeStation.id}
                              name={activeStation.name}
                              hasIcon={activeStation.hasIcon}
                              isPlaying={radioStatus === 'playing'}
                              sizeClass="w-11 h-11 rounded-xl"
                            />
                          </button>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-mono-tabular text-orange-400 mb-0.5">
                            {radioStatus === 'playing' ? 'ON AIR NOW' : 'FEATURED STATION'}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              if (activeStation) {
                                openStationPage(activeStation, false);
                              } else {
                                navigate('/radio');
                              }
                            }}
                            className="font-display text-lg font-semibold text-zinc-50 hover:text-orange-400 transition-colors truncate text-left block max-w-full cursor-pointer"
                          >
                            {activeStation ? activeStation.name : 'Capital FM 91.3'}
                          </button>
                          <p className="text-xs text-zinc-300 font-mono-tabular truncate">
                            {activeStation
                              ? `${activeStation.frequency} · ${activeStation.country} · ${activeStation.bitrate} kbps`
                              : '91.3 FM · Uganda · 128 kbps'}
                          </p>
                        </div>
                      </div>

                      <button
                        onClick={togglePlayCurrent}
                        aria-label={radioStatus === 'playing' ? 'Pause broadcast' : 'Play broadcast'}
                        className="w-12 h-12 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                      >
                        {radioStatus === 'loading' ? (
                          <Loader2 className="w-5 h-5 animate-spin" />
                        ) : radioStatus === 'playing' ? (
                          <Pause className="w-5 h-5 fill-current" />
                        ) : (
                          <Play className="w-5 h-5 fill-current ml-0.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* 3-Column Studio Strip */}
              <div className="mt-7 grid grid-cols-1 sm:grid-cols-3 border border-zinc-800/85 rounded-2xl bg-zinc-900/35 divide-y sm:divide-y-0 sm:divide-x divide-zinc-800/80">
                <div className="p-5">
                  <p className="text-2xl font-display font-bold font-mono-tabular text-zinc-100">
                    {stations.length > 0 ? `${stations.length}+` : '1,600+'}
                  </p>
                  <p className="text-xs text-zinc-400 mt-1">Live FM & Digital Channels</p>
                </div>
                <div className="p-5">
                  <p className="text-2xl font-display font-bold font-mono-tabular text-zinc-100">
                    {radioCountries.length > 0 ? `${radioCountries.length}` : '18'}
                  </p>
                  <p className="text-xs text-zinc-400 mt-1">Countries Broadcasting Live</p>
                </div>
                <div className="p-5">
                  <p className="text-2xl font-display font-bold font-mono-tabular text-zinc-100">
                    {M2A_MENU_LINKS.length}
                  </p>
                  <p className="text-xs text-zinc-400 mt-1">Integrated M2A Apps & Tools</p>
                </div>
              </div>
            </section>

            {/* Super App Section 01: M2A Apps & Services Launcher */}
            <section className="py-9 border-t border-zinc-800/80">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-50">
                    01. M2A Super App Suite
                  </h2>
                  <p className="text-sm text-zinc-400 mt-1">
                    Launch TV, movies, automation tools, and partner services from one hub.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleInstallApp()}
                  className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-orange-500/30 bg-orange-500/10 hover:bg-orange-500/20 text-xs font-semibold text-orange-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isInstalled ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                  {isInstalled ? 'App Installed' : 'Install App'}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                {M2A_MENU_LINKS.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group rounded-2xl border border-zinc-800/85 bg-zinc-900/35 hover:border-orange-500/40 hover:bg-zinc-900/75 p-4 flex flex-col justify-between gap-3 transition-all duration-150"
                  >
                    <div className="flex items-center justify-between">
                      <span className="w-10 h-10 rounded-xl bg-zinc-800/80 group-hover:bg-orange-500/15 text-zinc-300 group-hover:text-orange-400 flex items-center justify-center transition-colors">
                        {renderMenuIcon(item.iconKey, 'w-4 h-4')}
                      </span>
                      <ArrowUpRight className="w-4 h-4 text-zinc-600 group-hover:text-orange-400 transition-colors" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-zinc-100 group-hover:text-orange-400 transition-colors truncate">
                        {item.label}
                      </p>
                      <p className="text-xs text-zinc-400 truncate mt-0.5">{item.description}</p>
                    </div>
                  </a>
                ))}
              </div>
            </section>

            {/* Super App Section 02: Broadcast Countries Explorer */}
            {radioCountries.length > 0 && (
              <section className="py-9 border-t border-zinc-800/80">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
                  <div>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-50">
                      02. Broadcast Countries
                    </h2>
                    <p className="text-sm text-zinc-400 mt-1">
                      Select any country to browse its live radio stations.
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setRadioCountryFilter('ALL');
                      navigate('/radio');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-400 hover:text-orange-300 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Browse All Countries
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
                  {radioCountries.slice(0, 12).map((c) => (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => {
                        setRadioCountryFilter(c.code);
                        navigate('/radio');
                      }}
                      className="group min-h-[44px] rounded-2xl border border-zinc-800/85 bg-zinc-900/35 hover:border-orange-500/40 hover:bg-zinc-900/75 p-3.5 text-left flex items-center justify-between gap-2 transition-all duration-150 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-100 group-hover:text-orange-400 transition-colors truncate">
                          {c.name}
                        </p>
                        <p className="text-[11px] font-mono-tabular text-zinc-400 mt-0.5">
                          {c.count} stations
                        </p>
                      </div>
                      <Globe className="w-4 h-4 text-zinc-600 group-hover:text-orange-400 transition-colors shrink-0" />
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Home Section 03: Featured International Radio Stations */}
            <section className="py-9 border-t border-zinc-800/80">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7">
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-50">
                    03. Featured Radio Stations
                  </h2>
                  <p className="text-sm text-zinc-400 mt-1">
                    Stream popular FM broadcasters live or open any station on its dedicated page.
                  </p>
                </div>
                <button
                  onClick={() => navigate('/radio')}
                  className="text-xs font-medium text-orange-400 hover:text-orange-300 transition-colors cursor-pointer shrink-0"
                >
                  All Radio ({stations.length})
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
                {homeFeaturedStations.slice(0, 8).map((st) => {
                  const isCurrent = activeStation?.id === st.id;
                  const isPlaying = isCurrent && radioStatus === 'playing';
                  return (
                    <div
                      key={`feat-${st.id}`}
                      className={`rounded-2xl border p-4 flex flex-col justify-between gap-4 transition-all duration-150 ${
                        isCurrent
                          ? 'border-orange-500/60 bg-zinc-900/90'
                          : 'border-zinc-800/85 bg-zinc-900/35 hover:border-zinc-700 hover:bg-zinc-900/65'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => openStationPage(st)}
                        className="flex items-start justify-between gap-3 text-left group cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-mono-tabular text-orange-400">
                            Live Radio · {st.frequency}
                          </p>
                          <h3 className="font-display text-lg font-bold text-zinc-100 group-hover:text-orange-400 transition-colors truncate mt-1">
                            {st.name}
                          </h3>
                          <p className="text-xs text-zinc-400 truncate mt-1">
                            {st.country} <span aria-hidden="true">·</span> {st.genre}
                          </p>
                        </div>
                        <StationLogo
                          stationId={st.id}
                          name={st.name}
                          hasIcon={st.hasIcon}
                          isPlaying={isPlaying}
                          sizeClass="w-11 h-11 rounded-xl"
                          iconClass="w-4 h-4"
                        />
                      </button>

                      <div className="flex items-center justify-between gap-2 pt-3 border-t border-zinc-800/80">
                        <button
                          onClick={() => void playStation(st)}
                          className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                            isPlaying
                              ? 'bg-orange-500 text-zinc-950'
                              : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100'
                          }`}
                        >
                          {isPlaying ? (
                            <>
                              <Pause className="w-3.5 h-3.5 fill-current" />
                              Pause
                            </>
                          ) : (
                            <>
                              <Play className="w-3.5 h-3.5 fill-current" />
                              Listen Live
                            </>
                          )}
                        </button>

                        <button
                          onClick={() => openStationPage(st)}
                          className="text-xs font-medium text-zinc-400 hover:text-orange-400 transition-colors cursor-pointer"
                        >
                          Station Page
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Visible High-Engagement Ad Placement on Home */}
            <div className="py-2">
              <AdSenseUnit variant="banner" />
            </div>

            {/* Home Section 04: Live FM Broadcasts Directory Strip */}
            <section className="py-9 border-t border-zinc-800/80">
              <div className="flex items-center justify-between gap-4 mb-6">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-zinc-50">
                    04. Live FM Broadcasts
                  </h2>
                  <p className="text-xs text-zinc-400 mt-1">Top live streams ready to play while you browse.</p>
                </div>
                <button
                  onClick={() => navigate('/radio')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-400 hover:text-orange-300 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Open Live Radio
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {stations.slice(0, 9).map(renderRadioRow)}
              </div>
            </section>
          </>
        )}

        {/* ================================================================ */}
        {/* ROUTE: DEDICATED LIVE RADIO PAGE (/radio)                        */}
        {/* ================================================================ */}
        {route.page === 'radio' && (
          <section className="py-8 sm:py-10">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-6">
              <div>
                <p className="text-xs font-medium text-orange-400 mb-2">
                  International Broadcast Tuner
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-50">
                  Live Radio Stations
                </h1>
                <p className="text-sm text-zinc-400 mt-1.5">
                  Stream live FM and digital broadcasts organized by country—each station opens on its own dedicated page.
                </p>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={radioQuery}
                  onChange={(e) => setRadioQuery(e.target.value)}
                  placeholder="Search station, city, or country..."
                  aria-label="Search radio stations"
                  className="w-full sm:w-72 pl-9 pr-3 py-2.5 text-xs bg-zinc-900 border border-zinc-800 rounded-xl text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-orange-500"
                />
              </div>
            </div>

            {/* Country Filter Strip */}
            <div className="flex items-center sm:flex-wrap gap-1.5 overflow-x-auto sm:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-3 mb-7">
              <button
                onClick={() => setRadioCountryFilter('ALL')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  radioCountryFilter === 'ALL'
                    ? 'bg-zinc-100 text-zinc-950 border-zinc-100'
                    : 'bg-zinc-900/60 text-zinc-400 border-zinc-800 hover:text-zinc-100 hover:border-zinc-700'
                }`}
              >
                All Countries ({stations.length})
              </button>

              {radioCountries.map((c) => (
                <button
                  key={c.code}
                  onClick={() => setRadioCountryFilter(c.code)}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    radioCountryFilter === c.code
                      ? 'bg-zinc-100 text-zinc-950 border-zinc-100'
                      : 'bg-zinc-900/60 text-zinc-400 border-zinc-800 hover:text-zinc-100 hover:border-zinc-700'
                  }`}
                >
                  {c.name} ({c.count})
                </button>
              ))}

              <button
                onClick={() => setRadioCountryFilter('FAVORITES')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  radioCountryFilter === 'FAVORITES'
                    ? 'bg-zinc-100 text-zinc-950 border-zinc-100'
                    : 'bg-zinc-900/60 text-zinc-400 border-zinc-800 hover:text-zinc-100 hover:border-zinc-700'
                }`}
              >
                Favorites ({favStations.length})
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Sticky Vertical/Banner Ad Unit Above Active Studio Deck Spotlight */}
              <div className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
                <AdSenseUnit variant="banner" />

                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 overflow-hidden">
                <div className="aspect-[4/3] relative overflow-hidden bg-zinc-950">
                  <img
                    src={
                      radioStatus === 'playing'
                        ? '/src/assets/images/vinyl_turntable_mix_1796278989091.jpg'
                        : '/src/assets/images/radio_studio_deck_1796278989035.jpg'
                    }
                    alt="Broadcast studio tuner deck"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/20 to-transparent" />
                  <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between">
                    <span className="font-mono-tabular text-xs text-orange-400">
                      {activeStation?.frequency || '91.3 FM'}
                    </span>
                    {radioStatus === 'playing' && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-mono-tabular text-zinc-100">
                        <span className="flex items-end gap-0.5 h-3" aria-hidden="true">
                          <span className="w-0.5 h-full bg-orange-400 animate-eq-1" />
                          <span className="w-0.5 h-full bg-orange-400 animate-eq-2" />
                          <span className="w-0.5 h-full bg-orange-400 animate-eq-3" />
                        </span>
                        ON AIR
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-5 space-y-4">
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeStation) openStationPage(activeStation, false);
                      }}
                      className="font-display text-xl font-bold text-zinc-100 hover:text-orange-400 transition-colors truncate text-left block max-w-full cursor-pointer"
                    >
                      {activeStation?.name || 'Select a station'}
                    </button>
                    <p className="text-xs text-zinc-400 mt-1 font-mono-tabular">
                      {activeStation
                        ? `${activeStation.country} · ${activeStation.genre} · ${activeStation.bitrate} kbps`
                        : 'Live FM & Digital Tuner'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={togglePlayCurrent}
                      disabled={!activeStation}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-zinc-950 font-semibold text-xs transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {radioStatus === 'loading' ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Tuning...
                        </>
                      ) : radioStatus === 'playing' ? (
                        <>
                          <Pause className="w-4 h-4 fill-current" />
                          Pause Stream
                        </>
                      ) : (
                        <>
                          <Play className="w-4 h-4 fill-current" />
                          Play Station
                        </>
                      )}
                    </button>

                    <button
                      onClick={() => stepStation(1)}
                      className="px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Next Dial
                    </button>
                  </div>
                </div>
                </div>
              </div>

              {/* Complete Station Grid */}
              <div className="lg:col-span-8">
                {radiosLoading ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {Array.from({ length: 10 }).map((_, i) => (
                      <div key={i} className="h-20 rounded-2xl border border-zinc-800/70 bg-zinc-900/40 animate-pulse" />
                    ))}
                  </div>
                ) : filteredStations.length === 0 ? (
                  <div className="rounded-2xl border border-zinc-800 bg-zinc-900/30 p-10 text-center">
                    <p className="text-sm text-zinc-400">No stations matched your filter. Try switching to All stations.</p>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {filteredStations.slice(0, radioVisibleLimit).map(renderRadioRow)}
                    </div>

                    {radioVisibleLimit < filteredStations.length && (
                      <div className="mt-8 flex justify-center">
                        <button
                          type="button"
                          onClick={() => setRadioVisibleLimit((n) => n + 48)}
                          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-sm font-medium text-zinc-100 transition-colors cursor-pointer"
                        >
                          Load More Stations ({filteredStations.length - radioVisibleLimit} remaining)
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </section>
        )}

        {/* ================================================================ */}
        {/* ROUTE: DEDICATED RADIO STATION PAGE (/radio/listen/:id)          */}
        {/* ================================================================ */}
        {route.page === 'listen' && (
          <RadioStationPage
            stationId={route.stationId}
            allStations={stations}
            activeStation={activeStation}
            radioStatus={radioStatus}
            volume={volume}
            muted={muted}
            favStations={favStations}
            onNavigateHome={() => navigate('/')}
            onNavigateRadio={(countryCode) => {
              if (countryCode) {
                setRadioCountryFilter(countryCode);
              }
              navigate('/radio');
            }}
            onOpenStation={(st) => openStationPage(st)}
            onToggleStationPlay={(st) => void playStation(st)}
            onStepStation={stepStation}
            onVolumeChange={(v) => {
              setMuted(false);
              setVolume(v);
            }}
            onToggleMute={() => setMuted((m) => !m)}
            onToggleFavorite={toggleFavStation}
            onStationResolved={setResolvedListenStation}
          />
        )}

        {/* ================================================================ */}
        {/* ROUTE: POLICY & DISCLOSURE PAGES                                 */}
        {/* ================================================================ */}
        {route.page === 'policy' && (
          <PolicyPage
            policy={route.policy}
            onNavigateHome={() => navigate('/')}
            onNavigatePolicy={(slug) => navigate(`/${slug}`)}
          />
        )}

        {/* ================================================================ */}
        {/* ROUTE: DEDICATED FAVORITES PAGE (/favorites)                     */}
        {/* ================================================================ */}
        {route.page === 'favorites' && (
          <section className="py-8 sm:py-10">
            <div className="mb-8">
              <p className="text-xs font-medium text-orange-400 mb-2">
                Personal Collection
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-50">
                Your Saved Stations
              </h1>
              <p className="text-sm text-zinc-400 mt-1.5">
                Quick access to your bookmarked FM and digital radio stations.
              </p>
            </div>

            {savedStationsList.length === 0 ? (
              <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/30 p-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-zinc-200">No saved radio stations yet</p>
                  <p className="text-xs text-zinc-400 mt-1">
                    Tap the heart icon on any radio station to bookmark it here.
                  </p>
                </div>
                <button
                  onClick={() => navigate('/radio')}
                  className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-xs font-semibold text-zinc-950 transition-colors cursor-pointer"
                >
                  Browse Radio
                </button>
              </div>
            ) : (
              <div>
                <h2 className="text-xs font-medium text-zinc-400 mb-3">
                  Saved Radio Channels ({savedStationsList.length})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {savedStationsList.map((st) => (
                    <div
                      key={st.id}
                      className="flex items-center justify-between p-3 rounded-2xl border border-zinc-800 bg-zinc-900/40"
                    >
                      <button
                        onClick={() => openStationPage(st)}
                        className="flex items-center gap-3 min-w-0 text-left flex-1 cursor-pointer"
                      >
                        <StationLogo
                          stationId={st.id}
                          name={st.name}
                          hasIcon={st.hasIcon}
                          isPlaying={activeStation?.id === st.id && radioStatus === 'playing'}
                          sizeClass="w-9 h-9 rounded-lg"
                          iconClass="w-4 h-4"
                        />
                        <span className="text-sm font-medium text-zinc-100 hover:text-orange-400 transition-colors truncate">
                          {st.name}
                        </span>
                        <span className="text-xs font-mono-tabular text-zinc-400 shrink-0">{st.frequency}</span>
                      </button>
                      <button
                        onClick={() => toggleFavStation(st.id)}
                        aria-label={`Remove ${st.name}`}
                        className="p-2 text-orange-400 hover:text-zinc-300 cursor-pointer"
                      >
                        <Heart className="w-4 h-4 fill-current" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* ================================================================ */}
        {/* ROUTE: DEDICATED INSTALL APP PAGE (/install)                     */}
        {/* ================================================================ */}
        {route.page === 'install' && (
          <section className="py-10 sm:py-14 max-w-3xl mx-auto">
            <div className="space-y-3 mb-8">
              <p className="text-xs font-medium text-orange-400">
                Progressive Web App
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-50">
                Install marketing2advertising
              </h1>
              <p className="text-sm text-zinc-400">
                Launch Live Radio and the full M2A menu straight from your home screen or desktop dock.
              </p>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 space-y-6">
              {isInstalled ? (
                <div className="flex items-center gap-3 text-emerald-400">
                  <Check className="w-5 h-5 shrink-0" />
                  <p className="text-sm font-medium">
                    marketing2advertising is already installed and running in standalone mode.
                  </p>
                </div>
              ) : isInstallable ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-lg font-bold text-zinc-100">Ready to Install</h2>
                    <p className="text-xs text-zinc-400 mt-1">
                      Your browser supports instant one-click installation.
                    </p>
                  </div>
                  <button
                    onClick={() => void install()}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-xs transition-colors cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Install App Now
                  </button>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="flex items-start gap-3">
                    <Smartphone className="w-5 h-5 text-orange-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <h2 className="font-display text-base font-bold text-zinc-100">
                        {isIOS ? 'Install on iPhone or iPad (Safari)' : 'Install from Your Browser Menu'}
                      </h2>
                      <p className="text-xs text-zinc-400">
                        {isIOS
                          ? 'Open this page in Safari, tap the Share button at the bottom of the screen, and choose "Add to Home Screen".'
                          : 'Click the Install App icon in your browser address bar, or open the browser menu and select "Install marketing2advertising" / "Add to Home Screen".'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-4 border-t border-zinc-800/80 flex flex-wrap items-center gap-3">
                <button
                  onClick={() => navigate('/')}
                  className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100 transition-colors cursor-pointer"
                >
                  Back to Home
                </button>
                <a
                  href="https://marketing2advertising.com/apps/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-zinc-800 hover:border-zinc-700 text-xs font-medium text-zinc-300 transition-colors"
                >
                  Explore M2A Apps
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </section>
        )}

        {/* Quiet Footer */}
        <footer className="py-10 border-t border-zinc-800/80 space-y-6 text-xs text-zinc-500">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
            <div className="md:col-span-5 space-y-1.5">
              <p className="font-display text-sm font-bold text-zinc-200">marketing2advertising</p>
              <p className="text-zinc-400 max-w-sm">
                Live international FM radio streams from Uganda and across the globe in one studio.
              </p>
              <p className="pt-1">© 2026 marketing2advertising. All rights reserved.</p>
            </div>

            <div className="md:col-span-4 space-y-2.5">
              <p className="text-xs font-medium text-zinc-300">
                Platform
              </p>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <a
                  href="/radio/"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/');
                  }}
                  className="hover:text-zinc-200 transition-colors"
                >
                  Home
                </a>
                <a
                  href="/radio/"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/radio');
                  }}
                  className="hover:text-zinc-200 transition-colors"
                >
                  Live Radio
                </a>
                <a
                  href="/radio/favorites"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/favorites');
                  }}
                  className="hover:text-zinc-200 transition-colors"
                >
                  Favorites
                </a>
                <a
                  href="/radio/sitemap.xml"
                  className="hover:text-zinc-200 transition-colors"
                >
                  Sitemap
                </a>
                <button
                  type="button"
                  onClick={() => void handleInstallApp()}
                  className="text-orange-400 hover:text-orange-300 transition-colors cursor-pointer"
                >
                  Install App
                </button>
              </div>
            </div>

            <div className="md:col-span-3 space-y-2.5">
              <p className="text-xs font-medium text-zinc-300">
                Policies & Disclosures
              </p>
              <ul className="space-y-2">
                <li>
                  <a
                    href="/radio/privacy-policy"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/privacy-policy');
                    }}
                    className={`transition-colors ${
                      route.page === 'policy' && route.policy === 'privacy-policy'
                        ? 'text-orange-400'
                        : 'hover:text-zinc-200'
                    }`}
                  >
                    Privacy Policy
                  </a>
                </li>
                <li>
                  <a
                    href="/radio/terms-and-conditions"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/terms-and-conditions');
                    }}
                    className={`transition-colors ${
                      route.page === 'policy' && route.policy === 'terms-and-conditions'
                        ? 'text-orange-400'
                        : 'hover:text-zinc-200'
                    }`}
                  >
                    Terms & Conditions
                  </a>
                </li>
                <li>
                  <a
                    href="/radio/affiliate-disclosure"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/affiliate-disclosure');
                    }}
                    className={`transition-colors ${
                      route.page === 'policy' && route.policy === 'affiliate-disclosure'
                        ? 'text-orange-400'
                        : 'hover:text-zinc-200'
                    }`}
                  >
                    Affiliate Disclosure
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </footer>
        </main>
      </div>

      {/* Persistent Live Radio Dock */}
      <RadioDock
        station={activeStation}
        status={radioStatus}
        volume={volume}
        muted={muted}
        isFavorite={activeStation ? favStations.includes(activeStation.id) : false}
        onTogglePlay={togglePlayCurrent}
        onPrev={() => stepStation(-1)}
        onNext={() => stepStation(1)}
        onVolumeChange={(v) => {
          setMuted(false);
          setVolume(v);
        }}
        onToggleMute={() => setMuted((m) => !m)}
        onToggleFavorite={toggleFavStation}
        onJumpToDial={() => (activeStation ? openStationPage(activeStation, false) : navigate('/radio'))}
      />
    </div>
  );
}
