import Hls from 'hls.js';
import { DownloadCloud, HardDrive, Play, Trash2, WifiOff, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  buildOfflinePlaybackManifest,
  deleteOfflineRecording,
  formatBytes,
  formatDuration,
  getOfflineRecording,
  type OfflineRecording,
  type OfflineRecordingMeta,
} from '../lib/offlineDvr';
import { ChannelGlyph } from './ChannelGlyph';

interface OfflineLibraryViewProps {
  recordings: OfflineRecordingMeta[];
  onRecordingsChanged: () => void;
  onClose: () => void;
}

export function OfflineLibraryView({
  recordings,
  onRecordingsChanged,
  onClose,
}: OfflineLibraryViewProps) {
  const isOnline = useOnlineStatus();
  const [activeRec, setActiveRec] = useState<OfflineRecording | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [playError, setPlayError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const totalBytes = recordings.reduce((sum, r) => sum + r.sizeBytes, 0);

  const handlePlayOffline = async (id: string) => {
    setLoadingId(id);
    setPlayError(null);
    try {
      const full = await getOfflineRecording(id);
      if (!full) {
        setPlayError('Recording could not be loaded from local storage.');
        return;
      }
      setActiveRec(full);
    } catch {
      setPlayError('Unable to read offline recording.');
    } finally {
      setLoadingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (activeRec?.id === id) {
      setActiveRec(null);
    }
    await deleteOfflineRecording(id);
    onRecordingsChanged();
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!activeRec || !video) return;

    const { manifestUrl, cleanup } = buildOfflinePlaybackManifest(activeRec);
    let hls: Hls | null = null;

    if (Hls.isSupported()) {
      hls = new Hls({ enableWorker: true });
      hls.loadSource(manifestUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        video.play().catch(() => {});
      });
      hls.on(Hls.Events.ERROR, (_e, data) => {
        if (data.fatal) {
          setPlayError('Unable to decode this offline recording in your browser.');
        }
      });
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = manifestUrl;
      video.play().catch(() => {});
    } else {
      setPlayError('Offline HLS playback is not supported in this browser.');
    }

    return () => {
      if (hls) hls.destroy();
      cleanup();
    };
  }, [activeRec]);

  return (
    <section
      aria-label="Watch Offline DVR Library"
      className="rounded-xl border border-[#1A2F50] bg-[#081222] overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#162844] bg-[#0A1629] px-4 py-3.5">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-lg font-semibold text-white">Watch Offline</h2>
            {!isOnline && (
              <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 font-mono text-[11px] font-medium text-amber-300">
                <WifiOff className="w-3 h-3" />
                Offline
              </span>
            )}
          </div>
          <p className="text-xs text-[#8AA5C8]">
            Saved live broadcasts stored locally on your device for zero-internet playback.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden sm:inline-flex items-center gap-1.5 font-mono text-xs tabular-nums text-[#8AA5C8]">
            <HardDrive className="w-3.5 h-3.5 text-[#38BDF8]" />
            {recordings.length} saved · {formatBytes(totalBytes)}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#233D66] bg-[#0E1B33] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#142544] transition-colors whitespace-nowrap shrink-0"
          >
            Back to Channels
          </button>
        </div>
      </div>

      {/* Offline Playback Viewport */}
      {activeRec && (
        <div className="border-b border-[#162844] bg-[#030711]">
          <div className="aspect-video w-full max-h-[480px] bg-black">
            <video
              ref={videoRef}
              controls
              playsInline
              className="h-full w-full object-contain"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0A1527] px-4 py-3 border-t border-[#162844]">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">
                {activeRec.programTitle || activeRec.channelName}
              </p>
              <p className="font-mono text-xs tabular-nums text-[#8AA5C8]">
                {activeRec.channelName} · Offline Playback · {formatDuration(activeRec.durationSec)} ·{' '}
                {formatBytes(activeRec.sizeBytes)}
              </p>
              {playError && <p className="mt-1 text-xs text-amber-400">{playError}</p>}
            </div>
            <button
              type="button"
              onClick={() => setActiveRec(null)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#233D66] bg-[#0E1B33] px-3 py-1.5 text-xs font-medium text-[#9BB2D1] hover:text-white transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              <span>Close Player</span>
            </button>
          </div>
        </div>
      )}

      {/* Saved Recordings List */}
      <div className="p-4 sm:p-5">
        {recordings.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#1E355B] bg-[#07101F] py-12 px-6 text-center">
            <DownloadCloud className="w-8 h-8 text-[#38BDF8] mx-auto mb-3" />
            <h3 className="font-display text-base font-semibold text-white">
              No saved offline broadcasts yet
            </h3>
            <p className="mt-1.5 text-xs text-[#8AA5C8] max-w-md mx-auto leading-relaxed">
              While watching any live channel, click <strong className="text-white">Save Offline</strong> on the player toolbar to record and store the broadcast on your device for offline viewing.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {recordings.map((rec) => {
              const isPlayingThis = activeRec?.id === rec.id;
              return (
                <div
                  key={rec.id}
                  className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                    isPlayingThis
                      ? 'border-[#0099FF] bg-[#0D1E38]'
                      : 'border-[#182B49] bg-[#0A1426] hover:border-[#2C4D7F]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#1E355C] bg-[#050C18] text-[#38BDF8]">
                      <ChannelGlyph glyph={rec.glyph} className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-white">
                        {rec.programTitle}
                      </p>
                      <p className="truncate text-xs text-[#8AA5C8]">
                        {rec.channelName}
                        {rec.countryCode ? ` · ${rec.countryCode}` : ''}
                      </p>
                      <p className="mt-1 font-mono text-[11px] tabular-nums text-[#7C98BD]">
                        {formatDuration(rec.durationSec)} · {formatBytes(rec.sizeBytes)} ·{' '}
                        {new Date(rec.recordedAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 pt-3 border-t border-[#152745]">
                    <button
                      type="button"
                      disabled={loadingId === rec.id}
                      onClick={() => void handlePlayOffline(rec.id)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0099FF] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0080D6] disabled:opacity-50 transition-colors"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{loadingId === rec.id ? 'Loading...' : 'Watch Offline'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(rec.id)}
                      aria-label={`Delete saved recording ${rec.programTitle}`}
                      title="Delete recording"
                      className="inline-flex items-center justify-center rounded-lg border border-[#233D66] bg-[#0B172C] p-2 text-[#8AA5C8] hover:border-rose-500/40 hover:text-rose-400 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
