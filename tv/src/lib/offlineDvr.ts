export interface OfflineSegment {
  duration: number;
  blob: Blob;
  discontinuity?: boolean;
}

export interface OfflineRecordingMeta {
  id: string;
  slug: string;
  channelName: string;
  glyph: string;
  countryCode: string;
  programTitle: string;
  recordedAt: string;
  durationSec: number;
  sizeBytes: number;
  segmentCount: number;
}

export interface OfflineRecording extends OfflineRecordingMeta {
  targetDuration: number;
  mediaSequence: number;
  initSegmentBlob?: Blob;
  keyMethod?: string;
  keyBlob?: Blob;
  keyIv?: string;
  segments: OfflineSegment[];
}

export interface RecordingProgress {
  durationSec: number;
  sizeBytes: number;
  segmentCount: number;
}

const DB_NAME = 'm2a_offline_dvr_v1';
const DB_VERSION = 1;
const STORE_NAME = 'recordings';

function openDvrDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('recordedAt', 'recordedAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open offline storage.'));
  });
}

function toMeta(rec: OfflineRecording): OfflineRecordingMeta {
  return {
    id: rec.id,
    slug: rec.slug,
    channelName: rec.channelName,
    glyph: rec.glyph,
    countryCode: rec.countryCode,
    programTitle: rec.programTitle,
    recordedAt: rec.recordedAt,
    durationSec: rec.durationSec,
    sizeBytes: rec.sizeBytes,
    segmentCount: rec.segmentCount,
  };
}

export async function listOfflineRecordings(): Promise<OfflineRecordingMeta[]> {
  try {
    const db = await openDvrDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const items = ((req.result || []) as OfflineRecording[])
          .map(toMeta)
          .sort((a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime());
        resolve(items);
      };
      req.onerror = () => reject(req.error || new Error('Could not read offline recordings.'));
    });
  } catch {
    return [];
  }
}

export async function getOfflineRecording(id: string): Promise<OfflineRecording | null> {
  const db = await openDvrDb();
  return await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => resolve((req.result as OfflineRecording) ?? null);
    req.onerror = () => reject(req.error || new Error('Could not load recording.'));
  });
}

export async function saveOfflineRecording(rec: OfflineRecording): Promise<void> {
  const db = await openDvrDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(rec);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save offline recording.'));
  });
}

export async function deleteOfflineRecording(id: string): Promise<void> {
  const db = await openDvrDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to delete offline recording.'));
  });
}

function proxifyIfExternal(rawUrl: string): string {
  if (rawUrl.startsWith('/api/m2a/stream')) return rawUrl;
  return `/api/m2a/stream?url=${encodeURIComponent(rawUrl)}`;
}

function resolvePlaylistLineUrl(line: string, baseManifestUrl: string): string {
  const trimmed = line.trim();
  if (trimmed.startsWith('/api/m2a/stream')) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return proxifyIfExternal(trimmed);
  try {
    return new URL(trimmed, window.location.origin + baseManifestUrl).toString();
  } catch {
    return trimmed;
  }
}

function pickVariantPlaylistUrl(masterText: string, masterUrl: string): string | null {
  const lines = masterText.split(/\r?\n/);
  const variants: Array<{ bandwidth: number; url: string }> = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line.startsWith('#EXT-X-STREAM-INF')) continue;
    const bwMatch = line.match(/BANDWIDTH=(\d+)/);
    const bandwidth = bwMatch ? Number.parseInt(bwMatch[1], 10) : 1_200_000;
    for (let j = i + 1; j < lines.length; j++) {
      const next = lines[j].trim();
      if (!next || next.startsWith('#')) continue;
      variants.push({ bandwidth, url: resolvePlaylistLineUrl(next, masterUrl) });
      break;
    }
  }
  if (variants.length === 0) return null;
  // Prefer a crisp 720p-class stream (~1.2–2.8 Mbps) for fast offline caching and compact storage
  const sorted = [...variants].sort((a, b) => a.bandwidth - b.bandwidth);
  const sweetSpot = sorted.find((v) => v.bandwidth >= 900_000 && v.bandwidth <= 2_800_000);
  if (sweetSpot) return sweetSpot.url;
  return sorted[Math.min(1, sorted.length - 1)].url;
}

interface ParsedMediaPlaylist {
  targetDuration: number;
  mediaSequence: number;
  initUrl: string | null;
  keyMethod: string | null;
  keyUrl: string | null;
  keyIv: string | null;
  segments: Array<{ url: string; duration: number; discontinuity: boolean }>;
}

function parseMediaPlaylist(text: string, playlistUrl: string): ParsedMediaPlaylist {
  const lines = text.split(/\r?\n/);
  let targetDuration = 6;
  let mediaSequence = 0;
  let initUrl: string | null = null;
  let keyMethod: string | null = null;
  let keyUrl: string | null = null;
  let keyIv: string | null = null;
  let pendingDuration = 6;
  let pendingDiscontinuity = false;

  const segments: Array<{ url: string; duration: number; discontinuity: boolean }> = [];

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    if (line.startsWith('#EXT-X-TARGETDURATION:')) {
      const n = Number.parseInt(line.split(':')[1], 10);
      if (Number.isFinite(n) && n > 0) targetDuration = n;
    } else if (line.startsWith('#EXT-X-MEDIA-SEQUENCE:')) {
      const n = Number.parseInt(line.split(':')[1], 10);
      if (Number.isFinite(n) && n >= 0) mediaSequence = n;
    } else if (line.startsWith('#EXT-X-MAP:')) {
      const m = line.match(/URI="([^"]+)"/);
      if (m) initUrl = resolvePlaylistLineUrl(m[1], playlistUrl);
    } else if (line.startsWith('#EXT-X-KEY:')) {
      const methodM = line.match(/METHOD=([^,\s]+)/);
      const uriM = line.match(/URI="([^"]+)"/);
      const ivM = line.match(/IV=([^,\s]+)/);
      if (methodM && methodM[1] !== 'NONE' && uriM) {
        keyMethod = methodM[1];
        keyUrl = resolvePlaylistLineUrl(uriM[1], playlistUrl);
        keyIv = ivM ? ivM[1] : null;
      }
    } else if (line === '#EXT-X-DISCONTINUITY') {
      pendingDiscontinuity = true;
    } else if (line.startsWith('#EXTINF:')) {
      const durStr = line.slice('#EXTINF:'.length).split(',')[0];
      const dur = Number.parseFloat(durStr);
      pendingDuration = Number.isFinite(dur) && dur > 0 ? dur : targetDuration;
    } else if (!line.startsWith('#')) {
      segments.push({
        url: resolvePlaylistLineUrl(line, playlistUrl),
        duration: pendingDuration,
        discontinuity: pendingDiscontinuity,
      });
      pendingDiscontinuity = false;
    }
  }

  return { targetDuration, mediaSequence, initUrl, keyMethod, keyUrl, keyIv, segments };
}

export interface LiveRecorderHandle {
  stopAndSave: () => Promise<OfflineRecordingMeta>;
  cancel: () => void;
}

export function startLiveBroadcastRecording(params: {
  slug: string;
  channelName: string;
  glyph: string;
  countryCode: string;
  programTitle: string;
  streamUrl: string;
  onProgress: (progress: RecordingProgress) => void;
  onAutoSaved?: (meta: OfflineRecordingMeta) => void;
  onError?: (message: string) => void;
}): LiveRecorderHandle {
  let stopped = false;
  let cancelled = false;
  const controller = new AbortController();

  const recordedSegments: OfflineSegment[] = [];
  const seenSegmentUrls = new Set<string>();
  let totalDurationSec = 0;
  let totalBytes = 0;
  let targetDuration = 6;
  let initSegmentBlob: Blob | undefined;
  let keyMethod: string | undefined;
  let keyBlob: Blob | undefined;
  let keyIv: string | undefined;
  let mediaPlaylistUrl = proxifyIfExternal(params.streamUrl);

  const MAX_DURATION_SEC = 180;
  const MAX_BYTES = 75 * 1024 * 1024;

  const finalize = async (): Promise<OfflineRecordingMeta> => {
    if (recordedSegments.length === 0) {
      throw new Error('No video segments were captured from this feed yet.');
    }
    const rec: OfflineRecording = {
      id: `${params.slug}-${Date.now()}`,
      slug: params.slug,
      channelName: params.channelName,
      glyph: params.glyph,
      countryCode: params.countryCode,
      programTitle: params.programTitle,
      recordedAt: new Date().toISOString(),
      durationSec: Math.round(totalDurationSec),
      sizeBytes: totalBytes,
      segmentCount: recordedSegments.length,
      targetDuration,
      mediaSequence: 0,
      initSegmentBlob,
      keyMethod,
      keyBlob,
      keyIv,
      segments: recordedSegments,
    };
    await saveOfflineRecording(rec);
    return toMeta(rec);
  };

  const loopPromise = (async () => {
    try {
      // Resolve master -> variant playlist if needed
      const initialRes = await fetch(mediaPlaylistUrl, { signal: controller.signal });
      if (!initialRes.ok) throw new Error(`Stream unavailable (${initialRes.status})`);
      const initialText = await initialRes.text();
      if (!initialText.includes('#EXTM3U')) {
        throw new Error('This stream format cannot be recorded offline.');
      }
      if (initialText.includes('#EXT-X-STREAM-INF')) {
        const variant = pickVariantPlaylistUrl(initialText, mediaPlaylistUrl);
        if (!variant) throw new Error('No playable quality variant found.');
        mediaPlaylistUrl = variant;
      }

      while (!stopped && !cancelled) {
        const res = await fetch(mediaPlaylistUrl, { signal: controller.signal });
        if (!res.ok) throw new Error(`Playlist error (${res.status})`);
        const text = await res.text();
        const parsed = parseMediaPlaylist(text, mediaPlaylistUrl);
        targetDuration = parsed.targetDuration;

        if (parsed.initUrl && !initSegmentBlob) {
          const initRes = await fetch(parsed.initUrl, { signal: controller.signal });
          if (initRes.ok) {
            initSegmentBlob = await initRes.blob();
            totalBytes += initSegmentBlob.size;
          }
        }

        if (parsed.keyUrl && !keyBlob && parsed.keyMethod) {
          const keyRes = await fetch(parsed.keyUrl, { signal: controller.signal });
          if (keyRes.ok) {
            keyMethod = parsed.keyMethod;
            keyBlob = await keyRes.blob();
            keyIv = parsed.keyIv ?? undefined;
          }
        }

        // On first pass take the last 4 segments already buffered on CDN; afterwards take all new segments
        const candidates =
          seenSegmentUrls.size === 0 ? parsed.segments.slice(-4) : parsed.segments;

        for (const seg of candidates) {
          if (stopped || cancelled) break;
          if (seenSegmentUrls.has(seg.url)) continue;
          seenSegmentUrls.add(seg.url);

          const segRes = await fetch(seg.url, { signal: controller.signal });
          if (!segRes.ok) continue;
          const blob = await segRes.blob();
          if (blob.size === 0) continue;

          recordedSegments.push({
            duration: seg.duration,
            blob,
            discontinuity: seg.discontinuity,
          });
          totalDurationSec += seg.duration;
          totalBytes += blob.size;

          params.onProgress({
            durationSec: Math.round(totalDurationSec),
            sizeBytes: totalBytes,
            segmentCount: recordedSegments.length,
          });

          if (totalDurationSec >= MAX_DURATION_SEC || totalBytes >= MAX_BYTES) {
            stopped = true;
            const meta = await finalize();
            params.onAutoSaved?.(meta);
            return;
          }
        }

        if (stopped || cancelled) break;
        await new Promise((r) => setTimeout(r, Math.max(2200, (targetDuration * 1000) / 2)));
      }
    } catch (err) {
      if (cancelled || (err instanceof DOMException && err.name === 'AbortError')) return;
      params.onError?.(err instanceof Error ? err.message : 'Unable to capture offline broadcast.');
    }
  })();

  return {
    stopAndSave: async () => {
      stopped = true;
      controller.abort();
      await loopPromise.catch(() => {});
      return finalize();
    },
    cancel: () => {
      cancelled = true;
      controller.abort();
    },
  };
}

export function buildOfflinePlaybackManifest(recording: OfflineRecording): {
  manifestUrl: string;
  cleanup: () => void;
} {
  const objectUrls: string[] = [];
  const lines: string[] = [
    '#EXTM3U',
    '#EXT-X-VERSION:6',
    `#EXT-X-TARGETDURATION:${Math.max(1, Math.ceil(recording.targetDuration || 6))}`,
    '#EXT-X-MEDIA-SEQUENCE:0',
    '#EXT-X-PLAYLIST-TYPE:VOD',
  ];

  if (recording.initSegmentBlob) {
    const initUrl = URL.createObjectURL(recording.initSegmentBlob);
    objectUrls.push(initUrl);
    lines.push(`#EXT-X-MAP:URI="${initUrl}"`);
  }

  if (recording.keyBlob && recording.keyMethod) {
    const keyUrl = URL.createObjectURL(recording.keyBlob);
    objectUrls.push(keyUrl);
    lines.push(
      `#EXT-X-KEY:METHOD=${recording.keyMethod},URI="${keyUrl}"${
        recording.keyIv ? `,IV=${recording.keyIv}` : ''
      }`
    );
  }

  for (const seg of recording.segments) {
    if (seg.discontinuity) {
      lines.push('#EXT-X-DISCONTINUITY');
    }
    const segUrl = URL.createObjectURL(seg.blob);
    objectUrls.push(segUrl);
    lines.push(`#EXTINF:${seg.duration.toFixed(3)},`);
    lines.push(segUrl);
  }

  lines.push('#EXT-X-ENDLIST');

  const manifestBlob = new Blob([lines.join('\n')], {
    type: 'application/vnd.apple.mpegurl',
  });
  const manifestUrl = URL.createObjectURL(manifestBlob);
  objectUrls.push(manifestUrl);

  return {
    manifestUrl,
    cleanup: () => {
      for (const u of objectUrls) {
        URL.revokeObjectURL(u);
      }
    },
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
