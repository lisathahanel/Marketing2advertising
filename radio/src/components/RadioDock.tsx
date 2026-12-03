import {
  ArrowUpRight,
  Heart,
  Loader2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { RadioPlaybackStatus, RadioStation } from '../types.ts';
import { StationLogo } from './StationLogo.tsx';

interface RadioDockProps {
  station: RadioStation | null;
  status: RadioPlaybackStatus;
  volume: number;
  muted: boolean;
  isFavorite: boolean;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onToggleFavorite: (id: string) => void;
  onJumpToDial: () => void;
}

export function RadioDock({
  station,
  status,
  volume,
  muted,
  isFavorite,
  onTogglePlay,
  onPrev,
  onNext,
  onVolumeChange,
  onToggleMute,
  onToggleFavorite,
  onJumpToDial,
}: RadioDockProps) {
  if (!station) return null;

  const isPlaying = status === 'playing';
  const isLoading = status === 'loading';

  return (
    <aside
      aria-label="Live Radio Player"
      className="fixed bottom-0 inset-x-0 z-40 border-t border-zinc-800/90 bg-[#0A0A0D]/95 backdrop-blur-xl"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3 sm:gap-5">
        {/* Left: Station Identity */}
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onJumpToDial}
            className="shrink-0 rounded-xl hover:opacity-90 transition-opacity cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
            title="Open Station Page"
          >
            <StationLogo
              stationId={station.id}
              name={station.name}
              hasIcon={station.hasIcon}
              isPlaying={isPlaying}
              sizeClass="w-11 h-11 rounded-xl"
            />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onJumpToDial}
                className="text-sm font-semibold text-zinc-100 hover:text-orange-400 transition-colors truncate text-left cursor-pointer inline-flex items-center gap-1"
                title="Open Station Page"
              >
                <span className="truncate">{station.name}</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-zinc-500 shrink-0 hidden sm:inline" />
              </button>
              {isPlaying && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-tabular text-orange-400 shrink-0">
                  <span className="flex items-end gap-0.5 h-3" aria-hidden="true">
                    <span className="w-0.5 h-full bg-orange-400 animate-eq-1" />
                    <span className="w-0.5 h-full bg-orange-400 animate-eq-2" />
                    <span className="w-0.5 h-full bg-orange-400 animate-eq-3" />
                    <span className="w-0.5 h-full bg-orange-400 animate-eq-4" />
                  </span>
                  ON AIR
                </span>
              )}
              {isLoading && (
                <span className="text-[11px] font-mono-tabular text-zinc-400 shrink-0">TUNING...</span>
              )}
              {status === 'error' && (
                <button
                  type="button"
                  onClick={onTogglePlay}
                  title="Click to reconnect stream"
                  className="text-[11px] font-mono-tabular text-red-400 hover:text-red-300 underline decoration-red-400/50 underline-offset-2 shrink-0 cursor-pointer"
                >
                  STREAM STALLED · RETRY
                </button>
              )}
            </div>
            <p className="text-xs text-zinc-400 truncate font-mono-tabular">
              {station.frequency} <span aria-hidden="true">·</span> {station.country}{' '}
              <span className="hidden sm:inline">
                <span aria-hidden="true">·</span> {station.genre}
              </span>
            </p>
          </div>
        </div>

        {/* Center: Transport Controls (>= 44px touch targets) */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onPrev}
            aria-label="Previous station"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-zinc-400 hover:text-zinc-100 rounded-xl hover:bg-zinc-900 transition-colors cursor-pointer"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause live stream' : 'Play live stream'}
            className="w-11 h-11 rounded-xl bg-orange-500 hover:bg-orange-400 active:scale-[0.97] text-zinc-950 flex items-center justify-center transition-all shrink-0 cursor-pointer"
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onNext}
            aria-label="Next station"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-zinc-400 hover:text-zinc-100 rounded-xl hover:bg-zinc-900 transition-colors cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>

        {/* Right: Favorite & Volume */}
        <div className="hidden md:flex items-center gap-3 flex-1 justify-end">
          <button
            type="button"
            onClick={() => onToggleFavorite(station.id)}
            aria-label={isFavorite ? 'Remove station from favorites' : 'Save station to favorites'}
            className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
              isFavorite
                ? 'text-orange-400 bg-orange-500/10'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
            }`}
          >
            <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
          </button>

          <div className="flex items-center gap-2 w-32">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute radio' : 'Mute radio'}
              className="p-1.5 text-zinc-400 hover:text-zinc-100 transition-colors cursor-pointer"
            >
              {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={muted ? 0 : volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              aria-label="Radio volume"
              className="w-full accent-orange-500 cursor-pointer h-1.5 bg-zinc-800 rounded-lg"
            />
          </div>
        </div>
      </div>
    </aside>
  );
}
