import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Loader2,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
} from 'lucide-react';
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
  onRetryRefresh?: () => Promise<void> | void;
}

function formatBufferedTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}m ${rem}s`;
}

function getBufferedAheadSeconds(video: HTMLVideoElement | null): number {
  if (!video || !video.buffered || video.buffered.length === 0) return 0;
  const t = video.currentTime || 0;
  for (let i = 0; i < video.buffered.length; i++) {
    const start = video.buffered.start(i);
    const end = video.buffered.end(i);
    if (t >= start - 0.5 && t <= end) {
      return Math.max(0, end - t);
    }
  }
  return Math.max(0, video.buffered.end(video.buffered.length - 1) - t);
}

function toPreloadEndpoint(videoUrl: string, offsetBytes = 0): string | null {
  if (!videoUrl.startsWith('/m2afirimu/api/video/')) return null;
  const token = videoUrl.slice('/m2afirimu/api/video/'.length).split('?')[0];
  if (!token) return null;
  return offsetBytes > 0
    ? `/m2afirimu/api/preload/${token}?offset=${Math.floor(offsetBytes)}`
    : `/m2afirimu/api/preload/${token}`;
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
  onRetryRefresh,
}: VideoPlayerStageProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<{ destroy: () => void; startLoad?: () => void } | null>(null);
  const pendingSeekRef = useRef<{ time: number; autoplay: boolean } | null>(null);
  const wantAutoPlayRef = useRef(false);
  const hlsReadyRef = useRef(false);
  const attachedUrlRef = useRef('');
  const warmedUrlsRef = useRef<Set<string>>(new Set());
  const failedSourceUrlsRef = useRef<Set<string>>(new Set());
  const autoRetriedRef = useRef(false);
  const manualRefreshingRef = useRef(false);

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [hasStarted, setHasStarted] = useState(false);
  const [isPreloading, setIsPreloading] = useState(false);
  const [bufferedAheadSec, setBufferedAheadSec] = useState(0);
  const [isBuffering, setIsBuffering] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [playbackError, setPlaybackError] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);

  // Reset player state ONLY when navigating to a different title (ignore refresh re-fetches)
  useEffect(() => {
    if (manualRefreshingRef.current) return;
    setSelectedIndex(0);
    setHasStarted(false);
    setIsPreloading(false);
    setBufferedAheadSec(0);
    setIsBuffering(false);
    setPlaybackError('');
    pendingSeekRef.current = null;
    wantAutoPlayRef.current = false;
    hlsReadyRef.current = false;
    attachedUrlRef.current = '';
    autoRetriedRef.current = false;
    failedSourceUrlsRef.current.clear();
  }, [title]);

  const activeSource = sources[selectedIndex] || sources[0] || null;
  const activeUrl = activeSource?.url || '';

  // Automatically move to the next distinct source when the current stream fails.
  const advanceToNextSource = useCallback((): boolean => {
    if (activeUrl) failedSourceUrlsRef.current.add(activeUrl);
    const nextIndex = sources.findIndex(
      (source, index) => index !== selectedIndex && !failedSourceUrlsRef.current.has(source.url)
    );
    if (nextIndex < 0) {
      setIsBuffering(false);
      setPlaybackError('This source did not open. All available video sources have been tried. You can retry to scan for refreshed sources.');
      return false;
    }

    const video = videoRef.current;
    pendingSeekRef.current = {
      time: video?.currentTime || 0,
      autoplay: hasStarted,
    };
    wantAutoPlayRef.current = hasStarted;
    attachedUrlRef.current = '';
    setPlaybackError('');
    setIsBuffering(hasStarted);
    setIsPreloading(false);
    setBufferedAheadSec(0);
    setSelectedIndex(nextIndex);
    return true;
  }, [activeUrl, sources, selectedIndex, hasStarted]);

  const isHls = Boolean(
    activeSource &&
      (activeSource.type.toLowerCase().includes('mpegurl') ||
        activeUrl.toLowerCase().includes('.m3u8'))
  );

  // Proactively instruct server read-ahead cache to preload opening + 12 MiB on mount
  const warmServerAhead = useCallback(() => {
    if (!activeUrl || isHls || warmedUrlsRef.current.has(activeUrl)) return;
    warmedUrlsRef.current.add(activeUrl);
    const preloadUrl = toPreloadEndpoint(activeUrl, 0);
    if (preloadUrl) {
      fetch(preloadUrl).catch(() => undefined);
    } else {
      fetch(activeUrl, { headers: { Range: 'bytes=0-65535' } })
        .then((res) => res.body?.cancel())
        .catch(() => undefined);
    }
  }, [activeUrl, isHls]);

  useEffect(() => {
    warmServerAhead();
  }, [warmServerAhead]);

  const updateBufferedMetrics = useCallback(() => {
    const ahead = getBufferedAheadSeconds(videoRef.current);
    setBufferedAheadSec(ahead);
    if (ahead >= 4) {
      setIsPreloading(false);
    }
  }, []);

  // Gentle mid-playback stall recovery: warm ahead if waiting >4s
  useEffect(() => {
    if (!hasStarted || !isBuffering || playbackError || !activeUrl) return;
    const timer = window.setTimeout(() => {
      const video = videoRef.current;
      if (!video || video.paused) return;
      if (isHls && hlsRef.current?.startLoad) {
        hlsRef.current.startLoad();
        return;
      }
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
      const estimatedOffset =
        duration > 0 && video.currentTime > 0
          ? Math.max(0, Math.floor((video.currentTime / duration) * 450 * 1024 * 1024))
          : 0;
      const preloadUrl = toPreloadEndpoint(activeUrl, estimatedOffset);
      if (preloadUrl) {
        fetch(preloadUrl).catch(() => undefined);
      }
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [hasStarted, isBuffering, playbackError, activeUrl, isHls]);

  // Attach media when playback begins, preload is requested, quality switches, or retry triggers
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !activeUrl || (!hasStarted && !isPreloading)) return;

    let cancelled = false;
    setPlaybackError('');
    hlsReadyRef.current = false;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const applySeekAndMaybePlay = () => {
      updateBufferedMetrics();
      const pending = pendingSeekRef.current;
      if (pending) {
        if (pending.time > 0 && Number.isFinite(pending.time)) {
          try {
            video.currentTime = pending.time;
          } catch {
            // Ignore seek before metadata
          }
        }
        const shouldPlay = hasStarted && (pending.autoplay || wantAutoPlayRef.current);
        pendingSeekRef.current = null;
        if (shouldPlay) {
          wantAutoPlayRef.current = false;
          video.play().catch(() => undefined);
        }
      } else if (hasStarted && wantAutoPlayRef.current) {
        wantAutoPlayRef.current = false;
        video.play().catch(() => undefined);
      }
    };

    if (isHls) {
      (async () => {
        try {
          const { default: Hls } = await import('hls.js');
          if (cancelled) return;
          if (Hls.isSupported()) {
            attachedUrlRef.current = activeUrl;
            const hls = new Hls({
              enableWorker: true,
              lowLatencyMode: false,
              autoStartLoad: true,
              maxBufferLength: 60,
              maxMaxBufferLength: 180,
              maxBufferSize: 80 * 1000 * 1000,
              backBufferLength: 30,
              fragLoadingMaxRetry: 4,
              manifestLoadingMaxRetry: 3,
            });
            hlsRef.current = hls;
            hls.loadSource(activeUrl);
            hls.attachMedia(video);
            hls.on(Hls.Events.MANIFEST_PARSED, () => {
              hlsReadyRef.current = true;
              applySeekAndMaybePlay();
            });
            hls.on(Hls.Events.FRAG_BUFFERED, () => {
              updateBufferedMetrics();
            });
            hls.on(Hls.Events.ERROR, (_evt, data) => {
              if (data.fatal && hasStarted) {
                advanceToNextSource();
              }
            });
            return;
          }
        } catch {
          // Fall through to native HLS playback if supported
        }

        if (cancelled) return;
        if (attachedUrlRef.current !== activeUrl || video.error) {
          attachedUrlRef.current = activeUrl;
          video.src = activeUrl;
          video.preload = 'auto';
          video.load();
        }
        applySeekAndMaybePlay();
      })();

      return () => {
        cancelled = true;
        if (hlsRef.current) {
          hlsRef.current.destroy();
          hlsRef.current = null;
        }
        hlsReadyRef.current = false;
      };
    }

    const playbackUrl =
      reloadNonce > 0
        ? `${activeUrl}${activeUrl.includes('?') ? '&' : '?'}r=${reloadNonce}`
        : activeUrl;

    const needsLoad =
      attachedUrlRef.current !== playbackUrl || Boolean(video.error);
    if (needsLoad) {
      attachedUrlRef.current = playbackUrl;
      video.src = playbackUrl;
      video.preload = 'auto';
      video.load();
    } else if (video.preload !== 'auto') {
      video.preload = 'auto';
    }

    const onLoadedMetadata = () => applySeekAndMaybePlay();
    if (video.readyState >= 1) {
      applySeekAndMaybePlay();
    } else {
      video.addEventListener('loadedmetadata', onLoadedMetadata, { once: true });
    }

    return () => {
      cancelled = true;
      video.removeEventListener('loadedmetadata', onLoadedMetadata);
    };
  }, [activeUrl, isHls, hasStarted, isPreloading, reloadNonce, updateBufferedMetrics, advanceToNextSource]);

  const handlePreloadBuffer = () => {
    if (!activeUrl || isPreloading) return;
    setPlaybackError('');
    setIsPreloading(true);
    warmServerAhead();
    const preloadUrl = toPreloadEndpoint(activeUrl, 0);
    if (preloadUrl) {
      fetch(preloadUrl).catch(() => undefined);
    }
    const video = videoRef.current;
    if (video && !isHls) {
      const playbackUrl =
        reloadNonce > 0
          ? `${activeUrl}${activeUrl.includes('?') ? '&' : '?'}r=${reloadNonce}`
          : activeUrl;
      if (attachedUrlRef.current !== playbackUrl || video.error) {
        attachedUrlRef.current = playbackUrl;
        video.src = playbackUrl;
        video.preload = 'auto';
        video.load();
      } else {
        video.preload = 'auto';
      }
    }
  };

  const handleQualitySwitch = (idx: number) => {
    if (idx === selectedIndex) return;
    const video = videoRef.current;
    autoRetriedRef.current = false;
    failedSourceUrlsRef.current.delete(sources[idx]?.url || '');
    setBufferedAheadSec(0);
    setIsPreloading(false);
    if (video && hasStarted) {
      pendingSeekRef.current = {
        time: video.currentTime || 0,
        autoplay: !video.paused,
      };
      setIsBuffering(true);
    }
    attachedUrlRef.current = '';
    setSelectedIndex(idx);
  };

  const handleStart = () => {
    if (!activeUrl) return;
    autoRetriedRef.current = false;
    setPlaybackError('');
    setHasStarted(true);
    setIsBuffering(bufferedAheadSec < 1);
    wantAutoPlayRef.current = true;

    const video = videoRef.current;
    if (video && !isHls) {
      const playbackUrl =
        reloadNonce > 0
          ? `${activeUrl}${activeUrl.includes('?') ? '&' : '?'}r=${reloadNonce}`
          : activeUrl;
      if (attachedUrlRef.current !== playbackUrl || video.error) {
        attachedUrlRef.current = playbackUrl;
        video.src = playbackUrl;
        video.preload = 'auto';
        video.load();
      } else {
        video.preload = 'auto';
      }
      video
        .play()
        .then(() => {
          wantAutoPlayRef.current = false;
          setIsBuffering(false);
        })
        .catch(() => {
          // Wait for loadedmetadata listener to trigger play cleanly
        });
    } else if (video && hlsReadyRef.current) {
      video
        .play()
        .then(() => {
          wantAutoPlayRef.current = false;
          setIsBuffering(false);
        })
        .catch(() => undefined);
    }
  };

  const handleRetry = async () => {
    failedSourceUrlsRef.current.clear();
    setSelectedIndex(0);
    autoRetriedRef.current = true;
    manualRefreshingRef.current = true;
    setPlaybackError('');
    setHasStarted(true);
    setIsBuffering(true);
    wantAutoPlayRef.current = true;
    attachedUrlRef.current = '';

    if (onRetryRefresh) {
      setIsRefreshing(true);
      try {
        await onRetryRefresh();
      } finally {
        setIsRefreshing(false);
      }
    }
    manualRefreshingRef.current = false;
    setReloadNonce((n) => n + 1);
  };

  const preloadReady = bufferedAheadSec >= 3;

  return (
    <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0D0F15]">
      <div
        className="relative aspect-video w-full overflow-hidden bg-[#06070A]"
        onContextMenu={(e) => e.preventDefault()}
      >
        {activeSource && (
          <video
            id="player"
            ref={videoRef}
            controls={hasStarted}
            controlsList="nodownload"
            disableRemotePlayback
            draggable={false}
            playsInline
            poster={poster || undefined}
            preload={hasStarted || isPreloading ? 'auto' : 'none'}
            onContextMenu={(e) => e.preventDefault()}
            onLoadStart={() => {
              if (hasStarted) setIsBuffering(true);
            }}
            onProgress={updateBufferedMetrics}
            onTimeUpdate={updateBufferedMetrics}
            onLoadedData={updateBufferedMetrics}
            onCanPlayThrough={() => {
              updateBufferedMetrics();
              setIsPreloading(false);
              setIsBuffering(false);
            }}
            onWaiting={() => {
              if (hasStarted) setIsBuffering(true);
            }}
            onSeeking={() => {
              if (hasStarted) setIsBuffering(true);
            }}
            onCanPlay={() => {
              updateBufferedMetrics();
              setIsBuffering(false);
            }}
            onPlaying={() => setIsBuffering(false)}
            onSeeked={() => {
              updateBufferedMetrics();
              setIsBuffering(false);
            }}
            onError={() => {
              const video = videoRef.current;
              if (!hasStarted || !video?.currentSrc || video?.error?.code === 1) {
                return;
              }
              advanceToNextSource();
            }}
            className={`h-full w-full bg-black object-contain ${
              hasStarted ? 'opacity-100' : 'pointer-events-none opacity-0'
            }`}
          />
        )}

        {!hasStarted && (
          <>
            <PosterImage
              src={poster}
              alt={title}
              kind={posterKind}
              fetchPriority="high"
              className="h-full w-full scale-105 object-cover blur-md brightness-[0.35]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#08090C] via-[#08090C]/45 to-black/30" />
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
              {activeSource ? (
                <>
                  <button
                    type="button"
                    onMouseEnter={warmServerAhead}
                    onFocus={warmServerAhead}
                    onTouchStart={warmServerAhead}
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

                  <div className="mt-4 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handlePreloadBuffer}
                      disabled={isPreloading}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-[#0D0F15]/85 px-3.5 text-xs font-medium text-zinc-200 backdrop-blur-sm transition-colors hover:border-amber-400/50 hover:text-amber-300 disabled:opacity-75"
                    >
                      {isPreloading ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                          <span>Preloading buffer...</span>
                        </>
                      ) : preloadReady ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-amber-400" />
                          <span>Buffered {formatBufferedTime(bufferedAheadSec)} ahead</span>
                        </>
                      ) : (
                        <span>Preload Before Play</span>
                      )}
                    </button>
                  </div>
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

        {hasStarted && (isBuffering || isRefreshing) && !playbackError && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35">
            <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#0D0F15]/90 px-4 py-2.5 text-xs font-medium text-zinc-200 shadow-lg">
              <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
              <span>{isRefreshing ? 'Refreshing stream...' : 'Loading stream...'}</span>
            </div>
          </div>
        )}

        {hasStarted && playbackError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#08090C]/90 p-6 text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/25 bg-amber-400/10 text-amber-400">
              <AlertCircle className="h-5 w-5" />
            </div>
            <p className="max-w-md text-sm text-zinc-200">{playbackError}</p>
            <button
              type="button"
              onClick={handleRetry}
              disabled={isRefreshing}
              className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-400 px-4 text-xs font-semibold text-[#08090C] hover:bg-amber-300 disabled:opacity-60"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{isRefreshing ? 'Refreshing...' : 'Retry Stream'}</span>
            </button>
          </div>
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
          {activeSource && bufferedAheadSec >= 1 && (
            <span className="ml-2 hidden text-xs text-zinc-400 sm:inline tabular-nums">
              Buffered {formatBufferedTime(bufferedAheadSec)} ahead
            </span>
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
