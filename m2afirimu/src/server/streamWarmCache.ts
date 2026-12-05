import {
  NETO_APP_USER_AGENT,
  isAllowedVideoHost,
  isSupportedShowHost,
  resolveDirectVideoUrl,
} from '../shared/catalogCore.ts';

export const INITIAL_CHUNK_BYTES = 1024 * 1024; // 1 MiB for instant playback startup
export const READAHEAD_SEGMENT_BYTES = 4 * 1024 * 1024; // 4 MiB per read-ahead RAM segment
export const STREAM_CHUNK_BYTES = 16 * 1024 * 1024; // 16 MiB steady-state continuous chunk (minimizes range stops)

const REDIRECT_TTL_MS = 3 * 60 * 1000;
const SEGMENT_TTL_MS = 6 * 60 * 1000;
const MAX_REDIRECT_ENTRIES = 256;
const MAX_TOTAL_CACHE_BYTES = 48 * 1024 * 1024; // Strict 48 MiB global RAM budget
const MAX_READAHEAD_SEGMENTS = 3; // Preload 3 x 4 MiB = 12 MiB ahead of current playback byte

interface RedirectEntry {
  url: string;
  expiresAt: number;
}

export interface StreamMeta {
  totalSize: number | null;
  contentType: string;
  etag?: string;
  lastModified?: string;
  acceptRanges: string;
  expiresAt: number;
}

export interface CachedSegmentEntry {
  key: string;
  rawUrl: string;
  start: number;
  end: number; // inclusive
  buffer: Uint8Array;
  totalSize: number | null;
  contentType: string;
  etag?: string;
  lastModified?: string;
  acceptRanges: string;
  expiresAt: number;
}

const dropboxRedirectCache = new Map<string, RedirectEntry>();
const redirectInflight = new Map<string, Promise<string>>();
const streamMetaCache = new Map<string, StreamMeta>();
const segmentCache = new Map<string, CachedSegmentEntry>();
const segmentInflight = new Map<string, Promise<CachedSegmentEntry | null>>();
let totalCachedBytes = 0;

function segmentKey(rawUrl: string, start: number): string {
  return `${rawUrl}::${start}`;
}

function touchRedirect(key: string, entry: RedirectEntry) {
  if (dropboxRedirectCache.has(key)) {
    dropboxRedirectCache.delete(key);
  } else if (dropboxRedirectCache.size >= MAX_REDIRECT_ENTRIES) {
    const oldestKey = dropboxRedirectCache.keys().next().value;
    if (oldestKey) dropboxRedirectCache.delete(oldestKey);
  }
  dropboxRedirectCache.set(key, entry);
}

function deleteSegment(key: string) {
  const existing = segmentCache.get(key);
  if (!existing) return;
  totalCachedBytes = Math.max(0, totalCachedBytes - existing.buffer.byteLength);
  segmentCache.delete(key);
}

function touchSegment(entry: CachedSegmentEntry) {
  if (segmentCache.has(entry.key)) {
    deleteSegment(entry.key);
  }
  while (
    totalCachedBytes + entry.buffer.byteLength > MAX_TOTAL_CACHE_BYTES &&
    segmentCache.size > 0
  ) {
    const oldestKey = segmentCache.keys().next().value;
    if (!oldestKey) break;
    deleteSegment(oldestKey);
  }
  if (entry.buffer.byteLength <= MAX_TOTAL_CACHE_BYTES) {
    segmentCache.set(entry.key, entry);
    totalCachedBytes += entry.buffer.byteLength;
  }
}

export function invalidateVideoWarmCache(rawUrl: string): void {
  dropboxRedirectCache.delete(rawUrl);
  streamMetaCache.delete(rawUrl);
  for (const [key, seg] of segmentCache.entries()) {
    if (seg.rawUrl === rawUrl) {
      deleteSegment(key);
    }
  }
}

export async function resolveTargetVideoUrl(
  rawUrl: string,
  forceFresh = false
): Promise<{ targetUrl: string; usedCachedRedirect: boolean }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { targetUrl: rawUrl, usedCachedRedirect: false };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { targetUrl: rawUrl, usedCachedRedirect: false };
  }
  if (!isAllowedVideoHost(parsed.hostname)) {
    return { targetUrl: rawUrl, usedCachedRedirect: false };
  }

  const isLikelyHls = parsed.pathname.toLowerCase().endsWith('.m3u8');
  if (isLikelyHls || !parsed.hostname.toLowerCase().endsWith('dropbox.com')) {
    return { targetUrl: parsed.toString(), usedCachedRedirect: false };
  }

  if (forceFresh) {
    dropboxRedirectCache.delete(rawUrl);
  } else {
    const cached = dropboxRedirectCache.get(rawUrl);
    if (cached && cached.expiresAt > Date.now()) {
      touchRedirect(rawUrl, cached);
      return { targetUrl: cached.url, usedCachedRedirect: true };
    }
  }

  let inflight = redirectInflight.get(rawUrl);
  if (!inflight) {
    inflight = resolveDirectVideoUrl(parsed.toString())
      .then((direct) => {
        if (direct && direct !== parsed.toString()) {
          touchRedirect(rawUrl, {
            url: direct,
            expiresAt: Date.now() + REDIRECT_TTL_MS,
          });
        }
        return direct || parsed.toString();
      })
      .finally(() => {
        redirectInflight.delete(rawUrl);
      });
    redirectInflight.set(rawUrl, inflight);
  }

  const resolved = await inflight;
  return {
    targetUrl: resolved,
    usedCachedRedirect: resolved !== parsed.toString(),
  };
}

export function parseContentRangeTotal(headerValue: string | null): number | null {
  if (!headerValue) return null;
  const m = headerValue.trim().match(/^bytes\s+\d+-\d+\/(\d+)$/i);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function getStreamMeta(rawUrl: string): StreamMeta | null {
  const meta = streamMetaCache.get(rawUrl);
  if (!meta) return null;
  if (meta.expiresAt <= Date.now()) {
    streamMetaCache.delete(rawUrl);
    return null;
  }
  return meta;
}

export function setStreamSegment(
  rawUrl: string,
  start: number,
  data: {
    buffer: Uint8Array;
    totalSize: number | null;
    contentType: string;
    etag?: string;
    lastModified?: string;
    acceptRanges: string;
  }
): void {
  if (
    data.buffer.byteLength === 0 ||
    data.buffer.byteLength > READAHEAD_SEGMENT_BYTES + 1024
  ) {
    return;
  }
  const expiresAt = Date.now() + SEGMENT_TTL_MS;
  streamMetaCache.set(rawUrl, {
    totalSize: data.totalSize,
    contentType: data.contentType,
    etag: data.etag,
    lastModified: data.lastModified,
    acceptRanges: data.acceptRanges,
    expiresAt,
  });

  const entry: CachedSegmentEntry = {
    key: segmentKey(rawUrl, start),
    rawUrl,
    start,
    end: start + data.buffer.byteLength - 1,
    buffer: data.buffer,
    totalSize: data.totalSize,
    contentType: data.contentType,
    etag: data.etag,
    lastModified: data.lastModified,
    acceptRanges: data.acceptRanges,
    expiresAt,
  };
  touchSegment(entry);
}

/**
 * Finds contiguous cached bytes starting at `startByte` (can span multiple pre-fetched segments)
 * so the player receives multi-megabyte bursts instantaneously from RAM with zero upstream pause.
 */
export function collectCachedRange(
  rawUrl: string,
  rangeHeader: string | undefined | null,
  maxBytes = STREAM_CHUNK_BYTES
): {
  status: 200 | 206;
  buffer: Uint8Array;
  contentRange?: string;
  nextByte: number;
  meta: StreamMeta;
} | null {
  const now = Date.now();
  const activeSegs: CachedSegmentEntry[] = [];
  for (const [k, seg] of segmentCache.entries()) {
    if (seg.expiresAt <= now) {
      deleteSegment(k);
      continue;
    }
    if (seg.rawUrl === rawUrl) {
      activeSegs.push(seg);
    }
  }
  if (activeSegs.length === 0) return null;

  let reqStart = 0;
  let reqEndLimit = Infinity;
  let hadRange = false;

  if (rangeHeader) {
    const m = rangeHeader.trim().match(/^bytes=(\d+)-(\d*)$/i);
    if (!m) return null;
    hadRange = true;
    reqStart = Number(m[1]);
    if (!Number.isFinite(reqStart) || reqStart < 0) return null;
    if (m[2]) {
      reqEndLimit = Number(m[2]);
      if (!Number.isFinite(reqEndLimit) || reqEndLimit < reqStart) return null;
    }
  }

  activeSegs.sort((a, b) => a.start - b.start);

  const pieces: Uint8Array[] = [];
  let cursor = reqStart;
  let collected = 0;
  let latestMeta: StreamMeta | null = null;
  const maxTotal = Math.min(maxBytes, reqEndLimit - reqStart + 1);

  while (collected < maxTotal) {
    const seg = activeSegs.find((s) => cursor >= s.start && cursor <= s.end);
    if (!seg) break;

    touchSegment(seg);
    latestMeta = {
      totalSize: seg.totalSize,
      contentType: seg.contentType,
      etag: seg.etag,
      lastModified: seg.lastModified,
      acceptRanges: seg.acceptRanges,
      expiresAt: seg.expiresAt,
    };

    const offsetInSeg = cursor - seg.start;
    const availInSeg = seg.buffer.byteLength - offsetInSeg;
    const take = Math.min(availInSeg, maxTotal - collected);
    if (take <= 0) break;

    pieces.push(seg.buffer.subarray(offsetInSeg, offsetInSeg + take));
    cursor += take;
    collected += take;

    if (seg.totalSize !== null && cursor >= seg.totalSize) {
      break;
    }
  }

  if (pieces.length === 0 || !latestMeta || collected === 0) return null;

  // If browser requested an explicit small/bounded range that exceeds what's cached, let streaming fetch cover it cleanly
  if (hadRange && Number.isFinite(reqEndLimit) && reqStart + collected - 1 < reqEndLimit) {
    const total = latestMeta.totalSize;
    if (total === null || cursor < total) {
      return null;
    }
  }

  const out =
    pieces.length === 1
      ? pieces[0]
      : (() => {
          const merged = new Uint8Array(collected);
          let pos = 0;
          for (const p of pieces) {
            merged.set(p, pos);
            pos += p.byteLength;
          }
          return merged;
        })();

  if (!hadRange && latestMeta.totalSize !== null && latestMeta.totalSize === out.byteLength && reqStart === 0) {
    return {
      status: 200,
      buffer: out,
      nextByte: cursor,
      meta: latestMeta,
    };
  }

  const endByte = reqStart + out.byteLength - 1;
  const totalStr = latestMeta.totalSize !== null ? String(latestMeta.totalSize) : '*';
  return {
    status: 206,
    buffer: out,
    contentRange: `bytes ${reqStart}-${endByte}/${totalStr}`,
    nextByte: cursor,
    meta: latestMeta,
  };
}

function hasCachedByte(rawUrl: string, byteOffset: number): boolean {
  const now = Date.now();
  for (const seg of segmentCache.values()) {
    if (seg.rawUrl === rawUrl && seg.expiresAt > now) {
      if (byteOffset >= seg.start && byteOffset <= seg.end) return true;
    }
  }
  return false;
}

function buildUpstreamVideoHeaders(targetUrl: string, rangeHeader?: string): Record<string, string> {
  const parsed = new URL(targetUrl);
  const isShow = isSupportedShowHost(parsed.hostname);
  const h: Record<string, string> = {
    'User-Agent': isShow
      ? NETO_APP_USER_AGENT
      : 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  };
  if (isShow) h.Referer = `${parsed.origin}/`;
  if (rangeHeader) h.Range = rangeHeader;
  return h;
}

async function fetchAndCacheSegment(
  rawUrl: string,
  start: number,
  sizeBytes: number
): Promise<CachedSegmentEntry | null> {
  if (hasCachedByte(rawUrl, start)) {
    return segmentCache.get(segmentKey(rawUrl, start)) || null;
  }

  const key = segmentKey(rawUrl, start);
  const pending = segmentInflight.get(key);
  if (pending) return pending;

  const task = (async (): Promise<CachedSegmentEntry | null> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const { targetUrl } = await resolveTargetVideoUrl(rawUrl);
      const end = start + sizeBytes - 1;
      const upstream = await fetch(targetUrl, {
        method: 'GET',
        signal: controller.signal,
        headers: buildUpstreamVideoHeaders(targetUrl, `bytes=${start}-${end}`),
      });

      if (!upstream.ok && upstream.status !== 206) {
        await upstream.body?.cancel().catch(() => undefined);
        return null;
      }

      const contentType = (upstream.headers.get('content-type') || 'video/mp4').toLowerCase();
      if (contentType.includes('mpegurl') || contentType.includes('text/html')) {
        await upstream.body?.cancel().catch(() => undefined);
        return null;
      }

      const arr = new Uint8Array(await upstream.arrayBuffer());
      if (arr.byteLength === 0 || arr.byteLength > READAHEAD_SEGMENT_BYTES + 1024) {
        return null;
      }

      const totalSize =
        parseContentRangeTotal(upstream.headers.get('content-range')) ??
        (upstream.status === 200 && start === 0 ? arr.byteLength : null);

      setStreamSegment(rawUrl, start, {
        buffer: arr,
        totalSize,
        contentType,
        etag: upstream.headers.get('etag') || undefined,
        lastModified: upstream.headers.get('last-modified') || undefined,
        acceptRanges: upstream.headers.get('accept-ranges') || 'bytes',
      });

      return segmentCache.get(key) || null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      segmentInflight.delete(key);
    }
  })();

  segmentInflight.set(key, task);
  return task;
}

/**
 * Rolling background read-ahead: stays up to 12 MiB (3 x 4 MiB) ahead of current playback byte
 * so subsequent browser Range requests return instantaneously from RAM with zero stalls.
 */
export function scheduleReadAhead(
  rawUrl: string,
  fromByte: number,
  knownTotalSize?: number | null,
  segmentCount = MAX_READAHEAD_SEGMENTS
): void {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return;
  if (!isAllowedVideoHost(parsed.hostname)) return;
  if (parsed.pathname.toLowerCase().endsWith('.m3u8')) return;

  const total = knownTotalSize ?? getStreamMeta(rawUrl)?.totalSize ?? null;
  if (total !== null && fromByte >= total) return;

  (async () => {
    let cursor = fromByte;
    for (let i = 0; i < segmentCount; i++) {
      const activeTotal = total ?? getStreamMeta(rawUrl)?.totalSize ?? null;
      if (activeTotal !== null && cursor >= activeTotal) break;

      if (!hasCachedByte(rawUrl, cursor)) {
        const seg = await fetchAndCacheSegment(rawUrl, cursor, READAHEAD_SEGMENT_BYTES);
        if (!seg) break;
        cursor = seg.end + 1;
      } else {
        // Advance past already-cached segment cleanly
        const hit = collectCachedRange(rawUrl, `bytes=${cursor}-`, READAHEAD_SEGMENT_BYTES * 2);
        if (!hit) break;
        cursor = hit.nextByte;
      }
    }
  })().catch(() => undefined);
}

/**
 * Background pre-warmer: resolves CDN redirect, buffers opening 1 MiB for instant frame 0,
 * and kicks off rolling read-ahead for smooth uninterrupted playback.
 */
export function prewarmVideoStream(rawUrl: string): void {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return;
  if (!isAllowedVideoHost(parsed.hostname)) return;
  if (parsed.pathname.toLowerCase().endsWith('.m3u8')) return;

  if (hasCachedByte(rawUrl, 0)) {
    scheduleReadAhead(rawUrl, INITIAL_CHUNK_BYTES, undefined, 2);
    return;
  }

  fetchAndCacheSegment(rawUrl, 0, INITIAL_CHUNK_BYTES)
    .then((seg) => {
      if (seg) {
        scheduleReadAhead(rawUrl, seg.end + 1, seg.totalSize, 2);
      }
    })
    .catch(() => undefined);
}

/**
 * Explicit movie preload: ensures opening + upcoming segments (up to ~17 MiB) are ready in RAM.
 */
export async function preloadMovieAhead(
  rawUrl: string,
  fromByte = 0,
  segments = 4
): Promise<{ ok: boolean; cachedBytes: number; totalSize: number | null }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, cachedBytes: 0, totalSize: null };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, cachedBytes: 0, totalSize: null };
  }
  if (!isAllowedVideoHost(parsed.hostname)) {
    return { ok: false, cachedBytes: 0, totalSize: null };
  }
  if (parsed.pathname.toLowerCase().endsWith('.m3u8')) {
    return { ok: true, cachedBytes: 0, totalSize: null };
  }

  const firstSize = fromByte === 0 ? INITIAL_CHUNK_BYTES : READAHEAD_SEGMENT_BYTES;
  const first = await fetchAndCacheSegment(rawUrl, fromByte, firstSize);
  const totalSize = first?.totalSize ?? getStreamMeta(rawUrl)?.totalSize ?? null;
  const nextStart = first ? first.end + 1 : fromByte + firstSize;

  // Trigger remaining segments asynchronously so the API responds quickly while server keeps preloading
  scheduleReadAhead(rawUrl, nextStart, totalSize, Math.max(1, segments - 1));

  return {
    ok: Boolean(first),
    cachedBytes: first?.buffer.byteLength || 0,
    totalSize,
  };
}
