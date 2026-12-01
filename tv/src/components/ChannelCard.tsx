import Hls from 'hls.js';
import { LayoutGrid, Play, Star, VolumeX } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChannelDetail, ChannelSummary, OnNowEntry } from '../types';
import { ChannelGlyph, formatGlyphLabel } from './ChannelGlyph';

interface ChannelCardProps {
  channel: ChannelSummary;
  channelNumber: number;
  isActive: boolean;
  isFavorite: boolean;
  onNow?: OnNowEntry;
  subtitle?: string;
  nowMs?: number;
  onSelect: (channel: ChannelSummary) => void;
  onToggleFavorite: (channel: ChannelSummary) => void;
  onAddToWall?: (channel: ChannelSummary) => void;
}

const previewDetailCache = new Map<string, ChannelDetail>();

const GENRE_BACKDROPS: Record<string, { bg: string; glow: string; accent: string }> = {
  news: {
    bg: 'from-[#0C1D3A] via-[#081226] to-[#050B16]',
    glow: 'radial-gradient(circle at 75% 25%, rgba(0, 153, 255, 0.28), transparent 60%)',
    accent: '#38BDF8',
  },
  sports: {
    bg: 'from-[#0A2524] via-[#071722] to-[#050B16]',
    glow: 'radial-gradient(circle at 75% 25%, rgba(16, 185, 129, 0.25), transparent 60%)',
    accent: '#34D399',
  },
  movies: {
    bg: 'from-[#261428] via-[#111329] to-[#050B16]',
    glow: 'radial-gradient(circle at 75% 25%, rgba(244, 63, 94, 0.24), transparent 60%)',
    accent: '#FB7185',
  },
  film: {
    bg: 'from-[#261428] via-[#111329] to-[#050B16]',
    glow: 'radial-gradient(circle at 75% 25%, rgba(244, 63, 94, 0.24), transparent 60%)',
    accent: '#FB7185',
  },
  series: {
    bg: 'from-[#1C1736] via-[#0B142B] to-[#050B16]',
    glow: 'radial-gradient(circle at 75% 25%, rgba(129, 140, 248, 0.26), transparent 60%)',
    accent: '#818CF8',
  },
  music: {
    bg: 'from-[#221436] via-[#0D132B] to-[#050B16]',
    glow: 'radial-gradient(circle at 75% 25%, rgba(192, 132, 252, 0.25), transparent 60%)',
    accent: '#C084FC',
  },
  kids: {
    bg: 'from-[#0E2444] via-[#0A1730] to-[#050B16]',
    glow: 'radial-gradient(circle at 75% 25%, rgba(56, 189, 248, 0.30), transparent 60%)',
    accent: '#38BDF8',
  },
  documentary: {
    bg: 'from-[#0E222E] via-[#081524] to-[#050B16]',
    glow: 'radial-gradient(circle at 75% 25%, rgba(20, 184, 166, 0.25), transparent 60%)',
    accent: '#2DD4BF',
  },
  faith: {
    bg: 'from-[#23192D] via-[#0D1428] to-[#050B16]',
    glow: 'radial-gradient(circle at 75% 25%, rgba(245, 158, 11, 0.22), transparent 60%)',
    accent: '#FBBF24',
  },
  entertainment: {
    bg: 'from-[#141E3E] via-[#0A1328] to-[#050B16]',
    glow: 'radial-gradient(circle at 75% 25%, rgba(0, 153, 255, 0.26), transparent 60%)',
    accent: '#38BDF8',
  },
};

function calcShowProgress(endsAt: string, startsAt?: string, nowMs = Date.now()): number {
  const endMs = new Date(endsAt).getTime();
  if (!Number.isFinite(endMs)) return 48;
  const startMs = startsAt ? new Date(startsAt).getTime() : endMs - 90 * 60000;
  if (!Number.isFinite(startMs) || endMs <= startMs) return 85;
  const pct = ((nowMs - startMs) / (endMs - startMs)) * 100;
  return Math.max(4, Math.min(100, Math.round(pct)));
}

function formatTimeLeft(endsAt: string, nowMs = Date.now()): string {
  const diffMs = new Date(endsAt).getTime() - nowMs;
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 'Ending soon';
  const mins = Math.round(diffMs / 60000);
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${m}m left`;
  }
  return `${mins}m left`;
}

export function ChannelCard({
  channel,
  channelNumber,
  isActive,
  isFavorite,
  onNow,
  subtitle,
  nowMs = Date.now(),
  onSelect,
  onToggleFavorite,
  onAddToWall,
}: ChannelCardProps) {
  const categoryLabel = formatGlyphLabel(channel.glyph);
  const backdrop = GENRE_BACKDROPS[channel.glyph] ?? GENRE_BACKDROPS.entertainment;

  const [isHovered, setIsHovered] = useState(false);
  const [previewReady, setPreviewReady] = useState(false);
  const [previewActive, setPreviewActive] = useState(false);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  const progress = useMemo(() => {
    if (!onNow) return null;
    return calcShowProgress(onNow.endsAt, onNow.startsAt, nowMs);
  }, [onNow, nowMs]);

  const timeLeft = useMemo(() => {
    if (!onNow) return null;
    return formatTimeLeft(onNow.endsAt, nowMs);
  }, [onNow, nowMs]);

  const handleMouseEnter = () => {
    setIsHovered(true);
    if (isActive) return;
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = setTimeout(() => {
      setPreviewActive(true);
    }, 380);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    setPreviewActive(false);
    setPreviewReady(false);
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!previewActive || isActive || !video) {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      if (video) {
        video.removeAttribute('src');
        video.load();
      }
      setPreviewReady(false);
      return;
    }

    let cancelled = false;

    const startPreview = async () => {
      try {
        let detail = previewDetailCache.get(channel.slug);
        if (!detail) {
          const res = await fetch(`/api/m2a/channels/${encodeURIComponent(channel.slug)}`);
          if (!res.ok) return;
          detail = (await res.json()) as ChannelDetail;
          previewDetailCache.set(channel.slug, detail);
        }
        if (cancelled) return;

        const hlsStream = detail.streams.find((s) => s.streamType === 'hls') ?? detail.streams[0];
        if (!hlsStream || hlsStream.streamType !== 'hls') return;

        const attachUrl = (streamUrl: string, allowRelayFallback: boolean) => {
          if (cancelled || !videoRef.current) return;
          const v = videoRef.current;

          if (hlsRef.current) {
            hlsRef.current.destroy();
            hlsRef.current = null;
          }

          if (Hls.isSupported()) {
            const hls = new Hls({
              enableWorker: true,
              lowLatencyMode: true,
              maxBufferLength: 6,
              manifestLoadingTimeOut: 7000,
              levelLoadingTimeOut: 7000,
            });
            hlsRef.current = hls;
            hls.loadSource(streamUrl);
            hls.attachMedia(v);
            hls.on(Hls.Events.MANIFEST_PARSED, () => {
              if (cancelled) return;
              v.muted = true;
              v.play()
                .then(() => {
                  if (!cancelled) setPreviewReady(true);
                })
                .catch(() => {});
            });
            hls.on(Hls.Events.ERROR, (_e, data) => {
              if (!data.fatal) return;
              hls.destroy();
              hlsRef.current = null;
              if (allowRelayFallback && !cancelled) {
                attachUrl(`/api/m2a/stream?url=${encodeURIComponent(hlsStream.url)}`, false);
              }
            });
          } else if (v.canPlayType('application/vnd.apple.mpegurl')) {
            v.src = streamUrl;
            v.muted = true;
            v.play()
              .then(() => {
                if (!cancelled) setPreviewReady(true);
              })
              .catch(() => {});
          }
        };

        const needsRelay =
          typeof window !== 'undefined' &&
          window.location.protocol === 'https:' &&
          hlsStream.url.startsWith('http://');

        attachUrl(
          needsRelay ? `/api/m2a/stream?url=${encodeURIComponent(hlsStream.url)}` : hlsStream.url,
          !needsRelay
        );
      } catch {
        // Silent fallback to static broadcast preview frame
      }
    };

    void startPreview();

    return () => {
      cancelled = true;
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      setPreviewReady(false);
    };
  }, [previewActive, isActive, channel.slug]);

  return (
    <article
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className="group flex flex-col"
    >
      {/* YouTube-style 16:9 Widescreen Video Preview Thumbnail */}
      <button
        type="button"
        onClick={() => onSelect(channel)}
        aria-label={`Watch ${channel.name}`}
        className={`relative aspect-video w-full overflow-hidden rounded-xl border bg-gradient-to-br ${backdrop.bg} text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0099FF] ${
          isActive
            ? 'border-[#0099FF]'
            : 'border-[#182B49] group-hover:border-[#2C4D7F]'
        }`}
      >
        {/* Atmospheric Broadcast Studio Backdrop */}
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{ backgroundImage: backdrop.glow }}
        />

        {/* Subtle Studio Grid Texture */}
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.05) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        />

        {/* Centered Broadcast Preview Frame Artwork */}
        <div className="relative z-10 flex h-full w-full flex-col items-center justify-center px-5 pb-3 text-center">
          <div
            className={`mb-2.5 flex h-12 w-12 items-center justify-center rounded-xl border transition-transform duration-200 group-hover:scale-105 ${
              isActive
                ? 'border-[#0099FF]/60 bg-[#0099FF]/20 text-[#38BDF8]'
                : 'border-white/10 bg-black/35 text-white/90'
            }`}
          >
            <ChannelGlyph glyph={channel.glyph} className="w-6 h-6" />
          </div>
          <p className="font-display text-sm font-semibold text-white/95 line-clamp-1 max-w-[85%]">
            {channel.name}
          </p>
          <p className="mt-0.5 text-[11px] text-white/60 line-clamp-1 max-w-[85%]">
            {onNow ? onNow.title : subtitle || `${categoryLabel} Broadcast`}
          </p>
        </div>

        {/* Live Hover HLS Video Preview Layer */}
        <video
          ref={videoRef}
          muted
          playsInline
          autoPlay
          aria-hidden="true"
          className={`absolute inset-0 z-20 h-full w-full object-cover transition-opacity duration-200 ${
            previewReady ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        />

        {/* Measured Contrast Scrim */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 z-20 h-16 bg-gradient-to-t from-black/85 via-black/35 to-transparent"
        />

        {/* Hover Play Prompt (shown when hovering before live preview stream renders) */}
        {isHovered && !previewReady && (
          <div
            aria-hidden="true"
            className="absolute inset-0 z-20 flex items-center justify-center bg-black/25 transition-opacity"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/75 border border-white/15 text-white">
              <Play className="w-4 h-4 fill-white ml-0.5" />
            </span>
          </div>
        )}

        {/* Top-Left Live Preview Muted Indicator (YouTube style when hover preview is playing) */}
        {previewReady && (
          <div className="absolute top-2.5 right-2.5 z-30 flex items-center gap-1 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-medium text-white">
            <VolumeX className="w-3 h-3 text-[#38BDF8]" />
            <span>Preview</span>
          </div>
        )}

        {/* Bottom-Left Channel Number Stamp */}
        <div className="absolute bottom-2.5 left-2.5 z-30 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-white/90">
          CH {channelNumber}
        </div>

        {/* Bottom-Right YouTube-Style LIVE / ON AIR Stamp */}
        <div
          className={`absolute bottom-2.5 right-2.5 z-30 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wide text-white ${
            isActive ? 'bg-[#0099FF]' : 'bg-[#DC2626]'
          }`}
        >
          {isActive ? 'WATCHING' : 'LIVE'}
        </div>

        {/* Bottom-Edge EPG Progress Bar (just like YouTube thumbnail progress bar) */}
        {progress !== null && (
          <div
            aria-label={`${progress}% elapsed`}
            className="absolute inset-x-0 bottom-0 z-30 h-1 bg-white/20"
          >
            <div
              className="h-full bg-[#0099FF]"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
      </button>

      {/* YouTube-Style Metadata Row Beneath Thumbnail */}
      <div className="mt-2.5 flex items-start gap-2.5">
        <button
          type="button"
          onClick={() => onSelect(channel)}
          aria-label={`Tune ${channel.name}`}
          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-colors ${
            isActive
              ? 'border-[#0099FF] bg-[#0099FF]/20 text-[#38BDF8]'
              : 'border-[#1C3357] bg-[#0B172C] text-[#9BB2D1] group-hover:border-[#2C4D7F] group-hover:text-white'
          }`}
        >
          <ChannelGlyph glyph={channel.glyph} className="w-4 h-4" />
        </button>

        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => onSelect(channel)}
            className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0099FF] rounded"
          >
            <h3 className="text-[14px] font-semibold leading-snug text-white line-clamp-1 group-hover:text-[#38BDF8] transition-colors">
              {channel.name}
            </h3>
            {(onNow || subtitle) && (
              <p className="mt-0.5 text-xs text-[#B7CAE4] line-clamp-1">
                {onNow ? onNow.title : subtitle}
              </p>
            )}
            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#7C98BD]">
              <span>{categoryLabel}</span>
              {channel.countryCode && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{channel.countryCode}</span>
                </>
              )}
              {timeLeft && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{timeLeft}</span>
                </>
              )}
            </div>
          </button>
        </div>

        {/* Compact Action Affordances */}
        <div className="flex items-center gap-0.5 shrink-0 -mr-1">
          <button
            type="button"
            onClick={() => onToggleFavorite(channel)}
            aria-label={
              isFavorite
                ? `Remove ${channel.name} from My List`
                : `Add ${channel.name} to My List`
            }
            title={isFavorite ? 'In My List' : 'Save to My List'}
            className={`p-1.5 rounded-lg transition-colors hover:bg-white/[0.06] ${
              isFavorite ? 'text-amber-400' : 'text-[#7C98BD] hover:text-white'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-amber-400' : ''}`} />
          </button>

          {onAddToWall && (
            <button
              type="button"
              onClick={() => onAddToWall(channel)}
              aria-label={`Add ${channel.name} to Multiview wall`}
              title="Add to Multiview wall"
              className="p-1.5 rounded-lg text-[#7C98BD] hover:text-[#38BDF8] hover:bg-white/[0.06] transition-colors"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
