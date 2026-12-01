import Hls from 'hls.js';
import { Loader2, Volume2, VolumeX, X } from 'lucide-react';
import { useEffect, useState, useRef } from 'react';
import type { ChannelDetail, ChannelSummary } from '../types';

interface MultiviewCellProps {
  channel: ChannelSummary;
  isUnmuted: boolean;
  onSolo: () => void;
  onRemove: () => void;
  onFocusMain: (channel: ChannelSummary) => void;
}

function MultiviewCell({ channel, isUnmuted, onSolo, onRemove, onFocusMain }: MultiviewCellProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [useRelay, setUseRelay] = useState(false);
  const [status, setStatus] = useState<'loading' | 'playing' | 'error'>('loading');

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    fetch(`/api/m2a/channels/${encodeURIComponent(channel.slug)}`)
      .then((r) => r.json())
      .then((data: ChannelDetail) => {
        if (cancelled) return;
        const firstHls = data.streams?.find((s) => s.streamType === 'hls');
        if (!firstHls) {
          setStatus('error');
          return;
        }
        const needsRelay =
          typeof window !== 'undefined' &&
          window.location.protocol === 'https:' &&
          firstHls.url.startsWith('http://');
        setUseRelay(needsRelay);
        setStreamUrl(firstHls.url);
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [channel.slug]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !streamUrl) return;
    const src = useRelay ? `/api/m2a/stream?url=${encodeURIComponent(streamUrl)}` : streamUrl;

    if (Hls.isSupported()) {
      const hls = new Hls({ enableWorker: true, lowLatencyMode: true });
      hls.loadSource(src);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        video.muted = !isUnmuted;
        video.play().then(() => setStatus('playing')).catch(() => {});
      });
      hls.on(Hls.Events.ERROR, (_e, data) => {
        if (data.fatal) {
          hls.destroy();
          if (!useRelay) {
            setUseRelay(true);
          } else {
            setStatus('error');
          }
        }
      });
      return () => hls.destroy();
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = src;
      video.muted = !isUnmuted;
      video.play().then(() => setStatus('playing')).catch(() => {});
    }
  }, [streamUrl, useRelay]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = !isUnmuted;
    }
  }, [isUnmuted]);

  return (
    <div
      className={`relative aspect-video rounded-xl overflow-hidden border bg-[#030711] ${
        isUnmuted ? 'border-[#0099FF]' : 'border-[#1C3254]'
      }`}
    >
      <video
        ref={videoRef}
        playsInline
        muted={!isUnmuted}
        onClick={onSolo}
        className="h-full w-full object-contain cursor-pointer"
      />

      {status === 'loading' && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#040914]/85">
          <Loader2 className="w-6 h-6 text-[#0099FF] animate-spin" />
        </div>
      )}

      {status === 'error' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#040914]/90 p-4 text-center">
          <p className="text-xs font-medium text-[#9BB2D1]">Feed unavailable</p>
        </div>
      )}

      <div className="absolute top-0 inset-x-0 flex items-center justify-between gap-2 bg-gradient-to-b from-[#040914]/90 via-[#040914]/50 to-transparent px-3 py-2.5">
        <button
          type="button"
          onClick={() => onFocusMain(channel)}
          className="truncate text-xs font-semibold text-white hover:text-[#38BDF8] transition-colors text-left"
          title="Open in primary stage"
        >
          {channel.name}
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onSolo}
            className={`p-1.5 rounded-md transition-colors ${
              isUnmuted ? 'bg-[#0099FF] text-white' : 'bg-[#091529]/80 text-[#9BB2D1] hover:text-white'
            }`}
            title={isUnmuted ? 'Audio active' : 'Solo audio'}
          >
            {isUnmuted ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="p-1.5 rounded-md bg-[#091529]/80 text-[#9BB2D1] hover:text-white transition-colors"
            title="Remove from wall"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

interface MultiviewWallProps {
  channels: ChannelSummary[];
  onRemove: (slug: string) => void;
  onFocusMain: (channel: ChannelSummary) => void;
  onCloseWall: () => void;
}

export function MultiviewWall({ channels, onRemove, onFocusMain, onCloseWall }: MultiviewWallProps) {
  const [unmutedSlug, setUnmutedSlug] = useState<string | null>(channels[0]?.slug ?? null);

  return (
    <section
      aria-label="Multiview broadcast wall"
      className="rounded-xl border border-[#1A2F50] bg-[#0A1426] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">Multiview Wall</h2>
          <p className="text-xs text-[#8AA5C8]">
            Watch up to 4 live feeds simultaneously. Click any screen to solo its audio.
          </p>
        </div>
        <button
          type="button"
          onClick={onCloseWall}
          className="rounded-lg border border-[#233D66] bg-[#0E1B33] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#142544] transition-colors whitespace-nowrap shrink-0"
        >
          Back to Live Stage
        </button>
      </div>

      {channels.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#1E355B] py-12 text-center">
          <p className="text-sm text-white font-medium">Your Multiview wall is empty</p>
          <p className="text-xs text-[#8AA5C8] mt-1">
            Click &ldquo;Wall&rdquo; on any channel below to add up to 4 live streams.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {channels.map((ch) => (
            <MultiviewCell
              key={ch.slug}
              channel={ch}
              isUnmuted={unmutedSlug === ch.slug}
              onSolo={() => setUnmutedSlug((prev) => (prev === ch.slug ? null : ch.slug))}
              onRemove={() => onRemove(ch.slug)}
              onFocusMain={onFocusMain}
            />
          ))}
        </div>
      )}
    </section>
  );
}
