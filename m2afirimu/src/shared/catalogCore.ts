import * as cheerio from 'cheerio';
import type {
  EpisodeItem,
  MovieItem,
  VideoSource,
  VjItem,
} from '../types/catalog.ts';

export const IZENGAD_ORIGIN = 'https://izengad.com';
export const NETOWATCH_ORIGIN = 'https://netowatch.app';
export const VEXVJ_ORIGIN = 'https://vexvj.com';
export const GOLOMU_ORIGIN = 'https://golomu.com';
export const MOVVIEZ_ORIGIN = 'https://movviez.com';

export const NETO_APP_USER_AGENT =
  'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36 NetoAppsz2';

export const FETCH_TIMEOUT_MS = 10000;
const DEFAULT_TOKEN_SECRET = 'm2a-firimu-edge-stream-2026';

export const NETOWATCH_SERIES_COLLECTIONS = [
  'western_series_items',
  'mini_series_items',
  'high_school_series_items',
  'kdrama_series_items',
  'turkish_series_items',
  'filipino_series_items',
  'landing_items',
] as const;

export const NETOWATCH_COLLECTION_GENRE_LABEL: Record<string, string> = {
  western_series_items: 'Western Series',
  mini_series_items: 'Mini Series',
  high_school_series_items: 'High School',
  kdrama_series_items: 'K-Drama',
  turkish_series_items: 'Turkish Series',
  filipino_series_items: 'Filipino Series',
  landing_items: 'Featured',
};

export function isPublicHttpHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().trim();
  if (!lower) return false;
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower === '[::1]' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower.endsWith('.localhost')
  ) {
    return false;
  }
  // Reject IPv4 private / loopback / link-local / metadata ranges
  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return false;
    }
  }
  return true;
}

export function isAllowedImageHost(hostname: string): boolean {
  return isPublicHttpHost(hostname);
}

export function isAllowedVideoHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower === 'dropbox.com' ||
    lower.endsWith('.dropbox.com') ||
    lower === 'dl.dropboxusercontent.com' ||
    lower.endsWith('.dropboxusercontent.com') ||
    lower === 'izengad.com' ||
    lower.endsWith('.izengad.com') ||
    lower === 'vexvj.com' ||
    lower.endsWith('.vexvj.com') ||
    lower === 'golomu.com' ||
    lower.endsWith('.golomu.com') ||
    lower === 'cdn.movviez.com' ||
    lower === 'drive.google.com' ||
    lower.endsWith('.googleusercontent.com') ||
    lower === 'video.wixstatic.com' ||
    lower.endsWith('.wixstatic.com') ||
    lower === 'firebasestorage.googleapis.com' ||
    lower === 'storage.googleapis.com' ||
    lower.endsWith('.b-cdn.net') ||
    lower.endsWith('.r2.dev') ||
    lower.endsWith('.cloudfront.net')
  );
}

export function clampRangeHeader(
  rangeHeader: string | undefined | null,
  maxChunkBytes = 4 * 1024 * 1024
): string | null {
  if (!rangeHeader) return null;
  const trimmed = rangeHeader.trim();
  const suffixMatch = trimmed.match(/^bytes=-(\d+)$/i);
  if (suffixMatch) {
    const suffix = Math.min(Math.max(Number(suffixMatch[1]), 1), maxChunkBytes);
    return `bytes=-${suffix}`;
  }
  const m = trimmed.match(/^bytes=(\d+)-(\d*)$/i);
  if (!m) return trimmed;
  const start = Number(m[1]);
  if (!Number.isFinite(start) || start < 0) return trimmed;
  const maxEnd = start + maxChunkBytes - 1;
  if (!m[2]) {
    return `bytes=${start}-${maxEnd}`;
  }
  const reqEnd = Number(m[2]);
  if (!Number.isFinite(reqEnd) || reqEnd < start) return trimmed;
  return `bytes=${start}-${Math.min(reqEnd, maxEnd)}`;
}

// Pure Web-Standard Base64URL helpers (zero Node Buffer dependency)
function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(str: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(str)) return null;
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  try {
    const bin = atob(padded);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

function encodeUtf8Base64Url(text: string): string {
  return bytesToBase64Url(new TextEncoder().encode(text));
}

function decodeUtf8Base64Url(encoded: string): string | null {
  const bytes = base64UrlToBytes(encoded);
  if (!bytes) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

function fnv1a32(data: Uint8Array, seed = 0x811c9dc5): number {
  let h = seed >>> 0;
  for (let i = 0; i < data.length; i++) {
    h ^= data[i];
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function keystreamByte(secretBytes: Uint8Array, idx: number, nonce: number): number {
  const a = secretBytes[idx % secretBytes.length];
  const mix = (nonce ^ ((idx + 1) * 0x9e3779b1)) >>> 0;
  return (a ^ (mix & 0xff) ^ ((mix >>> 8) & 0xff)) & 0xff;
}

/**
 * Stateless tamper-evident opaque token encoder (works identically on Node & Cloudflare isolates).
 * Never exposes upstream domain names in browser URLs.
 */
export function encodeOpaqueUrl(rawUrl: string, secret = DEFAULT_TOKEN_SECRET): string {
  const encoder = new TextEncoder();
  const urlBytes = encoder.encode(rawUrl);
  const secretBytes = encoder.encode(secret || DEFAULT_TOKEN_SECRET);

  const tagInput = new Uint8Array(secretBytes.length + urlBytes.length);
  tagInput.set(secretBytes, 0);
  tagInput.set(urlBytes, secretBytes.length);
  const tag = fnv1a32(tagInput);

  const payload = new Uint8Array(4 + urlBytes.length);
  payload[0] = (tag >>> 24) & 0xff;
  payload[1] = (tag >>> 16) & 0xff;
  payload[2] = (tag >>> 8) & 0xff;
  payload[3] = tag & 0xff;

  for (let i = 0; i < urlBytes.length; i++) {
    payload[4 + i] = urlBytes[i] ^ keystreamByte(secretBytes, i, tag);
  }

  return bytesToBase64Url(payload);
}

export function decodeOpaqueUrl(token: string, secret = DEFAULT_TOKEN_SECRET): string | null {
  if (!/^[A-Za-z0-9_-]{8,2000}$/.test(token)) return null;
  const payload = base64UrlToBytes(token);
  if (!payload || payload.length < 12) return null;

  const tag =
    ((payload[0] << 24) | (payload[1] << 16) | (payload[2] << 8) | payload[3]) >>> 0;
  const encoder = new TextEncoder();
  const secretBytes = encoder.encode(secret || DEFAULT_TOKEN_SECRET);

  const urlBytes = new Uint8Array(payload.length - 4);
  for (let i = 0; i < urlBytes.length; i++) {
    urlBytes[i] = payload[4 + i] ^ keystreamByte(secretBytes, i, tag);
  }

  const tagInput = new Uint8Array(secretBytes.length + urlBytes.length);
  tagInput.set(secretBytes, 0);
  tagInput.set(urlBytes, secretBytes.length);
  if (fnv1a32(tagInput) !== tag) {
    return null;
  }

  try {
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(urlBytes);
    if (!decoded.startsWith('http://') && !decoded.startsWith('https://')) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function sanitizeText(input: string | undefined | null): string {
  if (!input) return '';
  return input
    .replace(/https?:\/\/(?:www\.)?(?:izengad|netowatch|vexvj|golomu)\.[a-z]+[^\s"']*/gi, '')
    .replace(/\b(?:izengad|netowatch|vexvj|golomu)(?:\.[a-z]+)?\b/gi, 'M2A FIRIMU')
    .replace(/\b(?:Going Beyond|Aiming Higher|Neto Watch|NetoWatch|Reelbox)\b/gi, 'M2A FIRIMU')
    .replace(/\s+/g, ' ')
    .trim();
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function isValidSlug(slug: string): boolean {
  return /^[a-z0-9_-]{1,520}$/i.test(slug);
}

const KNOWN_VJ_ALIAS: Record<string, string> = {
  junior: 'VJ Junior',
  emmy: 'VJ Emmy',
  mark: 'VJ Mark',
  jingo: 'VJ Jingo',
  ulio: 'VJ Ulio',
  'ice p': 'VJ Ice P',
  'ice-p': 'VJ Ice P',
  icep: 'VJ Ice P',
  kevo: 'VJ Kevo',
  keith: 'VJ Keith',
  ivo: 'VJ Ivo',
  soul: 'VJ Soul',
  'soul mukano': 'VJ Soul',
  'soul (mukano)': 'VJ Soul',
  tonny: 'VJ Tonny',
  tony: 'VJ Tonny',
  banks: 'VJ Banks',
  bonny: 'VJ Bonny',
  neil: 'VJ Neil',
  lance: 'VJ Lance',
  shao: 'VJ Shao',
  muba: 'VJ Muba',
  hd: 'VJ HD',
  pax: 'VJ Pax',
  ks: 'VJ KS',
  fred: 'VJ Fred',
  katemba: 'VJ Katemba',
  smart: 'VJ Smart',
  snoop: 'VJ Snoop',
  little: 'VJ Little',
  kim: 'VJ Kim',
  derek: 'VJ Derek',
  sammy: 'VJ Sammy',
  paul: 'VJ Paul',
  nick: 'VJ Nick',
  ben: 'VJ Ben',
  moses: 'VJ Moses',
  baro: 'VJ Baro',
};

export function normalizeVjName(rawVj: string | undefined | null): string {
  if (!rawVj) return 'M2A Featured VJ';
  let cleaned = sanitizeText(rawVj)
    .replace(/^[-–—:|/\s]+|[-–—:|/\s]+$/g, '')
    .replace(/\(mukano\)/i, '')
    .replace(/\bmukano\b/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'M2A Featured VJ';

  const strippedPrefix = cleaned
    .replace(/^(?:vj|dj)\s*[-.]?\s*/i, '')
    .replace(/^(?:movies?|new movies?)\s*/i, '')
    .trim()
    .toLowerCase();

  if (KNOWN_VJ_ALIAS[strippedPrefix]) {
    return KNOWN_VJ_ALIAS[strippedPrefix];
  }

  // Format as "VJ <Title Case Name>"
  const prefixMatch = cleaned.match(/^(vj|dj)\s*[-.]?\s*(.+)$/i);
  if (prefixMatch) {
    const role = prefixMatch[1].toUpperCase();
    const rest = prefixMatch[2]
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
    return rest ? `${role} ${rest}` : 'M2A Featured VJ';
  }

  return cleaned;
}

export function extractTitleAndVj(
  rawTitle: string,
  fallbackSlug?: string
): { title: string; year?: string; vjName: string } {
  let working = sanitizeText(rawTitle)
    .replace(/\s*\|\s*(?:M2A FIRIMU|Official.*|Watch.*|Download.*)$/i, '')
    .trim();
  let vjName = '';

  // Bracketed VJ e.g. "HOPE [VJ ULIO]"
  const bracketVj = working.match(/\[\s*((?:vj|dj)\s+[^\]]+)\s*\]/i);
  if (bracketVj) {
    vjName = normalizeVjName(bracketVj[1]);
    working = working.replace(bracketVj[0], '').trim();
  }

  // Trailing "- VJ Name" or "(VJ Name)" or "VJ Name"
  if (!vjName) {
    const trailingVj = working.match(
      /(?:\s*[-–—|:]\s*|\(\s*|\s+)((?:vj|dj)\s+[a-z0-9][a-z0-9\s().-]{1,28})$/i
    );
    if (trailingVj) {
      vjName = normalizeVjName(trailingVj[1].replace(/[()]/g, ''));
      working = working.slice(0, trailingVj.index).trim();
    }
  }

  // Fallback: detect "-vj-junior" in URL pathSlug
  if (!vjName && fallbackSlug) {
    const slugVj = fallbackSlug.match(/(?:^|-)((?:vj|dj)-[a-z0-9-]+?)(?:-\d+)?$/i);
    if (slugVj) {
      vjName = normalizeVjName(slugVj[1].replace(/-/g, ' '));
    }
  }

  // Clean trailing punctuation & extract optional year
  let year: string | undefined;
  const yearMatch = working.match(/\(\s*((?:19|20)\d{2})\s*\)|\s+((?:19|20)\d{2})$/);
  if (yearMatch) {
    year = yearMatch[1] || yearMatch[2];
  }

  working = working
    .replace(/\s*[-–—|:]+\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    title: working || 'Untitled',
    year,
    vjName: vjName || 'M2A Featured VJ',
  };
}

export function toAbsUpstreamImage(rawUrl: string | undefined | null, origin = IZENGAD_ORIGIN): string {
  if (!rawUrl) return '';
  const cleaned = rawUrl.trim().replace(/^['"]|['"]$/g, '');
  if (!cleaned) return '';
  if (
    cleaned.includes('site_assets/images/ic-') ||
    cleaned.includes('ic-play') ||
    cleaned.includes('ic-subscribe') ||
    cleaned.includes('ic-signup') ||
    cleaned.includes('favicon') ||
    cleaned.includes('LoaderIcon') ||
    cleaned.includes('logo.png')
  ) {
    return '';
  }
  const abs =
    cleaned.startsWith('http://') || cleaned.startsWith('https://')
      ? cleaned
      : cleaned.startsWith('/')
        ? `${origin}${cleaned}`
        : `${origin}/${cleaned}`;
  return abs.replace(/ /g, '%20');
}

// ============================================================================
// Stateless Movie, Show & Episode Slugs
// ============================================================================

export function makeIzengadMovieSlug(pathSlug: string, id: string): string {
  const safePath = pathSlug
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
  return `${safePath || 'movie'}--m${id}`;
}

export function parseIzengadMovieSlug(slug: string): {
  pathSlug: string;
  id: string;
  detailsPath: string;
  watchPath: string;
} | null {
  const m = slug.match(/^([a-z0-9-]+)--m(\d+)$/i);
  if (!m) return null;
  const pathSlug = m[1];
  const id = m[2];
  return {
    pathSlug,
    id,
    detailsPath: `/movies/details/${pathSlug}/${id}`,
    watchPath: `/movies/watch/${pathSlug}/${id}`,
  };
}

type ShowHostCode = 'vx' | 'gl' | 'iz';

function hostToCode(hostname: string): ShowHostCode | null {
  const h = hostname.toLowerCase().replace(/^www\./, '');
  if (h === 'vexvj.com') return 'vx';
  if (h === 'golomu.com') return 'gl';
  if (h === 'izengad.com') return 'iz';
  return null;
}

function codeToOrigin(code: string): string | null {
  if (code === 'vx') return VEXVJ_ORIGIN;
  if (code === 'gl') return GOLOMU_ORIGIN;
  if (code === 'iz') return IZENGAD_ORIGIN;
  return null;
}

export function isSupportedShowHost(hostname: string): boolean {
  return hostToCode(hostname) !== null;
}

export function makeShowSlug(
  title: string,
  originUrl: string,
  vjName?: string
): string | null {
  try {
    const u = new URL(originUrl);
    const code = hostToCode(u.hostname);
    if (!code) return null;
    const base = slugify(title).slice(0, 60) || 'series';
    const payload = JSON.stringify([code, u.pathname, vjName ? normalizeVjName(vjName) : '']);
    return `${base}--s-${encodeUtf8Base64Url(payload)}`;
  } catch {
    return null;
  }
}

export function decodeShowSlug(slug: string): {
  origin: string;
  path: string;
  vjName?: string;
} | null {
  const sep = slug.indexOf('--s-');
  if (sep < 0) return null;
  const raw = decodeUtf8Base64Url(slug.slice(sep + 4));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (
      Array.isArray(parsed) &&
      typeof parsed[0] === 'string' &&
      typeof parsed[1] === 'string'
    ) {
      const origin = codeToOrigin(parsed[0]);
      if (!origin) return null;
      return {
        origin,
        path: parsed[1],
        vjName: typeof parsed[2] === 'string' && parsed[2] ? parsed[2] : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function makeShowEpisodeSlug(
  seriesSlug: string,
  seasonNumber: number,
  episodeNumber: number,
  epPathname: string
): string {
  return `${seriesSlug}--e${seasonNumber}x${episodeNumber}--${encodeUtf8Base64Url(epPathname)}`;
}

export function parseShowEpisodeSlug(slug: string): {
  seriesSlug: string;
  seasonNumber: number;
  episodeNumber: number;
  epPath: string;
  origin: string;
} | null {
  const match = slug.match(/^(.+)--e(\d+)x(\d+)--([A-Za-z0-9_-]+)$/);
  if (!match) return null;
  const seriesSlug = match[1];
  const decodedSeries = decodeShowSlug(seriesSlug);
  const epPath = decodeUtf8Base64Url(match[4]);
  if (!decodedSeries || !epPath || !epPath.startsWith('/')) return null;
  return {
    seriesSlug,
    seasonNumber: Number(match[2]),
    episodeNumber: Number(match[3]),
    epPath,
    origin: decodedSeries.origin,
  };
}

// ============================================================================
// Upstream Fetch Helpers
// ============================================================================

export async function fetchUpstreamHtml(
  urlOrPath: string,
  referer?: string,
  origin = IZENGAD_ORIGIN
): Promise<{ ok: boolean; status: number; text: string; finalUrl: string }> {
  const url = urlOrPath.startsWith('http')
    ? urlOrPath
    : `${origin}/${urlOrPath.replace(/^\/+/, '')}`;
  let lastResult: { ok: boolean; status: number; text: string; finalUrl: string } = {
    ok: false,
    status: 500,
    text: '',
    finalUrl: url,
  };

  // Upstream movie hosts occasionally return transient 429/5xx responses.
  // Retry once with a short delay instead of surfacing a temporary failure to playback.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': NETO_APP_USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,application/json,*/*',
          Referer: referer || `${origin}/`,
          ...(new URL(origin).hostname.toLowerCase().endsWith('movviez.com')
            ? { Origin: origin }
            : {}),
        },
      });
      if (!res.ok) {
        lastResult = { ok: false, status: res.status, text: '', finalUrl: res.url || url };
        if (![429, 500, 502, 503, 504].includes(res.status) || attempt === 1) {
          return lastResult;
        }
      } else {
        const text = await res.text();
        // Guard against fallback Play Store redirects or bare 403 block pages.
        if (
          res.url.includes('play.google.com') ||
          (text.length < 4000 && text.includes('Access Restricted'))
        ) {
          return { ok: false, status: 403, text: '', finalUrl: res.url };
        }
        return { ok: true, status: res.status, text, finalUrl: res.url };
      }
    } catch {
      lastResult = { ok: false, status: 500, text: '', finalUrl: url };
      if (attempt === 1) return lastResult;
    } finally {
      clearTimeout(timer);
    }

    if (attempt === 0) {
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
  }

  return lastResult;
}

export async function fetchNetoWatchCollection(
  collection: string,
  perPage = 500
): Promise<
  Array<{
    id: string;
    title: string;
    genre: string;
    poster: string;
    destination_url: string;
    featured?: boolean;
    archived?: boolean;
    order?: number;
    created?: string;
  }>
> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const url = `${NETOWATCH_ORIGIN}/hcgi/platform/api/collections/${encodeURIComponent(collection)}/records?perPage=${perPage}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36',
        Accept: 'application/json',
        Referer: `${NETOWATCH_ORIGIN}/`,
      },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { items?: Array<Record<string, unknown>> };
    return (data.items || []).map((item) => ({
      id: String(item.id || ''),
      title: String(item.title || ''),
      genre: String(item.genre || ''),
      poster: String(item.poster || ''),
      destination_url: String(item.destination_url || ''),
      featured: Boolean(item.featured),
      archived: Boolean(item.archived),
      order: typeof item.order === 'number' ? item.order : 0,
      created: String(item.created || ''),
    }));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export function extractMaxPage(html: string): number {
  const $ = cheerio.load(html);
  let maxPage = 1;
  $('a[href*="page="]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const m = href.match(/[?&]page=(\d+)/);
    if (m) {
      const p = Number(m[1]);
      if (Number.isFinite(p) && p > maxPage) maxPage = p;
    }
  });
  return maxPage;
}

// ============================================================================
// Izengad / Vexvj / Golomu HTML Parsers
// ============================================================================

export interface ParsedIzengadMovie extends MovieItem {
  id: string;
  pathSlug: string;
  rawPoster: string;
}

export interface ParsedShowCard {
  slug: string;
  title: string;
  origin: string;
  showPath: string;
  poster: string;
  rawPoster: string;
  vjName: string;
  vjSlug: string;
  genre?: string;
}

export function parseIzengadListingHtml(
  html: string,
  origin: string,
  options: {
    genre?: string;
    fallbackVj?: string;
    registerMedia: (rawAbsUrl: string) => string;
  }
): {
  movies: ParsedIzengadMovie[];
  shows: ParsedShowCard[];
  genres: Array<{ id: string; slug: string; name: string }>;
  maxPage: number;
} {
  const $ = cheerio.load(html);
  const movies: ParsedIzengadMovie[] = [];
  const shows: ParsedShowCard[] = [];
  const seenMovieSlugs = new Set<string>();
  const seenShowSlugs = new Set<string>();
  const genresMap = new Map<string, { id: string; slug: string; name: string }>();
  const maxPage = extractMaxPage(html);

  // Extract genre options from filter dropdown or links
  $('#filter_by_genre option, a[href*="genre_id="]').each((_, el) => {
    const node = $(el);
    const val = node.attr('value') || node.attr('href') || '';
    const idMatch = val.match(/genre_id=(\d+)/);
    if (!idMatch) return;
    const gName = sanitizeText(node.text() || node.attr('title'));
    const gSlug = slugify(gName);
    if (gName && gSlug && gSlug !== 'genres') {
      genresMap.set(gSlug, { id: idMatch[1], slug: gSlug, name: gName });
    }
  });

  // Parse Movie cards — scan real chronological .single-video grid cards BEFORE pinned slider links
  const movieElements = [
    ...$('.single-video a[href*="/movies/details/"]').toArray(),
    ...$('a[href*="/movies/details/"]').toArray(),
  ];
  for (const el of movieElements) {
    const a = $(el);
    const href = a.attr('href') || '';
    const m = href.match(/\/movies\/details\/([a-z0-9-]+)\/(\d+)/i);
    if (!m) continue;
    const pathSlug = m[1];
    const id = m[2];
    const slug = makeIzengadMovieSlug(pathSlug, id);

    const rawText =
      a.attr('title') ||
      a.find('img').first().attr('alt') ||
      a.find('.video-item-content').first().text() ||
      a.text();
    const extracted = extractTitleAndVj(rawText, pathSlug);
    const title = extracted.title;
    const year = extracted.year;
    const vjName =
      extracted.vjName !== 'M2A Featured VJ'
        ? extracted.vjName
        : options.fallbackVj || extracted.vjName;
    if (!title || title === 'Untitled') continue;

    let rawPoster = '';
    a.find('img').each((_, imgEl) => {
      if (rawPoster) return;
      const candidate = toAbsUpstreamImage(
        $(imgEl).attr('data-src') || $(imgEl).attr('src'),
        origin
      );
      if (candidate) rawPoster = candidate;
    });
    if (!rawPoster) {
      a.closest('.single-video, .splide__slide')
        .find('img')
        .each((_, imgEl) => {
          if (rawPoster) return;
          const candidate = toAbsUpstreamImage(
            $(imgEl).attr('data-src') || $(imgEl).attr('src'),
            origin
          );
          if (candidate) rawPoster = candidate;
        });
    }
    const poster = rawPoster ? options.registerMedia(rawPoster) : `/api/poster/movie/${slug}`;
    const vjSlug = slugify(vjName) || 'featured-vj';

    if (seenMovieSlugs.has(slug)) {
      if (rawPoster) {
        const existing = movies.find((item) => item.slug === slug);
        if (existing && !existing.rawPoster) {
          existing.rawPoster = rawPoster;
          existing.poster = poster;
        }
      }
      continue;
    }

    seenMovieSlugs.add(slug);
    movies.push({
      id,
      pathSlug,
      slug,
      title,
      poster,
      rawPoster,
      vjName,
      vjSlug,
      year,
      category: options.genre,
    });
  }

  // Parse Series/Show cards — scan .single-video grid cards BEFORE pinned slider links
  const showElements = [
    ...$('.single-video a[href*="/shows/details/"]').toArray(),
    ...$('a[href*="/shows/details/"]').toArray(),
  ];
  for (const el of showElements) {
    const a = $(el);
    const href = a.attr('href') || '';
    let absUrl: URL;
    try {
      absUrl = new URL(href, origin);
    } catch {
      continue;
    }
    if (!isSupportedShowHost(absUrl.hostname) || !absUrl.pathname.includes('/shows/details/')) {
      continue;
    }

    const rawText =
      a.attr('title') ||
      a.find('img').first().attr('alt') ||
      a.find('.video-item-content').first().text() ||
      a.text();
    const pathPart = absUrl.pathname.split('/shows/details/')[1] || '';
    const extractedShow = extractTitleAndVj(rawText, pathPart.split('/')[0]);
    const title = extractedShow.title;
    const vjName =
      extractedShow.vjName !== 'M2A Featured VJ'
        ? extractedShow.vjName
        : options.fallbackVj || extractedShow.vjName;
    if (!title || title === 'Untitled') continue;

    const slug = makeShowSlug(title, absUrl.toString(), vjName);
    if (!slug) continue;

    let rawPoster = '';
    a.find('img').each((_, imgEl) => {
      if (rawPoster) return;
      const candidate = toAbsUpstreamImage(
        $(imgEl).attr('data-src') || $(imgEl).attr('src'),
        absUrl.origin
      );
      if (candidate) rawPoster = candidate;
    });
    if (!rawPoster) {
      a.closest('.single-video, .splide__slide')
        .find('img')
        .each((_, imgEl) => {
          if (rawPoster) return;
          const candidate = toAbsUpstreamImage(
            $(imgEl).attr('data-src') || $(imgEl).attr('src'),
            absUrl.origin
          );
          if (candidate) rawPoster = candidate;
        });
    }
    const poster = rawPoster ? options.registerMedia(rawPoster) : `/api/poster/series/${slug}`;
    const vjSlug = slugify(vjName) || 'featured-vj';

    if (seenShowSlugs.has(slug)) {
      if (rawPoster) {
        const existing = shows.find((item) => item.slug === slug);
        if (existing && !existing.rawPoster) {
          existing.rawPoster = rawPoster;
          existing.poster = poster;
        }
      }
      continue;
    }

    seenShowSlugs.add(slug);
    shows.push({
      slug,
      title,
      origin: absUrl.origin,
      showPath: absUrl.pathname,
      poster,
      rawPoster,
      vjName,
      vjSlug,
      genre: options.genre,
    });
  }

  return {
    movies,
    shows,
    genres: [...genresMap.values()],
    maxPage,
  };
}

export function parseIzengadMovieDetailHtml(
  html: string,
  origin = IZENGAD_ORIGIN,
  fallbackSlug?: string
): {
  title: string;
  vjName: string;
  category: string;
  year: string;
  synopsis: string;
  rawPoster: string;
  watchUrl: string;
} {
  const $ = cheerio.load(html);
  const rawHeading =
    $('.poster-dtl-item h2').first().text() ||
    $('meta[property="og:title"]').attr('content') ||
    '';
  const parsed = extractTitleAndVj(rawHeading, fallbackSlug);

  const genres: string[] = [];
  $('.dtl-list-link a[href*="genre_id="]').each((_, el) => {
    const g = sanitizeText($(el).text() || $(el).attr('title'));
    if (g && !genres.includes(g)) genres.push(g);
  });

  const synopsis = sanitizeText(
    $('.poster-dtl-item h3').first().text() ||
      $('meta[name="description"]').attr('content') ||
      ''
  );

  const rawPoster = toAbsUpstreamImage(
    $('.dtl-poster-img img').first().attr('src') ||
      $('meta[property="og:image"]').attr('content'),
    origin
  );

  const watchHref =
    $('a[href*="/movies/watch/"]').first().attr('href') ||
    $('.poster-dtl-item h2 a').first().attr('href') ||
    '';

  const dateText = sanitizeText($('.video-post-date').text());
  const dateYear = dateText.match(/\b((?:19|20)\d{2})\b/)?.[1] || '';

  return {
    title: parsed.title,
    vjName: parsed.vjName,
    category: genres.join(', '),
    year: parsed.year || dateYear,
    synopsis,
    rawPoster,
    watchUrl: watchHref,
  };
}

export function parseShowDetailHtml(
  html: string,
  origin: string,
  meta: {
    seriesSlug: string;
    fallbackTitle: string;
    fallbackVj?: string;
    registerMedia: (rawAbsUrl: string) => string;
  }
): {
  title: string;
  vjName: string;
  vjSlug: string;
  rawPoster: string;
  synopsis: string;
  genre: string;
  seasonLinks: Array<{ seasonNumber: number; label: string; path: string }>;
  inlineEpisodes: EpisodeItem[];
} {
  const $ = cheerio.load(html);
  const rawHeading =
    $('.poster-dtl-item h2').first().text() ||
    $('meta[property="og:title"]').attr('content') ||
    meta.fallbackTitle;
  const parsedTitle = extractTitleAndVj(rawHeading, meta.seriesSlug);
  const vjName =
    meta.fallbackVj && meta.fallbackVj !== 'M2A Featured VJ'
      ? normalizeVjName(meta.fallbackVj)
      : parsedTitle.vjName;
  const vjSlug = slugify(vjName) || 'featured-vj';

  const rawPoster = toAbsUpstreamImage(
    $('.dtl-poster-img img').first().attr('src') ||
      $('meta[property="og:image"]').attr('content'),
    origin
  );
  const poster = rawPoster ? meta.registerMedia(rawPoster) : `/api/poster/series/${meta.seriesSlug}`;

  const synopsis = sanitizeText(
    $('.poster-dtl-item h3').first().text() ||
      $('meta[property="og:description"]').attr('content') ||
      ''
  );

  const genres: string[] = [];
  $('.dtl-list-link a[href*="genre_id="]').each((_, el) => {
    const g = sanitizeText($(el).text() || $(el).attr('title'));
    if (g && !genres.includes(g)) genres.push(g);
  });

  const seasonLinks: Array<{ seasonNumber: number; label: string; path: string }> = [];
  const seenSeasons = new Set<string>();
  $('a[href*="/seasons/"]').each((_, el) => {
    const href = $(el).attr('href') || '';
    let u: URL;
    try {
      u = new URL(href, origin);
    } catch {
      return;
    }
    if (seenSeasons.has(u.pathname)) return;
    seenSeasons.add(u.pathname);

    const text = sanitizeText($(el).text() || u.pathname);
    const numMatch =
      text.match(/season[-\s_]*(\d+)/i) ||
      u.pathname.match(/season[-\s_]*(one|two|three|four|five|six|seven|eight|nine|ten|\d+)/i);
    const wordToNum: Record<string, number> = {
      one: 1,
      two: 2,
      three: 3,
      four: 4,
      five: 5,
      six: 6,
      seven: 7,
      eight: 8,
      nine: 9,
      ten: 10,
    };
    const token = (numMatch?.[1] || '').toLowerCase();
    const seasonNumber =
      Number(token) || wordToNum[token] || seasonLinks.length + 1;

    seasonLinks.push({
      seasonNumber,
      label: `Season ${seasonNumber}`,
      path: u.pathname,
    });
  });

  // Also parse inline episode cards in case a single-season or season URL was opened directly
  const inlineEpisodes = parseShowSeasonEpisodesHtml(html, origin, {
    seriesSlug: meta.seriesSlug,
    seasonNumber: 1,
    seriesTitle: parsedTitle.title || meta.fallbackTitle,
    vjName,
    vjSlug,
    fallbackThumbnail: poster,
    registerMedia: meta.registerMedia,
  });

  return {
    title: parsedTitle.title || meta.fallbackTitle,
    vjName,
    vjSlug,
    rawPoster,
    synopsis,
    genre: genres.join(', '),
    seasonLinks,
    inlineEpisodes,
  };
}

export function parseShowSeasonEpisodesHtml(
  html: string,
  origin: string,
  meta: {
    seriesSlug: string;
    seasonNumber: number;
    seriesTitle: string;
    vjName: string;
    vjSlug: string;
    fallbackThumbnail: string;
    registerMedia: (rawAbsUrl: string) => string;
  }
): EpisodeItem[] {
  const $ = cheerio.load(html);
  const episodes: EpisodeItem[] = [];
  const seenPaths = new Set<string>();

  $('a[href*="/shows/"]').each((idx, el) => {
    const a = $(el);
    const href = a.attr('href') || '';
    if (href.includes('/details/') || href.includes('/seasons/')) return;

    let u: URL;
    try {
      u = new URL(href, origin);
    } catch {
      return;
    }
    const idMatch = u.pathname.match(/\/(\d+)$/);
    if (!idMatch) return;
    if (seenPaths.has(u.pathname)) return;
    seenPaths.add(u.pathname);

    const epId = idMatch[1];
    const rawEpText = sanitizeText(
      a.find('.season-title-item h3').first().text() ||
        a.attr('title') ||
        a.text()
    );

    const numMatch =
      rawEpText.match(/(?:episode|part|ep)\s*0*(\d+)/i) ||
      rawEpText.match(/\b0*(\d+)\s*$/) ||
      u.pathname.match(/-0*(\d+)\/\d+$/);
    const epNum = numMatch ? Number(numMatch[1]) : idx + 1;
    const epTitle = rawEpText || `Episode ${epNum}`;

    const rawThumb = toAbsUpstreamImage(
      a.find('img').first().attr('data-src') || a.find('img').first().attr('src'),
      origin
    );
    const thumbnail = rawThumb ? meta.registerMedia(rawThumb) : meta.fallbackThumbnail;
    const slug = makeShowEpisodeSlug(
      meta.seriesSlug,
      meta.seasonNumber,
      epNum,
      u.pathname
    );

    episodes.push({
      id: epId,
      slug,
      title: epTitle,
      seasonNumber: meta.seasonNumber,
      episodeNumber: epNum,
      thumbnail,
      seriesSlug: meta.seriesSlug,
      seriesTitle: meta.seriesTitle,
      vjName: meta.vjName,
      vjSlug: meta.vjSlug,
    });
  });

  episodes.sort((a, b) => a.episodeNumber - b.episodeNumber || Number(a.id) - Number(b.id));
  return episodes;
}

export async function resolveDirectVideoUrl(rawUrl: string): Promise<string> {
  try {
    const parsed = new URL(rawUrl);
    if (!parsed.hostname.toLowerCase().endsWith('dropbox.com')) {
      return rawUrl;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      const res = await fetch(rawUrl, {
        method: 'HEAD',
        redirect: 'manual',
        signal: controller.signal,
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });
      const loc = res.headers.get('location');
      if (loc && (loc.startsWith('https://') || loc.startsWith('http://'))) {
        const locHost = new URL(loc).hostname;
        if (isAllowedVideoHost(locHost)) return loc;
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Fall back to original URL if HEAD redirect resolution fails
  }
  return rawUrl;
}

export async function extractPlayerSourcesCore(
  html: string,
  registerVideoFn: (rawUrl: string) => string
): Promise<VideoSource[]> {
  const $ = cheerio.load(html);
  const rawCandidates: Array<{ url: string; typeHint?: string; labelHint?: string; resHint?: string }> = [];
  const seenUrls = new Set<string>();

  const pushCandidate = (
    rawSrc: string,
    typeHint?: string,
    labelHint?: string,
    resHint?: string
  ) => {
    const trimmed = rawSrc.trim().replace(/&amp;/g, '&');
    if (!trimmed || (!trimmed.startsWith('https://') && !trimmed.startsWith('http://'))) return;
    try {
      const u = new URL(trimmed);
      if (!isAllowedVideoHost(u.hostname)) return;
    } catch {
      return;
    }
    if (seenUrls.has(trimmed)) return;
    seenUrls.add(trimmed);
    rawCandidates.push({ url: trimmed, typeHint, labelHint, resHint });
  };

  $('video source').each((_, el) => {
    pushCandidate(
      $(el).attr('src') || '',
      $(el).attr('type'),
      $(el).attr('label'),
      $(el).attr('res') || $(el).attr('size')
    );
  });

  const videoSrc = $('video').attr('src');
  if (videoSrc) pushCandidate(videoSrc);

  if (rawCandidates.length === 0) {
    const matches = [
      ...html.matchAll(
        /(https?:\/\/[^"'\s<>]+(?:\.(?:mp4|m3u8)(?:\?[^"'\s<>]*)?|dropbox\.com\/(?:scl\/fi|s)\/[^"'\s<>]+))/gi
      ),
    ].map((m) => m[1]);
    for (const m of matches) {
      pushCandidate(m);
    }
  }

  const resolved = rawCandidates.map((c) => {
    const qMatch =
      c.url.match(/(1080|720|480|360)p/i) ||
      (c.resHint && c.resHint.match(/^(1080|720|480|360)$/)) ||
      (c.labelHint && c.labelHint.match(/(1080|720|480|360)p/i));
    const sizeNum = qMatch ? Number(qMatch[1]) : 720;
    const isHls =
      c.url.toLowerCase().includes('.m3u8') ||
      (c.typeHint || '').toLowerCase().includes('mpegurl');

    return {
      url: registerVideoFn(c.url),
      quality: qMatch ? `${qMatch[1]}p` : 'HD MP4',
      size: sizeNum,
      type: c.typeHint || (isHls ? 'application/x-mpegURL' : 'video/mp4'),
    } satisfies VideoSource;
  });

  return resolved.sort((a, b) => b.size - a.size);
}

export function rewriteHlsManifestCore(
  playlistText: string,
  baseUrl: string,
  registerVideoFn: (rawUrl: string) => string
): string {
  const rewriteTarget = (candidate: string): string => {
    try {
      const resolved = new URL(candidate.trim(), baseUrl);
      if (
        (resolved.protocol === 'https:' || resolved.protocol === 'http:') &&
        isAllowedVideoHost(resolved.hostname)
      ) {
        return registerVideoFn(resolved.toString());
      }
    } catch {
      // Leave malformed URI untouched
    }
    return candidate;
  };

  return playlistText
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        return line.replace(/URI="([^"]+)"/gi, (_m, uri: string) => {
          return `URI="${rewriteTarget(uri)}"`;
        });
      }
      return rewriteTarget(trimmed);
    })
    .join('\n');
}

export function buildVjDirectoryEntry(
  slug: string,
  name: string,
  avatar = '',
  movieCount = 0,
  seriesCount = 0
): VjItem {
  return { slug, name, avatar, movieCount, seriesCount };
}
