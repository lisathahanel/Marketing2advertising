import Hls from 'hls.js';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  DownloadCloud,
  Expand,
  ExternalLink,
  LayoutGrid,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  PictureInPicture2,
  Play,
  RefreshCw,
  ShieldAlert,
  Shuffle,
  Square,
  Star,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  formatBytes,
  formatDuration,
  startLiveBroadcastRecording,
  type LiveRecorderHandle,
  type RecordingProgress,
} from '../lib/offlineDvr';
import type { ChannelDetail, ChannelSummary } from '../types';
import { ChannelGlyph, formatGlyphLabel } from './ChannelGlyph';

interface VideoPlayerProps {
  channel: ChannelSummary | null;
  channelNumber: number | null;
  programTitle?: string;
  detail: ChannelDetail | null;
  loading: boolean;
  error: string | null;
  isFavorite: boolean;
  isTheater: boolean;
  isPip: boolean;
  autoPip: boolean;
  onToggleFavorite: (channel: ChannelSummary) => void;
  onToggleTheater: () => void;
  onTogglePip: () => void;
  onExpandFromPip: () => void;
  onClosePip: () => void;
  onToggleAutoPip: () => void;
  onAddToWall: (channel: ChannelSummary) => void;
  onRecordingSaved?: () => void;
  onOpenOffline?: () => void;
  onRandomChannel: () => void;
  onPrevChannel: () => void;
  onNextChannel: () => void;
  onRetry: () => void;
}

export function VideoPlayer({
  channel,
  channelNumber,
  programTitle,
  detail,
  loading,
  error,
  isFavorite,
  isTheater,
  isPip,
  autoPip,
  onToggleFavorite,
  onToggleTheater,
  onTogglePip,
  onExpandFromPip,
  onClosePip,
  onToggleAutoPip,
  onAddToWall,
  onRecordingSaved,
  onOpenOffline,
  onRandomChannel,
  onPrevChannel,
  onNextChannel,
  onRetry,
}: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const recorderRef = useRef<LiveRecorderHandle | null>(null);

  const [streamIndex, setStreamIndex] = useState(0);
  const [useRelay, setUseRelay] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const [playbackStatus, setPlaybackStatus] = useState<'idle' | 'buffering' | 'playing' | 'error'>('idle');
  const [streamErrorMsg, setStreamErrorMsg] = useState<string | null>(null);
  const [resolutionLabel, setResolutionLabel] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [recordingStatus, setRecordingStatus] = useState<'idle' | 'recording' | 'saving' | 'saved'>('idle');
  const [recProgress, setRecProgress] = useState<RecordingProgress>({ durationSec: 0, sizeBytes: 0, segmentCount: 0 });
  const [recError, setRecError] = useState<string | null>(null);

  const streams = detail?.streams ?? [];
  const activeStream = streams[streamIndex] ?? null;

  useEffect(() => {
    recorderRef.current?.cancel();
    recorderRef.current = null;
    setRecordingStatus('idle');
    setRecProgress({ durationSec: 0, sizeBytes: 0, segmentCount: 0 });
    setRecError(null);
  }, [detail?.slug, streamIndex]);

  useEffect(() => {
    return () => {
      recorderRef.current?.cancel();
      recorderRef.current = null;
    };
  }, []);

  useEffect(() => {
    setStreamIndex(0);
    setStreamErrorMsg(null);
    setResolutionLabel(null);
    if (detail?.streams?.[0]) {
      const firstUrl = detail.streams[0].url;
      const needsHttpsRelay =
        typeof window !== 'undefined' &&
        window.location.protocol === 'https:' &&
        firstUrl.startsWith('http://');
      setUseRelay(needsHttpsRelay);
    } else {
      setUseRelay(false);
    }
  }, [detail?.slug]);

  const effectiveUrl = useMemo(() => {
    if (!activeStream) return null;
    if (activeStream.streamType !== 'hls') return activeStream.url;
    if (useRelay) {
      return `/api/m2a/stream?url=${encodeURIComponent(activeStream.url)}`;
    }
    return activeStream.url;
  }, [activeStream, useRelay]);

  useEffect(() => {
    const video = videoRef.current;
    if (!activeStream) {
      setPlaybackStatus('idle');
      return;
    }
    if (activeStream.streamType !== 'hls') {
      setPlaybackStatus('playing');
      setStreamErrorMsg(null);
      return;
    }
    if (!video || !effectiveUrl) {
      return;
    }

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    setPlaybackStatus('buffering');
    setStreamErrorMsg(null);

    let settled = false;
    const handleFailure = () => {
      if (settled) return;
      settled = true;
      if (!useRelay) {
        setUseRelay(true);
        return;
      }
      if (streamIndex + 1 < streams.length) {
        const nextIdx = streamIndex + 1;
        const nextUrl = streams[nextIdx].url;
        setStreamIndex(nextIdx);
        setUseRelay(
          typeof window !== 'undefined' &&
            window.location.protocol === 'https:' &&
            nextUrl.startsWith('http://')
        );
        return;
      }
      setPlaybackStatus('error');
      setStreamErrorMsg('This broadcast feed is currently unreachable.');
    };

    const stallWatchdog = setTimeout(() => {
      handleFailure();
    }, 6500);

    if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        backBufferLength: 30,
        manifestLoadingTimeOut: 5500,
        levelLoadingTimeOut: 5500,
        fragLoadingTimeOut: 9000,
      });
      hlsRef.current = hls;
      hls.loadSource(effectiveUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_e, data) => {
        clearTimeout(stallWatchdog);
        const topLevel = data.levels?.[data.levels.length - 1];
        if (topLevel?.height) {
          setResolutionLabel(`${topLevel.height}p`);
        } else if (activeStream.quality) {
          setResolutionLabel(activeStream.quality);
        }
        video.volume = volume;
        video.muted = isMuted;
        video
          .play()
          .then(() => {
            setIsPlaying(true);
            setPlaybackStatus('playing');
          })
          .catch(() => {
            video.muted = true;
            setIsMuted(true);
            video.play().catch(() => {});
          });
      });

      hls.on(Hls.Events.LEVEL_SWITCHED, (_e, data) => {
        const lvl = hls.levels?.[data.level];
        if (lvl?.height) {
          setResolutionLabel(`${lvl.height}p`);
        }
      });

      hls.on(Hls.Events.ERROR, (_e, data) => {
        if (data.fatal) {
          clearTimeout(stallWatchdog);
          hls.destroy();
          hlsRef.current = null;
          handleFailure();
        }
      });

      return () => {
        clearTimeout(stallWatchdog);
        hls.destroy();
        hlsRef.current = null;
      };
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = effectiveUrl;
      const onCanPlay = () => {
        clearTimeout(stallWatchdog);
        setPlaybackStatus('playing');
        video.play().catch(() => {});
      };
      const onError = () => {
        clearTimeout(stallWatchdog);
        handleFailure();
      };
      video.addEventListener('canplay', onCanPlay);
      video.addEventListener('error', onError);
      return () => {
        clearTimeout(stallWatchdog);
        video.removeEventListener('canplay', onCanPlay);
        video.removeEventListener('error', onError);
      };
    } else {
      clearTimeout(stallWatchdog);
      setPlaybackStatus('error');
      setStreamErrorMsg('HLS playback is not supported in this browser.');
    }
  }, [effectiveUrl, activeStream?.streamType, streamIndex, useRelay]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = volume;
    video.muted = isMuted;
  }, [volume, isMuted]);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      video.pause();
      setIsPlaying(false);
    }
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      el.requestFullscreen().catch(() => {});
    }
  };

  const toggleNativeOsPip = async () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled) {
        await video.requestPictureInPicture();
      }
    } catch {
      // ignore if blocked by iframe policy
    }
  };

  const canNativePip =
    typeof document !== 'undefined' &&
    Boolean(document.pictureInPictureEnabled) &&
    activeStream?.streamType === 'hls';

  const handleCopyShare = async () => {
    if (!channel) return;
    const shareUrl = `${window.location.origin}/?channel=${encodeURIComponent(channel.slug)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleToggleOfflineRecord = async () => {
    if (!displayChannel || !activeStream || activeStream.streamType !== 'hls') return;

    if (recordingStatus === 'recording' && recorderRef.current) {
      setRecordingStatus('saving');
      try {
        await recorderRef.current.stopAndSave();
        recorderRef.current = null;
        setRecordingStatus('saved');
        onRecordingSaved?.();
      } catch (err) {
        recorderRef.current = null;
        setRecordingStatus('idle');
        setRecError(err instanceof Error ? err.message : 'Unable to save broadcast.');
      }
      return;
    }

    setRecError(null);
    setRecProgress({ durationSec: 0, sizeBytes: 0, segmentCount: 0 });
    setRecordingStatus('recording');

    recorderRef.current = startLiveBroadcastRecording({
      slug: displayChannel.slug,
      channelName: displayChannel.name,
      glyph: displayChannel.glyph,
      countryCode: displayChannel.countryCode,
      programTitle: programTitle || `${displayChannel.name} Broadcast`,
      streamUrl: activeStream.url,
      onProgress: (p) => setRecProgress(p),
      onAutoSaved: () => {
        recorderRef.current = null;
        setRecordingStatus('saved');
        onRecordingSaved?.();
      },
      onError: (msg) => {
        recorderRef.current = null;
        setRecordingStatus('idle');
        setRecError(msg);
      },
    });
  };

  const displayChannel = detail || channel;
  const summaryChannel: ChannelSummary | null = displayChannel
    ? {
        slug: displayChannel.slug,
        name: displayChannel.name,
        glyph: displayChannel.glyph,
        countryCode: displayChannel.countryCode,
        countryName: displayChannel.countryName ?? undefined,
      }
    : null;

  return (
    <section
      aria-label={isPip ? 'Picture-in-Picture broadcast player' : 'Live broadcast player'}
      className={
        isPip
          ? 'fixed bottom-4 right-4 z-40 w-[256px] sm:w-[360px] lg:w-[400px] rounded-xl border border-[#0099FF]/70 bg-[#081222] shadow-[0_20px_50px_rgba(0,0,0,0.75)] overflow-hidden'
          : 'rounded-xl border border-[#1B3155] bg-[#081222] overflow-hidden'
      }
    >
      {/* 16:9 Broadcast Viewport */}
      <div ref={containerRef} className="relative aspect-video w-full bg-[#030711]">
        {activeStream && activeStream.streamType === 'hls' ? (
          <video
            ref={videoRef}
            playsInline
            onClick={togglePlay}
            onPlaying={() => {
              setIsPlaying(true);
              setPlaybackStatus('playing');
            }}
            onPause={() => setIsPlaying(false)}
            onWaiting={() => setPlaybackStatus('buffering')}
            className="h-full w-full object-contain cursor-pointer"
          />
        ) : activeStream && (activeStream.streamType === 'youtube' || activeStream.streamType === 'iframe') ? (
          <iframe
            src={activeStream.url}
            title={displayChannel?.name || 'Live Stream'}
            className="h-full w-full border-0"
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
          />
        ) : null}

        {/* Top-left Broadcast Bug Overlay */}
        {displayChannel && playbackStatus === 'playing' && (
          <div className="pointer-events-none absolute top-3.5 left-3.5 flex items-center gap-2 rounded-md bg-[#040B16]/80 px-2.5 py-1 backdrop-blur-sm border border-[#233E68]">
            {channelNumber && (
              <>
                <span className="font-mono text-[11px] font-semibold tabular-nums text-[#38BDF8]">
                  CH {channelNumber}
                </span>
                <span className="text-white/25" aria-hidden="true">·</span>
              </>
            )}
            <span className="font-mono text-[11px] font-semibold tracking-wider text-white">LIVE</span>
            {resolutionLabel && (
              <>
                <span className="text-white/25" aria-hidden="true">·</span>
                <span className="font-mono text-[11px] tabular-nums text-[#9BB2D1]">{resolutionLabel}</span>
              </>
            )}
          </div>
        )}

        {/* Loading / Buffering overlay */}
        {(loading || (playbackStatus === 'buffering' && !streamErrorMsg)) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#040A15]/85 backdrop-blur-[2px] p-6 text-center">
            <Loader2 className="w-8 h-8 text-[#0099FF] animate-spin mb-3" />
            <p className="text-sm font-medium text-white">
              Remoting broadcast signal...
            </p>
            <p className="text-xs text-[#8AA5C8] mt-1">
              Connecting directly to m2a
            </p>
          </div>
        )}

        {/* Empty State */}
        {!displayChannel && !loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
            <p className="font-display text-xl font-semibold text-white mb-2">
              Select a channel to begin watching
            </p>
            <p className="text-sm text-[#8AA5C8] max-w-md mb-5">
              Choose a bouquet, open the Live TV Guide, or zap into a random channel.
            </p>
            <button
              type="button"
              onClick={onRandomChannel}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0099FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0080D6] transition-colors"
            >
              <Shuffle className="w-4 h-4" />
              <span>Zap Random Channel</span>
            </button>
          </div>
        )}

        {/* Error / Geo-blocked overlay */}
        {displayChannel && !loading && (error || streamErrorMsg || detail?.geoBlocked || streams.length === 0) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#040A15]/95 p-6 text-center">
            <ShieldAlert className="w-8 h-8 text-amber-400 mb-3" />
            <h3 className="font-display text-lg font-semibold text-white mb-1">
              {detail?.geoBlocked
                ? 'Regional Broadcast Restriction'
                : 'Signal Temporarily Unavailable'}
            </h3>
            <p className="text-sm text-[#8AA5C8] max-w-md mb-5">
              {detail?.geoBlocked
                ? `${displayChannel.name} is restricted in your current region.`
                : error || streamErrorMsg || 'No active stream feeds responded for this channel right now.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {!useRelay && activeStream && (
                <button
                  type="button"
                  onClick={() => setUseRelay(true)}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#233D66] bg-[#0D1A30] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#142645] transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Try Relay Mode</span>
                </button>
              )}
              {streamIndex + 1 < streams.length && (
                <button
                  type="button"
                  onClick={() => {
                    setStreamIndex((i) => i + 1);
                    setStreamErrorMsg(null);
                  }}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#233D66] bg-[#0D1A30] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#142645] transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Switch Mirror ({streamIndex + 2}/{streams.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-2 rounded-lg border border-[#233D66] bg-[#0D1A30] px-3.5 py-2 text-xs font-medium text-[#9BB2D1] hover:bg-[#142645] transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
              <button
                type="button"
                onClick={onNextChannel}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0099FF] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0080D6] transition-colors"
              >
                <ChevronRight className="w-3.5 h-3.5" />
                <span>Next Channel</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Compact Mini-Player Bar when in Picture-in-Picture mode */}
      {isPip && displayChannel && (
        <div className="flex items-center justify-between gap-2 border-t border-[#162844] bg-[#0A1527] px-3 py-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              {channelNumber && (
                <span className="font-mono text-[11px] font-semibold tabular-nums text-[#38BDF8] shrink-0">
                  CH {channelNumber}
                </span>
              )}
              <p className="truncate text-xs font-semibold text-white">{displayChannel.name}</p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onPrevChannel}
              aria-label="Previous channel"
              title="Previous channel"
              className="p-1.5 rounded-md text-[#9BB2D1] hover:text-white hover:bg-[#11223E] transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onNextChannel}
              aria-label="Next channel"
              title="Next channel"
              className="p-1.5 rounded-md text-[#9BB2D1] hover:text-white hover:bg-[#11223E] transition-colors"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            {activeStream?.streamType === 'hls' && (
              <>
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  title={isPlaying ? 'Pause' : 'Play'}
                  className="p-1.5 rounded-md text-white hover:bg-[#11223E] transition-colors"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  aria-label={isMuted ? 'Unmute' : 'Mute'}
                  title={isMuted ? 'Unmute' : 'Mute'}
                  className="p-1.5 rounded-md text-[#9BB2D1] hover:text-white hover:bg-[#11223E] transition-colors"
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="w-3.5 h-3.5" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                </button>
              </>
            )}
            {canNativePip && (
              <button
                type="button"
                onClick={toggleNativeOsPip}
                aria-label="Pop out browser Picture-in-Picture window"
                title="Pop out browser window"
                className="hidden sm:inline-flex p-1.5 rounded-md text-[#9BB2D1] hover:text-white hover:bg-[#11223E] transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onExpandFromPip}
              aria-label="Return to full player"
              title="Return to full stage"
              className="p-1.5 rounded-md bg-[#0099FF] text-white hover:bg-[#0080D6] transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClosePip}
              aria-label="Close Picture-in-Picture"
              title="Close Picture-in-Picture"
              className="p-1.5 rounded-md text-[#9BB2D1] hover:text-white hover:bg-[#11223E] transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Decoder Control Deck (Docked Full Stage) */}
      {!isPip && displayChannel && summaryChannel && (
        <div className="flex flex-col gap-3 border-t border-[#162844] bg-[#0A1527] px-4 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#1E355C] bg-[#050C18] text-[#38BDF8]">
                <ChannelGlyph glyph={displayChannel.glyph} className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  {channelNumber && (
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#38BDF8] shrink-0">
                      CH {channelNumber}
                    </span>
                  )}
                  <h1 className="font-display text-base sm:text-lg font-semibold text-white truncate">
                    {displayChannel.name}
                  </h1>
                </div>
                <div className="flex items-center gap-2 text-xs text-[#8AA5C8]">
                  <span>{formatGlyphLabel(displayChannel.glyph)}</span>
                  {(detail?.countryName || displayChannel.countryCode) && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{detail?.countryName || displayChannel.countryCode}</span>
                    </>
                  )}
                  {(resolutionLabel || activeStream?.quality) && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {resolutionLabel || activeStream?.quality}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Decoder Surf + Transport Controls */}
            <div className="flex flex-wrap items-center gap-1.5">
              {/* Channel Up / Down Remote Surf */}
              <div className="inline-flex items-center rounded-lg border border-[#1C3254] bg-[#060E1C] p-0.5 mr-1">
                <button
                  type="button"
                  onClick={onPrevChannel}
                  title="Previous channel"
                  aria-label="Previous channel"
                  className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-mono text-[#9BB2D1] hover:bg-[#11223E] hover:text-white transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>CH-</span>
                </button>
                <button
                  type="button"
                  onClick={onNextChannel}
                  title="Next channel"
                  aria-label="Next channel"
                  className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-mono text-[#9BB2D1] hover:bg-[#11223E] hover:text-white transition-colors"
                >
                  <span>CH+</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {activeStream?.streamType === 'hls' && (
                <>
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#1C3254] bg-[#060E1C] text-white hover:bg-[#11223E] transition-colors"
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  </button>

                  <div className="flex items-center gap-1.5 rounded-lg border border-[#1C3254] bg-[#060E1C] px-2.5 h-9">
                    <button
                      type="button"
                      onClick={() => setIsMuted((m) => !m)}
                      aria-label={isMuted ? 'Unmute' : 'Mute'}
                      className="text-[#9BB2D1] hover:text-white transition-colors"
                    >
                      {isMuted || volume === 0 ? (
                        <VolumeX className="w-4 h-4" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={isMuted ? 0 : volume}
                      onChange={(e) => {
                        const v = Number.parseFloat(e.target.value);
                        setVolume(v);
                        if (v > 0 && isMuted) setIsMuted(false);
                      }}
                      aria-label="Volume"
                      className="w-16 accent-[#0099FF] cursor-pointer hidden sm:block"
                    />
                  </div>
                </>
              )}

              <button
                type="button"
                onClick={() => onToggleFavorite(summaryChannel)}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isFavorite
                    ? 'border-amber-400/40 bg-amber-400/10 text-amber-300'
                    : 'border-[#1C3254] bg-[#060E1C] text-[#9BB2D1] hover:text-white hover:bg-[#11223E]'
                }`}
              >
                <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-amber-400' : ''}`} />
                <span className="hidden sm:inline">{isFavorite ? 'In List' : 'My List'}</span>
              </button>

              <button
                type="button"
                onClick={() => onAddToWall(summaryChannel)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#1C3254] bg-[#060E1C] px-3 text-xs font-medium text-[#9BB2D1] hover:text-white hover:bg-[#11223E] transition-colors whitespace-nowrap shrink-0"
                title="Add to Multiview Wall"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Add to Wall</span>
              </button>

              {activeStream?.streamType === 'hls' && (
                <button
                  type="button"
                  disabled={recordingStatus === 'saving'}
                  onClick={() => void handleToggleOfflineRecord()}
                  title={
                    recordingStatus === 'recording'
                      ? 'Stop and save recording for offline playback'
                      : 'Record live broadcast to watch offline'
                  }
                  className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    recordingStatus === 'recording'
                      ? 'border-rose-500/50 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                      : recordingStatus === 'saved'
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-[#1C3254] bg-[#060E1C] text-[#9BB2D1] hover:text-white hover:border-[#0099FF] hover:bg-[#11223E]'
                  }`}
                >
                  {recordingStatus === 'recording' ? (
                    <>
                      <Square className="w-3 h-3 fill-current" />
                      <span className="font-mono tabular-nums">
                        Stop · {formatDuration(recProgress.durationSec)} ({formatBytes(recProgress.sizeBytes)})
                      </span>
                    </>
                  ) : recordingStatus === 'saving' ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : recordingStatus === 'saved' ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Saved Offline</span>
                    </>
                  ) : (
                    <>
                      <DownloadCloud className="w-3.5 h-3.5 text-[#38BDF8]" />
                      <span className="hidden sm:inline">Save Offline</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={handleCopyShare}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#1C3254] bg-[#060E1C] px-3 text-xs font-medium text-[#9BB2D1] hover:text-white hover:bg-[#11223E] transition-colors whitespace-nowrap shrink-0"
                title="Copy channel link"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span className="hidden md:inline">{copiedLink ? 'Copied' : 'Share'}</span>
              </button>

              <button
                type="button"
                onClick={onTogglePip}
                aria-label="Picture in Picture"
                title="Watch in floating Picture-in-Picture while browsing"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#1C3254] bg-[#060E1C] px-3 text-xs font-medium text-[#9BB2D1] hover:text-white hover:border-[#0099FF] hover:bg-[#11223E] transition-colors whitespace-nowrap shrink-0"
              >
                <PictureInPicture2 className="w-4 h-4 text-[#38BDF8]" />
                <span className="hidden sm:inline">PiP</span>
              </button>

              <button
                type="button"
                onClick={onToggleTheater}
                aria-label={isTheater ? 'Exit theater width' : 'Theater width'}
                title={isTheater ? 'Standard width' : 'Theater width'}
                className="hidden lg:inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#1C3254] bg-[#060E1C] text-[#9BB2D1] hover:text-white hover:bg-[#11223E] transition-colors"
              >
                {isTheater ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label="Fullscreen"
                title="Fullscreen"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#1C3254] bg-[#060E1C] text-[#9BB2D1] hover:text-white hover:bg-[#11223E] transition-colors"
              >
                <Expand className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#162844] text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {streams.length > 0 && (
                <>
                  <span className="text-[#7C98BD] mr-1">Signal Feeds:</span>
                  {streams.map((s, idx) => (
                    <button
                      key={`${s.id}-${idx}`}
                      type="button"
                      onClick={() => {
                        setStreamIndex(idx);
                        setStreamErrorMsg(null);
                        setUseRelay(
                          typeof window !== 'undefined' &&
                            window.location.protocol === 'https:' &&
                            s.url.startsWith('http://')
                        );
                      }}
                      className={`rounded-md px-2.5 py-1 font-mono tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                        idx === streamIndex
                          ? 'bg-[#0099FF] text-white font-semibold'
                          : 'bg-[#060E1C] text-[#9BB2D1] border border-[#1C3254] hover:border-[#2E5082]'
                      }`}
                    >
                      Feed {idx + 1}
                      {s.quality ? ` · ${s.quality}` : ''}
                    </button>
                  ))}
                </>
              )}
            </div>

            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={onToggleAutoPip}
                className="text-[#8AA5C8] hover:text-white transition-colors whitespace-nowrap"
                title="Automatically float player in Picture-in-Picture when scrolling the directory"
              >
                Auto-PiP on scroll:{' '}
                <span className={autoPip ? 'text-[#38BDF8] font-medium' : 'text-[#6682A8]'}>
                  {autoPip ? 'On' : 'Off'}
                </span>
              </button>

              {activeStream?.streamType === 'hls' && (
                <button
                  type="button"
                  onClick={() => setUseRelay((r) => !r)}
                  className="text-[#8AA5C8] hover:text-white transition-colors whitespace-nowrap"
                >
                  Connection: <span className="text-[#38BDF8] font-medium">{useRelay ? 'm2a Relay' : 'Direct'}</span>
                </button>
              )}

              {recordingStatus === 'saved' && onOpenOffline && (
                <button
                  type="button"
                  onClick={onOpenOffline}
                  className="text-emerald-400 hover:underline font-medium whitespace-nowrap"
                >
                  Open Watch Offline →
                </button>
              )}
              {recError && <span className="text-amber-400">{recError}</span>}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
