import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Heart,
  Loader2,
  Maximize2,
  Minimize2,
  Play,
  Radio,
  RotateCcw,
} from 'lucide-react';
import type { GameItem, RadioPlaybackStatus, RadioStation } from '../types.ts';
import { NATIVE_GAMES } from '../data/nativeGames.ts';
import { NativeGameCanvas } from './NativeGameCanvas.tsx';
import { ResilientImage } from './ResilientImage.tsx';
import { AdSenseUnit } from './AdSenseUnit.tsx';

interface GamePlayPageProps {
  gameId: string;
  allGames: GameItem[];
  activeStation: RadioStation | null;
  radioStatus: RadioPlaybackStatus;
  favGames: string[];
  onNavigateHome: () => void;
  onNavigateGames: () => void;
  onOpenGame: (game: GameItem) => void;
  onToggleFavorite: (id: string) => void;
  onToggleRadio: () => void;
}

export function GamePlayPage({
  gameId,
  allGames,
  activeStation,
  radioStatus,
  favGames,
  onNavigateHome,
  onNavigateGames,
  onOpenGame,
  onToggleFavorite,
  onToggleRadio,
}: GamePlayPageProps) {
  const [game, setGame] = useState<GameItem | null>(() => {
    const local = [...NATIVE_GAMES, ...allGames].find((g) => g.id === gameId);
    return local || null;
  });
  const [embedUrl, setEmbedUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [frameKey, setFrameKey] = useState(0);
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [gameId]);

  useEffect(() => {
    const found = [...NATIVE_GAMES, ...allGames].find((g) => g.id === gameId);
    if (found) {
      setGame(found);
    }
  }, [gameId, allGames]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setEmbedUrl(null);

    const native = NATIVE_GAMES.find((g) => g.id === gameId);
    if (native) {
      setGame(native);
      setLoading(false);
      return;
    }

    async function loadGameAndFrame() {
      try {
        // Fetch metadata if navigated directly via URL
        if (!game || game.id !== gameId) {
          const metaRes = await fetch(`/api/games/${encodeURIComponent(gameId)}`);
          if (!metaRes.ok) throw new Error('Game not found');
          const meta = (await metaRes.json()) as GameItem;
          if (!cancelled) setGame(meta);
        }

        const launchRes = await fetch(`/api/games/${encodeURIComponent(gameId)}/launch`);
        if (!launchRes.ok) throw new Error('Unable to prepare game stage.');
        const launchData = (await launchRes.json()) as { embedUrl: string };
        if (!cancelled) {
          setEmbedUrl(launchData.embedUrl);
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setError('Unable to load this game right now. Try reloading or choose another title below.');
          setLoading(false);
        }
      }
    }

    void loadGameAndFrame();
    return () => {
      cancelled = true;
    };
  }, [gameId, frameKey]);

  const toggleFullscreen = async () => {
    if (!stageRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await stageRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      setIsFullscreen((prev) => !prev);
    }
  };

  const relatedGames = useMemo(() => {
    const pool = allGames.length > 0 ? allGames : NATIVE_GAMES;
    const sameCat = game
      ? pool.filter((g) => g.id !== gameId && g.category === game.category)
      : [];
    const fallback = pool.filter((g) => g.id !== gameId && g.category !== game?.category);
    return [...sameCat, ...fallback].slice(0, 8);
  }, [allGames, game, gameId]);

  const isFavorite = favGames.includes(gameId);

  return (
    <div className="py-6 sm:py-8 space-y-8">
      {/* Top Breadcrumb & Controls Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-zinc-800/80 pb-5">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <button
              onClick={onNavigateHome}
              className="hover:text-zinc-100 transition-colors cursor-pointer"
            >
              Home
            </button>
            <span aria-hidden="true">/</span>
            <button
              onClick={onNavigateGames}
              className="inline-flex items-center gap-1 hover:text-zinc-100 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Games
            </button>
            <span aria-hidden="true">/</span>
            <span className="text-zinc-300 truncate">{game?.title || 'Loading'}</span>
          </div>

          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-50 truncate">
            {game?.title || 'Loading Game...'}
          </h1>
          <p className="text-xs text-zinc-400">
            {game ? `${game.category} · ${game.isMultiplayer ? 'Multiplayer Ready' : 'Instant Browser Play'}` : 'Preparing game stage'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {activeStation && (
            <button
              onClick={onToggleRadio}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-zinc-800 bg-zinc-900 hover:border-zinc-700 text-xs text-zinc-200 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Radio className={`w-3.5 h-3.5 ${radioStatus === 'playing' ? 'text-orange-400' : 'text-zinc-400'}`} />
              <span className="max-w-[140px] truncate">{activeStation.name}</span>
              <span className="font-mono-tabular text-zinc-400">
                {radioStatus === 'playing' ? 'ON AIR' : 'PAUSED'}
              </span>
            </button>
          )}

          <button
            onClick={() => onToggleFavorite(gameId)}
            aria-label="Favorite game"
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              isFavorite
                ? 'border-orange-500/40 bg-orange-500/10 text-orange-400'
                : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:text-zinc-100'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
            {isFavorite ? 'Saved' : 'Save'}
          </button>

          <button
            onClick={() => setFrameKey((k) => k + 1)}
            aria-label="Reload game"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-800 bg-zinc-900 text-xs font-medium text-zinc-300 hover:text-zinc-100 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reload
          </button>

          <button
            onClick={() => void toggleFullscreen()}
            aria-label="Toggle fullscreen"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-orange-500 hover:bg-orange-400 text-zinc-950 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            Fullscreen
          </button>
        </div>
      </div>

      {/* Dedicated Full-Page Game Viewport (Zero Popups, Zero Redirects) */}
      <div
        ref={stageRef}
        className="w-full h-[68vh] min-h-[440px] max-h-[780px] bg-[#070709] border border-zinc-800 rounded-xl overflow-hidden flex items-center justify-center relative"
      >
        {game?.kind === 'native' && game.nativeId ? (
          <NativeGameCanvas key={`${gameId}-${frameKey}`} gameId={game.nativeId} title={game.title} />
        ) : loading ? (
          <div className="flex flex-col items-center gap-3 text-zinc-400">
            <Loader2 className="w-7 h-7 animate-spin text-orange-400" />
            <p className="text-sm">Loading game directly on page...</p>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center gap-4 text-center p-6 max-w-md">
            <p className="text-sm text-zinc-300">{error}</p>
            <button
              onClick={() => setFrameKey((k) => k + 1)}
              className="px-4 py-2 bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-xs rounded-lg transition-colors cursor-pointer"
            >
              Retry Game
            </button>
          </div>
        ) : embedUrl ? (
          <iframe
            key={`${gameId}-${frameKey}`}
            src={embedUrl}
            title={game?.title || 'Instant Game'}
            sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-forms"
            referrerPolicy="no-referrer"
            allow="autoplay; fullscreen; gamepad; accelerometer; gyroscope"
            allowFullScreen
            className="w-full h-full border-0"
          />
        ) : null}
      </div>

      {/* High-Visibility Ad Placement Below Game Viewport */}
      <AdSenseUnit key={`play-ad-${gameId}`} variant="banner" />

      {/* Related Games on the Same Page */}
      {relatedGames.length > 0 && (
        <section className="pt-4 border-t border-zinc-800/80">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-display text-xl font-bold text-zinc-100">
              More {game?.category || 'Instant'} Games
            </h2>
            <button
              onClick={onNavigateGames}
              className="text-xs font-medium text-orange-400 hover:text-orange-300 transition-colors cursor-pointer"
            >
              View All Games
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {relatedGames.map((rel) => (
              <button
                key={rel.id}
                onClick={() => onOpenGame(rel)}
                className="group rounded-xl border border-zinc-800/90 bg-zinc-900/40 hover:border-zinc-700 transition-colors overflow-hidden text-left flex flex-col cursor-pointer"
              >
                <div className="aspect-[4/3] relative overflow-hidden bg-zinc-950 w-full">
                  <ResilientImage
                    src={rel.thumbPath}
                    alt={rel.title}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-end p-2.5">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-orange-500 text-zinc-950 text-xs font-semibold">
                      <Play className="w-3 h-3 fill-current" />
                      Play
                    </span>
                  </div>
                </div>
                <div className="p-3">
                  <p className="text-sm font-semibold text-zinc-100 truncate group-hover:text-orange-400 transition-colors">
                    {rel.title}
                  </p>
                  <p className="text-xs text-zinc-400 truncate mt-0.5">{rel.category}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
