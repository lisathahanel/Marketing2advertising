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
  Shuffle,
  Smartphone,
  Tv,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import type { GameItem, RadioPlaybackStatus, RadioStation } from './types.ts';
import { NATIVE_GAMES } from './data/nativeGames.ts';
import { RadioDock } from './components/RadioDock.tsx';
import { RadioStationPage } from './components/RadioStationPage.tsx';
import { GamePlayPage } from './components/GamePlayPage.tsx';
import { PolicyPage, type PolicySlug } from './components/PolicyPage.tsx';
import { ResilientImage } from './components/ResilientImage.tsx';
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
  | { page: 'games' }
  | { page: 'multiplayer' }
  | { page: 'favorites' }
  | { page: 'install' }
  | { page: 'play'; gameId: string }
  | { page: 'policy'; policy: PolicySlug };

const PAGE_SIZE = 36;

function parseRoute(pathname: string): RouteState {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/radio') return { page: 'radio' };
  if (clean === '/games') return { page: 'games' };
  if (clean === '/2-player') return { page: 'multiplayer' };
  if (clean === '/favorites') return { page: 'favorites' };
  if (clean === '/install') return { page: 'install' };
  if (clean === '/privacy-policy') return { page: 'policy', policy: 'privacy-policy' };
  if (clean === '/terms-and-conditions') return { page: 'policy', policy: 'terms-and-conditions' };
  if (clean === '/affiliate-disclosure') return { page: 'policy', policy: 'affiliate-disclosure' };
  if (clean.startsWith('/listen/')) {
    const stationId = decodeURIComponent(clean.slice('/listen/'.length));
    if (stationId) return { page: 'listen', stationId };
  }
  if (clean.startsWith('/play/')) {
    const gameId = decodeURIComponent(clean.slice('/play/'.length));
    if (gameId) return { page: 'play', gameId };
  }
  return { page: 'home' };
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
    if (window.location.pathname !== to) {
      window.history.pushState(null, '', to);
    }
    setRoute(parseRoute(to));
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
  const radioStallTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const radioRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const radioRetryCountRef = useRef(0);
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

  // Games Catalog
  const [games, setGames] = useState<GameItem[]>([]);
  const [gamesTotal, setGamesTotal] = useState(0);
  const [categories, setCategories] = useState<string[]>(['All', 'Arcade', 'Action', 'Puzzle', '2-Player']);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [gameQuery, setGameQuery] = useState('');
  const [gamesLoading, setGamesLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  // Sync category when visiting /2-player vs /games
  useEffect(() => {
    if (route.page === 'multiplayer') {
      setSelectedCategory('2-Player');
    } else if (route.page === 'games' && selectedCategory === '2-Player') {
      setSelectedCategory('All');
    }
  }, [route.page]);

  // Favorites (persisted)
  const [favStations, setFavStations] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('m2a_fav_stations') || '[]') as string[];
    } catch {
      return [];
    }
  });
  const [favGames, setFavGames] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('m2a_fav_games') || '[]') as string[];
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

  // Fetch games whenever category or search changes
  useEffect(() => {
    let cancelled = false;
    setGamesLoading(true);
    const params = new URLSearchParams({
      category: selectedCategory,
      q: gameQuery.trim(),
      offset: '0',
      limit: String(PAGE_SIZE),
    });

    const fetchGames = (attempt = 0) => {
      fetch(`/api/games?${params.toString()}`)
        .then((res) => {
          if (!res.ok) throw new Error('Games fetch failed');
          return res.json() as Promise<{ games: GameItem[]; total: number; categories: string[] }>;
        })
        .then((data) => {
          if (cancelled) return;
          const list = data.games || [];
          if (list.length === 0 && selectedCategory === 'All' && !gameQuery.trim() && attempt < 2) {
            window.setTimeout(() => {
              if (!cancelled) fetchGames(attempt + 1);
            }, 1500);
            return;
          }
          setGames(list);
          setGamesTotal(data.total || 0);
          if (data.categories && data.categories.length > 1) {
            setCategories(data.categories);
          }
          setGamesLoading(false);
        })
        .catch(() => {
          if (cancelled) return;
          if (attempt < 2) {
            window.setTimeout(() => {
              if (!cancelled) fetchGames(attempt + 1);
            }, 1500);
            return;
          }
          setGamesLoading(false);
        });
    };

    fetchGames(0);

    return () => {
      cancelled = true;
    };
  }, [selectedCategory, gameQuery]);

  const loadMoreGames = async () => {
    if (loadingMore || games.length >= gamesTotal) return;
    setLoadingMore(true);
    try {
      const params = new URLSearchParams({
        category: selectedCategory,
        q: gameQuery.trim(),
        offset: String(games.length),
        limit: String(PAGE_SIZE),
      });
      const res = await fetch(`/api/games?${params.toString()}`);
      const data = (await res.json()) as { games: GameItem[] };
      setGames((prev) => [...prev, ...(data.games || [])]);
    } finally {
      setLoadingMore(false);
    }
  };

  // Persistent Audio Element Binding with bounded stream recovery
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'none';
    audioRef.current = audio;

    const clearRecoveryTimers = () => {
      if (radioStallTimerRef.current) clearTimeout(radioStallTimerRef.current);
      if (radioRetryTimerRef.current) clearTimeout(radioRetryTimerRef.current);
      radioStallTimerRef.current = null;
      radioRetryTimerRef.current = null;
    };

    const scheduleRecovery = (delay: number) => {
      if (radioRetryTimerRef.current) return;
      radioRetryTimerRef.current = setTimeout(() => {
        radioRetryTimerRef.current = null;
        if (!audio.src) return;
        if (radioRetryCountRef.current >= 2) {
          setRadioStatus('error');
          return;
        }
        radioRetryCountRef.current += 1;
        setRadioStatus('loading');
        audio.load();
        void audio.play().catch(() => {
          if (radioRetryCountRef.current >= 2) setRadioStatus('error');
          else scheduleRecovery(1800);
        });
      }, delay);
    };

    const onPlaying = () => {
      clearRecoveryTimers();
      radioRetryCountRef.current = 0;
      setRadioStatus('playing');
    };
    const onWaiting = () => {
      setRadioStatus('loading');
      if (!radioStallTimerRef.current) {
        radioStallTimerRef.current = setTimeout(() => {
          radioStallTimerRef.current = null;
          scheduleRecovery(0);
        }, 18000);
      }
    };
    const onStalled = () => {
      setRadioStatus('loading');
      if (!radioStallTimerRef.current) {
        radioStallTimerRef.current = setTimeout(() => {
          radioStallTimerRef.current = null;
          scheduleRecovery(0);
        }, 18000);
      }
    };
    const onPause = () => {
      setRadioStatus((prev) => (prev === 'error' ? 'error' : 'paused'));
    };
    const onError = () => {
      setRadioStatus('loading');
      scheduleRecovery(1500);
    };

    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('stalled', onStalled);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('error', onError);

    return () => {
      clearRecoveryTimers();
      audio.pause();
      audio.src = '';
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('stalled', onStalled);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('error', onError);
    };
  }, []);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = muted ? 0 : volume;
    }
  }, [volume, muted]);

  const playStation = useCallback(
    async (station: RadioStation) => {
      const audio = audioRef.current;
      if (!audio) return;

      if (activeStation?.id === station.id && radioStatus === 'playing') {
        audio.pause();
        setRadioStatus('paused');
        return;
      }

      if (radioStallTimerRef.current) clearTimeout(radioStallTimerRef.current);
      if (radioRetryTimerRef.current) clearTimeout(radioRetryTimerRef.current);
      radioStallTimerRef.current = null;
      radioRetryTimerRef.current = null;
      radioRetryCountRef.current = 0;
      setActiveStation(station);
      setRadioStatus('loading');

      try {
        audio.pause();
        audio.src = `${station.streamPath}?t=${Date.now()}`;
        audio.volume = muted ? 0 : volume;
        await audio.play();
        setRadioStatus('playing');
      } catch {
        setRadioStatus('error');
      }
    },
    [activeStation, radioStatus, muted, volume],
  );

  const togglePlayCurrent = useCallback(() => {
    if (!activeStation) return;
    if (radioStatus === 'playing') {
      audioRef.current?.pause();
      setRadioStatus('paused');
    } else {
      void playStation(activeStation);
    }
  }, [activeStation, radioStatus, playStation]);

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

  const toggleFavGame = (id: string) => {
    setFavGames((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      localStorage.setItem('m2a_fav_games', JSON.stringify(next));
      return next;
    });
  };

  const openGamePage = useCallback(
    (game: GameItem) => {
      navigate(`/play/${encodeURIComponent(game.id)}`);
    },
    [navigate],
  );

  const openStationPage = useCallback(
    (station: RadioStation, autoPlay = true) => {
      navigate(`/listen/${encodeURIComponent(station.id)}`);
      if (autoPlay && (activeStation?.id !== station.id || radioStatus !== 'playing')) {
        void playStation(station);
      }
    },
    [navigate, activeStation, radioStatus, playStation],
  );

  const startLiveMix = () => {
    const featured = stations.find((s) => s.featured) || stations[0];
    if (featured && radioStatus !== 'playing') {
      void playStation(featured);
    }
    const pool = games.length > 0 ? games : NATIVE_GAMES;
    const pick = pool[Math.floor(Math.random() * Math.min(pool.length, 16))];
    if (pick) openGamePage(pick);
  };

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

  const savedGamesList = useMemo(() => {
    const combined = [...NATIVE_GAMES, ...games];
    const seen = new Set<string>();
    return combined.filter((g) => {
      if (!favGames.includes(g.id) || seen.has(g.id)) return false;
      seen.add(g.id);
      return true;
    });
  }, [games, favGames]);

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
    for (let round = 0; round < 3 && picked.length < 8; round++) {
      for (const list of byCountry.values()) {
        const cand = list[round];
        if (cand && !seen.has(cand.id)) {
          seen.add(cand.id);
          picked.push(cand);
          if (picked.length >= 8) break;
        }
      }
    }
    return picked;
  }, [stations]);

  // Mixed home items: interleave live radio stations & playable games together
  const mixedSpotlight = useMemo(() => {
    const topRadios = homeFeaturedStations.slice(0, 6);
    const topGames = [...NATIVE_GAMES, ...games].slice(0, 10);
    const mixed: Array<
      | { kind: 'radio'; item: RadioStation }
      | { kind: 'game'; item: GameItem }
    > = [];
    const maxLen = Math.max(topRadios.length, topGames.length);
    for (let i = 0; i < maxLen; i++) {
      if (i < topGames.length) mixed.push({ kind: 'game', item: topGames[i] });
      if (i % 2 === 0 && Math.floor(i / 2) < topRadios.length) {
        mixed.push({ kind: 'radio', item: topRadios[Math.floor(i / 2)] });
      }
    }
    return mixed.slice(0, 12);
  }, [homeFeaturedStations, games]);

  const renderGameCard = (game: GameItem) => {
    const isFav = favGames.includes(game.id);
    return (
      <div
        key={game.id}
        className="group rounded-xl border border-zinc-800/90 bg-zinc-900/40 hover:border-zinc-700 transition-colors overflow-hidden flex flex-col"
      >
        <button
          onClick={() => openGamePage(game)}
          className="aspect-[4/3] relative overflow-hidden bg-zinc-950 cursor-pointer w-full"
        >
          <ResilientImage
            src={game.thumbPath}
            alt={game.title}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-end justify-end p-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500 text-zinc-950 text-xs font-semibold">
              <Play className="w-3.5 h-3.5 fill-current" />
              Play
            </span>
          </div>
        </button>

        <div className="p-3.5 flex items-start justify-between gap-2">
          <button
            onClick={() => openGamePage(game)}
            className="min-w-0 text-left flex-1 cursor-pointer"
          >
            <h3 className="text-sm font-semibold text-zinc-100 truncate group-hover:text-orange-400 transition-colors">
              {game.title}
            </h3>
            <p className="text-xs text-zinc-400 truncate mt-0.5">
              {game.category} <span aria-hidden="true">·</span>{' '}
              {game.isMultiplayer ? 'Multiplayer' : 'Instant Play'}
            </p>
          </button>

          <button
            onClick={() => toggleFavGame(game.id)}
            aria-label={isFav ? `Remove ${game.title} from favorites` : `Favorite ${game.title}`}
            className={`p-1.5 rounded-lg transition-colors shrink-0 cursor-pointer ${
              isFav ? 'text-orange-400' : 'text-zinc-500 hover:text-zinc-200'
            }`}
          >
            <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>
    );
  };

  const renderRadioRow = (station: RadioStation) => {
    const isCurrent = activeStation?.id === station.id;
    const isPlaying = isCurrent && radioStatus === 'playing';
    const isFav = favStations.includes(station.id);

    return (
      <div
        key={station.id}
        className={`group flex items-center justify-between gap-3 p-3.5 rounded-xl border transition-colors ${
          isCurrent
            ? 'border-orange-500/60 bg-zinc-900/90'
            : 'border-zinc-800/80 bg-zinc-900/30 hover:border-zinc-700 hover:bg-zinc-900/60'
        }`}
      >
        <button
          onClick={() => openStationPage(station)}
          className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
        >
          <div
            className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
              isPlaying
                ? 'bg-orange-500 text-zinc-950'
                : isCurrent
                  ? 'bg-orange-500/20 text-orange-400'
                  : 'bg-zinc-800 text-zinc-300 group-hover:bg-zinc-700'
            }`}
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </div>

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
              {station.country} <span aria-hidden="true">·</span> {station.genre} <span aria-hidden="true">·</span>{' '}
              <span className="font-mono-tabular">{station.bitrate} kbps</span>
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => void playStation(station)}
            aria-label={isPlaying ? `Pause ${station.name}` : `Play ${station.name}`}
            title={isPlaying ? 'Pause stream' : 'Quick play stream'}
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              isPlaying ? 'text-orange-400 bg-orange-500/10' : 'text-zinc-500 hover:text-zinc-200'
            }`}
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            onClick={() => toggleFavStation(station.id)}
            aria-label={isFav ? `Remove ${station.name} from favorites` : `Save ${station.name}`}
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              isFav ? 'text-orange-400' : 'text-zinc-500 hover:text-zinc-200'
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
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-50 border-b border-zinc-800/80 bg-[#09090B]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-3 md:gap-8">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
            className="font-display text-base sm:text-lg font-bold tracking-tight text-zinc-100 whitespace-nowrap truncate"
          >
            marketing2advertising
          </a>

          {/* Zone 2: Clean Single-Line Nav Links + More Menu */}
          <nav aria-label="Primary" className="hidden md:flex items-center gap-6 text-sm font-medium">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate('/');
              }}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                route.page === 'home' ? 'text-zinc-50' : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Home Mix
            </a>
            <a
              href="/radio"
              onClick={(e) => {
                e.preventDefault();
                navigate('/radio');
              }}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                route.page === 'radio' || route.page === 'listen' ? 'text-orange-400' : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Live Radio
            </a>
            <a
              href="/games"
              onClick={(e) => {
                e.preventDefault();
                navigate('/games');
              }}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                route.page === 'games' || route.page === 'play'
                  ? 'text-orange-400'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Games
            </a>
            <a
              href="/2-player"
              onClick={(e) => {
                e.preventDefault();
                navigate('/2-player');
              }}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                route.page === 'multiplayer' ? 'text-orange-400' : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              2-Player
            </a>
            <a
              href="/favorites"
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

            {/* M2A Suite Dropdown Menu */}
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
                More
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${menuOpen ? 'rotate-180' : ''}`} />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full mt-3 w-[440px] rounded-xl border border-zinc-800 bg-[#0D0D10] shadow-2xl p-3 z-50"
                >
                  <div className="mb-2 pb-2 border-b border-zinc-800/80">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void handleInstallApp()}
                      className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-orange-500/10 hover:bg-orange-500/20 border border-orange-500/30 text-left transition-colors cursor-pointer"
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

                  <div className="grid grid-cols-2 gap-1">
                    {M2A_MENU_LINKS.map((item) => (
                      <a
                        key={item.href}
                        role="menuitem"
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setMenuOpen(false)}
                        className="group flex items-start gap-2.5 p-2.5 rounded-lg hover:bg-zinc-900 transition-colors"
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
              onClick={startLiveMix}
              className="px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg bg-orange-500 hover:bg-orange-400 text-zinc-950 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Start Live Mix
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="md:hidden w-9 h-9 rounded-lg border border-zinc-800 bg-zinc-900/90 hover:border-zinc-700 text-zinc-200 flex items-center justify-center transition-colors cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* M2A Direct Menu Strip on Desktop */}
        <div className="hidden md:block border-t border-zinc-800/70 bg-zinc-950/90">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-10 flex items-center gap-5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden text-xs">
            <button
              type="button"
              onClick={() => void handleInstallApp()}
              className="inline-flex items-center gap-1.5 font-semibold text-orange-400 hover:text-orange-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isInstalled ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
              {isInstalled ? 'App Installed' : 'Install App'}
            </button>

            <span className="h-3.5 w-px bg-zinc-800 shrink-0" aria-hidden="true" />

            {M2A_MENU_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0"
              >
                {renderMenuIcon(item.iconKey, 'w-3.5 h-3.5 text-zinc-500')}
                <span>{item.label}</span>
              </a>
            ))}
          </div>
        </div>

        {/* Optimized Mobile Slide-Down Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-zinc-800 bg-[#0B0B0E] max-h-[calc(100dvh-3.5rem)] overflow-y-auto px-4 pt-4 pb-20 space-y-5 shadow-2xl">
            <button
              type="button"
              onClick={() => void handleInstallApp()}
              className="w-full flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl bg-orange-500/10 hover:bg-orange-500/20 border border-orange-500/30 text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Download className="w-4 h-4 text-orange-400 shrink-0" />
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
              <p className="text-[11px] font-mono-tabular uppercase tracking-wider text-zinc-500 mb-2">
                Sections
              </p>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: 'Home Mix', path: '/', active: route.page === 'home' },
                  { label: 'Live Radio', path: '/radio', active: route.page === 'radio' || route.page === 'listen' },
                  { label: 'Games', path: '/games', active: route.page === 'games' || route.page === 'play' },
                  { label: '2-Player', path: '/2-player', active: route.page === 'multiplayer' },
                  { label: 'Favorites', path: '/favorites', active: route.page === 'favorites' },
                ].map((item) => (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => navigate(item.path)}
                    className={`px-3.5 py-2.5 rounded-lg text-xs font-medium text-left transition-colors cursor-pointer ${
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

            <div>
              <p className="text-[11px] font-mono-tabular uppercase tracking-wider text-zinc-500 mb-2">
                M2A Network & Tools
              </p>
              <div className="grid grid-cols-2 gap-2">
                {M2A_MENU_LINKS.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-zinc-800/80 bg-zinc-900/50 hover:border-zinc-700 text-zinc-200 transition-colors min-w-0"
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

      {/* Mobile Compact Quick Page Strip (for narrow screens below md) */}
      <div className="md:hidden border-b border-zinc-800/80 bg-zinc-950/90 px-4 py-2 flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {[
          { label: 'Home Mix', path: '/', active: route.page === 'home' },
          { label: 'Live Radio', path: '/radio', active: route.page === 'radio' || route.page === 'listen' },
          { label: 'Games', path: '/games', active: route.page === 'games' || route.page === 'play' },
          { label: '2-Player', path: '/2-player', active: route.page === 'multiplayer' },
          { label: 'Favorites', path: '/favorites', active: route.page === 'favorites' },
          { label: 'Install App', path: '/install', active: route.page === 'install' },
        ].map((item) => (
          <button
            key={item.path}
            onClick={() => {
              if (item.path === '/install') {
                void handleInstallApp();
              } else {
                navigate(item.path);
              }
            }}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              item.active ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6">
        {/* ================================================================ */}
        {/* ROUTE: HOME PAGE (Mixed Live Radio + Instant Games Feed)         */}
        {/* ================================================================ */}
        {route.page === 'home' && (
          <>
            <section className="pt-10 sm:pt-14 pb-10">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
                <div className="lg:col-span-6 flex flex-col justify-between py-2">
                  <div className="space-y-5">
                    <p className="text-xs font-mono-tabular uppercase tracking-widest text-orange-400">
                      Live FM Broadcast · Instant Browser Arcade
                    </p>
                    <h1
                      className="font-display font-bold tracking-tight text-zinc-50 leading-[1.06]"
                      style={{ fontSize: 'clamp(2.25rem, 4vw, 3.6rem)', textWrap: 'balance' }}
                    >
                      Live FM radio and instant games, mixed in one studio.
                    </h1>
                    <p className="text-base text-zinc-400 max-w-xl leading-relaxed">
                      Explore a unified mix of live FM broadcasts and games anytime.
                    </p>
                  </div>

                  <div className="pt-8 flex flex-wrap items-center gap-5">
                    <button
                      onClick={() => navigate('/radio')}
                      className="inline-flex items-center gap-2.5 px-6 py-3 rounded-lg bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-sm transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Radio className="w-4 h-4" />
                      Open Live Radio Page
                    </button>

                    <button
                      onClick={() => navigate('/games')}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-300 hover:text-zinc-50 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Open Games Page
                      <ArrowUpRight className="w-4 h-4 text-zinc-400" />
                    </button>
                  </div>
                </div>

                {/* Right: 16:9 Studio Hero Visual */}
                <div className="lg:col-span-6">
                  <div className="relative h-full min-h-[280px] sm:min-h-[340px] rounded-xl overflow-hidden border border-zinc-800 bg-zinc-900">
                    <img
                      src="/src/assets/images/hero_broadcast_arcade_1796278988327.jpg"
                      alt="marketing2advertising live audio console and arcade cabinet studio"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />

                    <div className="absolute bottom-0 inset-x-0 p-5 sm:p-6 flex items-end justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-xs font-mono-tabular text-orange-400 mb-1">
                          {radioStatus === 'playing' ? 'ON AIR NOW' : 'FEATURED FREQUENCY'}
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
                          className="font-display text-lg sm:text-xl font-semibold text-zinc-50 hover:text-orange-400 transition-colors truncate text-left block max-w-full cursor-pointer"
                        >
                          {activeStation ? activeStation.name : 'Capital FM 91.3'}
                        </button>
                        <p className="text-xs text-zinc-300 font-mono-tabular truncate">
                          {activeStation
                            ? `${activeStation.frequency} · ${activeStation.country} · ${activeStation.bitrate} kbps`
                            : '91.3 FM · Uganda · 128 kbps'}
                        </p>
                      </div>

                      <button
                        onClick={togglePlayCurrent}
                        aria-label={radioStatus === 'playing' ? 'Pause broadcast' : 'Play broadcast'}
                        className="w-11 h-11 rounded-lg bg-orange-500 hover:bg-orange-400 text-zinc-950 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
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

              {/* 4-Column Studio Strip */}
              <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 border border-zinc-800/90 rounded-xl bg-zinc-900/40 divide-y lg:divide-y-0 lg:divide-x divide-zinc-800/80">
                <div className="p-5">
                  <p className="text-2xl font-display font-bold font-mono-tabular text-zinc-100">
                    {stations.length > 0 ? `${stations.length}+` : '20+'}
                  </p>
                  <p className="text-xs text-zinc-400 mt-1">Live FM & Digital Channels</p>
                </div>
                <div className="p-5">
                  <p className="text-2xl font-display font-bold font-mono-tabular text-zinc-100">
                    {gamesTotal > 0 ? `${gamesTotal + NATIVE_GAMES.length}` : '500+'}
                  </p>
                  <p className="text-xs text-zinc-400 mt-1">Dedicated Game Pages</p>
                </div>
                <div className="p-5">
                  <p className="text-2xl font-display font-bold font-mono-tabular text-zinc-100">Zero</p>
                  <p className="text-xs text-zinc-400 mt-1">Popups or External Redirects</p>
                </div>
                <div className="p-5">
                  <p className="text-2xl font-display font-bold font-mono-tabular text-zinc-100">2-in-1</p>
                  <p className="text-xs text-zinc-400 mt-1">Continuous Audio During Play</p>
                </div>
              </div>
            </section>

            {/* Home Mixed Section 01: Interleaved Radio + Games Feed */}
            <section className="py-10 border-t border-zinc-800/80">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7">
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-50">
                    01. Mixed Spotlight
                  </h2>
                  <p className="text-sm text-zinc-400 mt-1">
                    Live FM stations and instant browser games side by side. Tune a frequency or open any game on its own page.
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs font-medium shrink-0">
                  <button
                    onClick={() => navigate('/radio')}
                    className="text-zinc-300 hover:text-orange-400 transition-colors cursor-pointer"
                  >
                    All Radio ({stations.length})
                  </button>
                  <span className="text-zinc-700" aria-hidden="true">·</span>
                  <button
                    onClick={() => navigate('/games')}
                    className="text-zinc-300 hover:text-orange-400 transition-colors cursor-pointer"
                  >
                    All Games ({gamesTotal + NATIVE_GAMES.length})
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
                {mixedSpotlight.map((entry) => {
                  if (entry.kind === 'radio') {
                    const st = entry.item;
                    const isCurrent = activeStation?.id === st.id;
                    const isPlaying = isCurrent && radioStatus === 'playing';
                    return (
                      <div
                        key={`mix-${st.id}`}
                        className={`rounded-xl border p-4 flex flex-col justify-between gap-4 transition-colors ${
                          isCurrent
                            ? 'border-orange-500/60 bg-zinc-900/90'
                            : 'border-zinc-800/90 bg-zinc-900/40 hover:border-zinc-700'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => openStationPage(st)}
                          className="flex items-start justify-between gap-3 text-left group cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-mono-tabular text-orange-400">
                              LIVE RADIO · {st.frequency}
                            </p>
                            <h3 className="font-display text-lg font-bold text-zinc-100 group-hover:text-orange-400 transition-colors truncate mt-1">
                              {st.name}
                            </h3>
                            <p className="text-xs text-zinc-400 truncate mt-1">
                              {st.country} <span aria-hidden="true">·</span> {st.genre}
                            </p>
                          </div>
                          <div className="w-9 h-9 rounded-lg bg-zinc-800 flex items-center justify-center shrink-0">
                            <Radio className={`w-4 h-4 ${isPlaying ? 'text-orange-400' : 'text-zinc-400'}`} />
                          </div>
                        </button>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-800/80">
                          <button
                            onClick={() => void playStation(st)}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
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
                            className="text-xs text-zinc-400 hover:text-orange-400 transition-colors cursor-pointer"
                          >
                            Station Page
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return renderGameCard(entry.item);
                })}
              </div>
            </section>

            {/* Visible High-Engagement Ad Placement on Home */}
            <div className="py-2">
              <AdSenseUnit variant="banner" />
            </div>

            {/* Home Mixed Section 02: Quick Radio Dial Strip */}
            <section className="py-10 border-t border-zinc-800/80">
              <div className="flex items-center justify-between gap-4 mb-6">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-zinc-50">
                    02. Live FM Broadcasts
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
                {homeFeaturedStations.slice(0, 6).map(renderRadioRow)}
              </div>
            </section>

            {/* Home Mixed Section 03: Studio Originals & Popular Games Strip */}
            <section className="py-10 border-t border-zinc-800/80">
              <div className="flex items-center justify-between gap-4 mb-6">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-zinc-50">
                    03. Instant Browser Games
                  </h2>
                </div>
                <button
                  onClick={() => navigate('/games')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-400 hover:text-orange-300 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Open Games Catalog
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
                {[...NATIVE_GAMES, ...games.slice(0, 5)].map(renderGameCard)}
              </div>
            </section>
          </>
        )}

        {/* ================================================================ */}
        {/* ROUTE: DEDICATED LIVE RADIO PAGE (/radio)                        */}
        {/* ================================================================ */}
        {route.page === 'radio' && (
          <section className="py-10 sm:py-12">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-6">
              <div>
                <p className="text-xs font-mono-tabular uppercase tracking-widest text-orange-400 mb-2">
                  International Broadcast Tuner
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-50">
                  Live Radio Stations
                </h1>
                <p className="text-sm text-zinc-400 mt-1.5">
                  Stream live FM and digital broadcasts from Uganda, South Africa, Kenya, Nigeria, Ghana, Tanzania, the UK, and the US.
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
                  className="w-full sm:w-72 pl-9 pr-3 py-2 text-xs bg-zinc-900 border border-zinc-800 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-orange-500"
                />
              </div>
            </div>

            {/* Country Filter Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-3 mb-7">
              <button
                onClick={() => setRadioCountryFilter('ALL')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  radioCountryFilter === 'FAVORITES'
                    ? 'bg-zinc-100 text-zinc-950 border-zinc-100'
                    : 'bg-zinc-900/60 text-zinc-400 border-zinc-800 hover:text-zinc-100 hover:border-zinc-700'
                }`}
              >
                Favorites ({favStations.length})
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Active Studio Deck Spotlight + Sticky Vertical Ad Unit */}
              <div className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
                <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 overflow-hidden">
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
                      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-zinc-950 font-semibold text-xs transition-colors whitespace-nowrap cursor-pointer"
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
                      className="px-3.5 py-2.5 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Next Dial
                    </button>
                  </div>
                </div>
                </div>

                {/* High-Viewability Sticky Vertical Ad Unit */}
                <AdSenseUnit variant="vertical" />
              </div>

              {/* Complete Station Grid */}
              <div className="lg:col-span-8">
                {radiosLoading ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {Array.from({ length: 10 }).map((_, i) => (
                      <div key={i} className="h-20 rounded-xl border border-zinc-800/70 bg-zinc-900/40 animate-pulse" />
                    ))}
                  </div>
                ) : filteredStations.length === 0 ? (
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/30 p-10 text-center">
                    <p className="text-sm text-zinc-400">No stations matched your filter. Try switching to All stations.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {filteredStations.map(renderRadioRow)}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* ================================================================ */}
        {/* ROUTE: DEDICATED GAMES PAGE (/games or /2-player)                */}
        {/* ================================================================ */}
        {(route.page === 'games' || route.page === 'multiplayer') && (
          <section className="py-10 sm:py-12">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-8">
              <div>
                <p className="text-xs font-mono-tabular uppercase tracking-widest text-orange-400 mb-2">
                  Instant Browser Arcade
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-50">
                  {route.page === 'multiplayer' ? '2-Player & Multiplayer Games' : 'All Browser Games'}
                </h1>
                <p className="text-sm text-zinc-400 mt-1.5">
                  Every game opens on its own clean, redirect-free page while your radio stream stays active.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={gameQuery}
                    onChange={(e) => setGameQuery(e.target.value)}
                    placeholder="Search 950+ games..."
                    aria-label="Search games"
                    className="w-full sm:w-64 pl-9 pr-3 py-2 text-xs bg-zinc-900 border border-zinc-800 rounded-lg text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-orange-500"
                  />
                </div>

                <button
                  onClick={() => {
                    const pool = games.length > 0 ? games : NATIVE_GAMES;
                    const randomGame = pool[Math.floor(Math.random() * pool.length)];
                    if (randomGame) openGamePage(randomGame);
                  }}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-zinc-800 bg-zinc-900 hover:border-zinc-700 text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5 text-orange-400" />
                  Random Game
                </button>
              </div>
            </div>

            {/* Category Filter Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-3 mb-7">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => {
                    setSelectedCategory(cat);
                    if (cat === '2-Player' && route.page !== 'multiplayer') {
                      navigate('/2-player');
                    } else if (cat !== '2-Player' && route.page === 'multiplayer') {
                      navigate('/games');
                    }
                  }}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-zinc-100 text-zinc-950 border-zinc-100'
                      : 'bg-zinc-900/60 text-zinc-400 border-zinc-800 hover:text-zinc-100 hover:border-zinc-700'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Studio Originals Row */}
            {selectedCategory === 'All' && !gameQuery.trim() && (
              <div className="mb-10">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-sm font-semibold text-zinc-200">Zero-Latency Studio Originals</h2>
                  <span className="text-xs text-zinc-500 font-mono-tabular">Instant Canvas · No Loading Screen</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {NATIVE_GAMES.map((game) => (
                    <div
                      key={game.id}
                      className="group rounded-xl border border-zinc-800 bg-zinc-900/40 hover:border-orange-500/50 transition-colors overflow-hidden flex flex-col"
                    >
                      <button
                        onClick={() => openGamePage(game)}
                        className="aspect-[16/9] relative overflow-hidden bg-zinc-950 text-left cursor-pointer"
                      >
                        <ResilientImage
                          src={game.thumbPath}
                          alt={game.title}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                        <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between">
                          <div>
                            <p className="font-display font-semibold text-base text-zinc-50">{game.title}</p>
                            <p className="text-xs text-zinc-300">
                              {game.category} <span aria-hidden="true">·</span> Native Canvas
                            </p>
                          </div>
                          <span className="w-8 h-8 rounded-lg bg-orange-500 text-zinc-950 flex items-center justify-center shrink-0">
                            <Play className="w-4 h-4 fill-current ml-0.5" />
                          </span>
                        </div>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Visible Ad Placement Above Main Games Catalog */}
            <div className="mb-8">
              <AdSenseUnit variant="banner" />
            </div>

            {/* Main Games Grid */}
            {gamesLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
                {Array.from({ length: 12 }).map((_, i) => (
                  <div key={i} className="rounded-xl border border-zinc-800/70 bg-zinc-900/40 overflow-hidden">
                    <div className="aspect-[4/3] bg-zinc-900 animate-pulse" />
                    <div className="p-3.5 space-y-2">
                      <div className="h-4 w-3/4 bg-zinc-800 rounded animate-pulse" />
                      <div className="h-3 w-1/2 bg-zinc-800/70 rounded animate-pulse" />
                    </div>
                  </div>
                ))}
              </div>
            ) : games.length === 0 ? (
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/30 p-12 text-center space-y-3">
                <Gamepad2 className="w-8 h-8 text-zinc-500 mx-auto" />
                <p className="text-sm text-zinc-300">No games matched "{gameQuery}" in {selectedCategory}.</p>
                <button
                  onClick={() => {
                    setSelectedCategory('All');
                    setGameQuery('');
                  }}
                  className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100 transition-colors cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
                  {games.map(renderGameCard)}
                </div>

                {games.length < gamesTotal && (
                  <div className="mt-8 flex flex-col items-center gap-2">
                    <button
                      onClick={() => void loadMoreGames()}
                      disabled={loadingMore}
                      className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-sm font-medium text-zinc-100 transition-colors cursor-pointer"
                    >
                      {loadingMore ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Loading Games...
                        </>
                      ) : (
                        `Load More Games (${gamesTotal - games.length} remaining)`
                      )}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* ================================================================ */}
        {/* ROUTE: DEDICATED GAME PLAY PAGE (/play/:id)                      */}
        {/* ================================================================ */}
        {route.page === 'play' && (
          <GamePlayPage
            gameId={route.gameId}
            allGames={games}
            activeStation={activeStation}
            radioStatus={radioStatus}
            favGames={favGames}
            onNavigateHome={() => navigate('/')}
            onNavigateGames={() => navigate('/games')}
            onOpenGame={openGamePage}
            onToggleFavorite={toggleFavGame}
            onToggleRadio={togglePlayCurrent}
          />
        )}

        {/* ================================================================ */}
        {/* ROUTE: DEDICATED RADIO STATION PAGE (/listen/:id)                */}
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
            onNavigateRadio={() => navigate('/radio')}
            onOpenStation={(st) => openStationPage(st)}
            onToggleStationPlay={(st) => void playStation(st)}
            onStepStation={stepStation}
            onVolumeChange={(v) => {
              setMuted(false);
              setVolume(v);
            }}
            onToggleMute={() => setMuted((m) => !m)}
            onToggleFavorite={toggleFavStation}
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
          <section className="py-10 sm:py-12">
            <div className="mb-8">
              <p className="text-xs font-mono-tabular uppercase tracking-widest text-orange-400 mb-2">
                Personal Collection
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-50">
                Your Saved Mix
              </h1>
              <p className="text-sm text-zinc-400 mt-1.5">
                Quick access to your bookmarked FM stations and instant browser games.
              </p>
            </div>

            {savedStationsList.length === 0 && savedGamesList.length === 0 ? (
              <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/30 p-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-zinc-200">No saved stations or games yet</p>
                  <p className="text-xs text-zinc-400 mt-1">
                    Tap the heart icon on any radio station or game card to save it here.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => navigate('/radio')}
                    className="px-4 py-2 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-xs font-medium text-zinc-100 transition-colors cursor-pointer"
                  >
                    Browse Radio
                  </button>
                  <button
                    onClick={() => navigate('/games')}
                    className="px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-400 text-xs font-semibold text-zinc-950 transition-colors cursor-pointer"
                  >
                    Browse Games
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                <div>
                  <h2 className="text-xs font-mono-tabular uppercase tracking-wider text-zinc-400 mb-3">
                    Saved Radio Channels ({savedStationsList.length})
                  </h2>
                  {savedStationsList.length === 0 ? (
                    <p className="text-xs text-zinc-500">No stations bookmarked yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {savedStationsList.map((st) => (
                        <div
                          key={st.id}
                          className="flex items-center justify-between p-3 rounded-xl border border-zinc-800 bg-zinc-900/40"
                        >
                          <button
                            onClick={() => openStationPage(st)}
                            className="flex items-center gap-3 min-w-0 text-left flex-1 cursor-pointer"
                          >
                            <Volume2 className="w-4 h-4 text-orange-400 shrink-0" />
                            <span className="text-sm font-medium text-zinc-100 hover:text-orange-400 transition-colors truncate">
                              {st.name}
                            </span>
                            <span className="text-xs font-mono-tabular text-zinc-400 shrink-0">{st.frequency}</span>
                          </button>
                          <button
                            onClick={() => toggleFavStation(st.id)}
                            aria-label={`Remove ${st.name}`}
                            className="p-1.5 text-orange-400 hover:text-zinc-300 cursor-pointer"
                          >
                            <Heart className="w-4 h-4 fill-current" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h2 className="text-xs font-mono-tabular uppercase tracking-wider text-zinc-400 mb-3">
                    Saved Arcade Titles ({savedGamesList.length})
                  </h2>
                  {savedGamesList.length === 0 ? (
                    <p className="text-xs text-zinc-500">No games bookmarked yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {savedGamesList.map((gm) => (
                        <div
                          key={gm.id}
                          className="flex items-center justify-between p-3 rounded-xl border border-zinc-800 bg-zinc-900/40"
                        >
                          <button
                            onClick={() => openGamePage(gm)}
                            className="flex items-center gap-3 min-w-0 text-left flex-1 cursor-pointer"
                          >
                            <Gamepad2 className="w-4 h-4 text-orange-400 shrink-0" />
                            <span className="text-sm font-medium text-zinc-100 truncate">{gm.title}</span>
                            <span className="text-xs text-zinc-400 shrink-0">{gm.category}</span>
                          </button>
                          <button
                            onClick={() => toggleFavGame(gm.id)}
                            aria-label={`Remove ${gm.title}`}
                            className="p-1.5 text-orange-400 hover:text-zinc-300 cursor-pointer"
                          >
                            <Heart className="w-4 h-4 fill-current" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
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
              <p className="text-xs font-mono-tabular uppercase tracking-widest text-orange-400">
                Progressive Web App
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-50">
                Install marketing2advertising
              </h1>
              <p className="text-sm text-zinc-400">
                Launch Live Radio, Instant Arcade games, and the full M2A menu straight from your home screen or desktop dock.
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-6 space-y-6">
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
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-xs transition-colors cursor-pointer"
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
                  className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100 transition-colors cursor-pointer"
                >
                  Back to Home Mix
                </button>
                <a
                  href="https://marketing2advertising.com/apps/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-zinc-800 hover:border-zinc-700 text-xs font-medium text-zinc-300 transition-colors"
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
                Live international FM radio streams and instant arcade games in one studio.
              </p>
              <p className="pt-1">© 2026 marketing2advertising. All rights reserved.</p>
            </div>

            <div className="md:col-span-4 space-y-2.5">
              <p className="font-mono-tabular text-[11px] uppercase tracking-wider text-zinc-400">
                Platform
              </p>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <a
                  href="/"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/');
                  }}
                  className="hover:text-zinc-200 transition-colors"
                >
                  Home Mix
                </a>
                <a
                  href="/radio"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/radio');
                  }}
                  className="hover:text-zinc-200 transition-colors"
                >
                  Live Radio
                </a>
                <a
                  href="/games"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/games');
                  }}
                  className="hover:text-zinc-200 transition-colors"
                >
                  Games
                </a>
                <a
                  href="/favorites"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/favorites');
                  }}
                  className="hover:text-zinc-200 transition-colors"
                >
                  Favorites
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
              <p className="font-mono-tabular text-[11px] uppercase tracking-wider text-zinc-300">
                Policies & Disclosures
              </p>
              <ul className="space-y-2">
                <li>
                  <a
                    href="/privacy-policy"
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
                    href="/terms-and-conditions"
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
                    href="/affiliate-disclosure"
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
