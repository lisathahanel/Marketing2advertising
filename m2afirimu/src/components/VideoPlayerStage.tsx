import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { AlertCircle, Maximize2, Minimize2, Play, RotateCcw } from 'lucide-react';
import type { VideoSource } from '../types/catalog';
import { PosterImage } from './PosterImage';

interface VideoPlayerStageProps {
  title: string;
  subtitle: string;
  poster: string;
  posterKind?: 'movie' | 'episode';
  sources: VideoSource[];
  rightControls?: React.ReactNode;
  allowTheaterToggle?: boolean;
  theaterWide?: boolean;
  onToggleTheater?: () => void;
}

export function VideoPlayerStage({
  title,
  subtitle,
  poster,
  posterKind = 'movie',
  sources,
  rightControls,
  allowTheaterToggle = false,
  theaterWide = false,
  onToggleTheater,
}: VideoPlayerStageProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const pendingSeekRef = useRef<{ time: number; autoplay: boolean } | null>(null);

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [hasStarted, setHasStarted] = useState(false);
  const [playbackError, setPlaybackError] = useState('');

  // Reset selection when sources change (e.g., navigating to a new movie/episode)
  useEffect(() => {
    setSelectedIndex(0);
    setHasStarted(false);
    setPlaybackError('');
    pendingSeekRef.current = null;
  }, [sources]);

  const activeSource = sources[selectedIndex] || sources[0] || null;
  const isHls = Boolean(
    activeSource &&
      (activeSource.type.toLowerCase().includes('mpegurl') ||
        activeSource.url.toLowerCase().includes('.m3u8'))
  );

  // Attach HLS or native HTML5 source whenever activeSource or hasStarted changes
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !hasStarted || !activeSource) return;

    setPlaybackError('');

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const restoreAndPlay = () => {
      const pending = pendingSeekRef.current;
      if (pending) {
        if (pending.time > 0 && Number.isFinite(pending.time)) {
          try {
            video.currentTime = pending.time;
          } catch {
            // Ignore seek failure before metadata
          }
        }
        if (pending.autoplay) {
          video.play().catch(() => undefined);
        }
        pendingSeekRef.current = null;
      } else {
        video.play().catch(() => undefined);
      }
    };

    if (isHls && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
      });
      hlsRef.current = hls;
      hls.loadSource(activeSource.url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, restoreAndPlay);
      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data.fatal) {
          setPlaybackError('This stream could not be loaded. Try another quality or retry.');
        }
      });
      return () => {
        hls.destroy();
        hlsRef.current = null;
      };
    }

    // Native MP4 / native Safari HLS playback
    video.src = activeSource.url;
    video.load();
    const onLoadedMetadata = () => restoreAndPlay();
    video.addEventListener('loadedmetadata', onLoadedMetadata, { once: true });

    return () => {
      video.removeEventListener('loadedmetadata', onLoadedMetadata);
    };
  }, [activeSource, hasStarted, isHls]);

  const handleQualitySwitch = (idx: number) => {
    if (idx === selectedIndex) return;
    const video = videoRef.current;
    if (video && hasStarted) {
      pendingSeekRef.current = {
        time: video.currentTime || 0,
        autoplay: !video.paused,
      };
    }
    setSelectedIndex(idx);
  };

  const handleStart = () => {
    if (!activeSource) return;
    setPlaybackError('');
    setHasStarted(true);
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0D0F15]">
      <div className="relative aspect-video w-full overflow-hidden bg-[#06070A]">
        {hasStarted && activeSource ? (
          <>
            <video
              id="player"
              ref={videoRef}
              controls
              playsInline
              poster={poster || undefined}
              preload="metadata"
              onError={() =>
                setPlaybackError('Playback failed for this quality. Try switching quality or retrying.')
              }
              className="h-full w-full bg-black object-contain"
            >
              {!isHls && (
                <source src={activeSource.url} type={activeSource.type || 'video/mp4'} />
              )}
            </video>

            {playbackError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#08090C]/90 p-6 text-center">
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/25 bg-amber-400/10 text-amber-400">
                  <AlertCircle className="h-5 w-5" />
                </div>
                <p className="max-w-md text-sm text-zinc-200">{playbackError}</p>
                <button
                  type="button"
                  onClick={() => {
                    setPlaybackError('');
                    setHasStarted(false);
                    setTimeout(() => setHasStarted(true), 50);
                  }}
                  className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-400 px-4 text-xs font-semibold text-[#08090C] hover:bg-amber-300"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Retry Stream</span>
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <PosterImage
              src={poster}
              alt={title}
              kind={posterKind}
              className="h-full w-full scale-105 object-cover blur-md brightness-[0.35]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#08090C] via-[#08090C]/45 to-black/30" />
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
              {activeSource ? (
                <>
                  <button
                    type="button"
                    onClick={handleStart}
                    className="flex h-16 w-16 items-center justify-center rounded-full bg-amber-400 text-[#08090C] shadow-xl transition-transform duration-200 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                    aria-label={`Play ${title}`}
                  >
                    <Play className="ml-1 h-7 w-7 fill-current" />
                  </button>
                  <p className="mt-4 font-display text-lg font-semibold text-[#F4F4F6] sm:text-xl">
                    Watch {title}
                  </p>
                  <p className="mt-1 text-xs text-zinc-300">
                    {subtitle} · {activeSource.quality}
                  </p>
                </>
              ) : (
                <>
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-zinc-300">
                    <AlertCircle className="h-5 w-5" />
                  </div>
                  <p className="font-display text-lg font-semibold text-[#F4F4F6]">
                    Stream Unavailable
                  </p>
                  <p className="mt-1 max-w-md text-xs text-zinc-400">
                    No playable video stream was returned for this title yet.
                  </p>
                </>
              )}
            </div>
          </>
        )}
      </div>

      {/* Player Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.08] bg-[#101219] px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-medium text-zinc-400">Quality</span>
          {sources.length > 0 ? (
            sources.map((src, idx) => (
              <button
                key={`${src.quality}-${idx}`}
                type="button"
                onClick={() => handleQualitySwitch(idx)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  selectedIndex === idx
                    ? 'bg-amber-400 text-[#08090C]'
                    : 'bg-white/[0.05] text-zinc-300 hover:bg-white/[0.1]'
                }`}
              >
                {src.quality}
              </button>
            ))
          ) : (
            <span className="text-xs text-zinc-500">Unavailable</span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {rightControls}
          {allowTheaterToggle && onToggleTheater && (
            <button
              type="button"
              onClick={onToggleTheater}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-white/25 whitespace-nowrap shrink-0"
            >
              {theaterWide ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
              <span>{theaterWide ? 'Standard View' : 'Theater View'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
