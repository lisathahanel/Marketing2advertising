import { Heart, Pause, Play, Radio, SkipBack, SkipForward, Volume2, VolumeX, Loader2 } from 'lucide-react';
import type { RadioPlaybackStatus, RadioStation } from '../types.ts';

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
      className="fixed bottom-0 inset-x-0 z-40 border-t border-zinc-800/90 bg-zinc-950/95 backdrop-blur-md"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Left: Station Identity */}
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            onClick={onJumpToDial}
            className="w-10 h-10 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0 hover:border-orange-500/60 transition-colors cursor-pointer"
            title="Open Station Page"
          >
            <Radio className={`w-4 h-4 ${isPlaying ? 'text-orange-400' : 'text-zinc-400'}`} />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onJumpToDial}
                className="text-sm font-semibold text-zinc-100 hover:text-orange-400 transition-colors truncate text-left cursor-pointer"
                title="Open Station Page"
              >
                {station.name}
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
                <span className="text-[11px] font-mono-tabular text-red-400 shrink-0">STREAM STALLED</span>
              )}
            </div>
            <p className="text-xs text-zinc-400 truncate font-mono-tabular">
              {station.frequency} <span aria-hidden="true">·</span> {station.country} <span aria-hidden="true">·</span> {station.genre}
            </p>
          </div>
        </div>

        {/* Center: Transport Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            onClick={onPrev}
            aria-label="Previous station"
            className="p-2 text-zinc-400 hover:text-zinc-100 rounded-lg hover:bg-zinc-900 transition-colors"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause live stream' : 'Play live stream'}
            className="w-10 h-10 rounded-lg bg-orange-500 hover:bg-orange-400 text-zinc-950 flex items-center justify-center transition-colors shrink-0"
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
            onClick={onNext}
            aria-label="Next station"
            className="p-2 text-zinc-400 hover:text-zinc-100 rounded-lg hover:bg-zinc-900 transition-colors"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>

        {/* Right: Favorite & Volume */}
        <div className="hidden md:flex items-center gap-3 flex-1 justify-end">
          <button
            onClick={() => onToggleFavorite(station.id)}
            aria-label={isFavorite ? 'Remove station from favorites' : 'Save station to favorites'}
            className={`p-2 rounded-lg transition-colors ${
              isFavorite ? 'text-orange-400 bg-orange-500/10' : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
            }`}
          >
            <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
          </button>

          <div className="flex items-center gap-2 w-32">
            <button
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute radio' : 'Mute radio'}
              className="p-1.5 text-zinc-400 hover:text-zinc-100 transition-colors"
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
