import crypto from 'crypto';
import * as cheerio from 'cheerio';
import type {
  EpisodeItem,
  HomeCatalogData,
  MovieItem,
  SeasonGroup,
  SeriesItem,
  StreamOption,
  VideoSource,
  VjItem,
} from '../types/catalog.ts';

const UPSTREAM_ORIGIN = 'https://movviez.com';
const PUBLIC_API_ORIGIN = '/m2afirimu';
const apiUrl = (path: string) => `${PUBLIC_API_ORIGIN}${path}`;
const FETCH_TIMEOUT_MS = 10000;
const LATEST_SYNC_INTERVAL_MS = 2 * 60 * 1000;
const LATEST_STALE_ON_REQUEST_MS = 4 * 60 * 1000;
const FULL_CRAWL_INTERVAL_MS = 30 * 60 * 1000;
const STREAM_CACHE_TTL_MS = 30 * 60 * 1000;

const mediaTokenMap = new Map<string, string>();
const videoTokenMap = new Map<string, string>();
const pendingTokenWrites: Array<{ kind: 'media' | 'video'; token: string; rawUrl: string }> = [];

export function drainPendingTokenWrites(): Array<{ kind: 'media' | 'video'; token: string; rawUrl: string }> {
  return pendingTokenWrites.splice(0, pendingTokenWrites.length);
}

export function resolveMediaToken(token: string): string | null {
  if (!/^[a-f0-9]{16}$/.test(token)) return null;
  return mediaTokenMap.get(token) || null;
}

export function resolveVideoToken(token: string): string | null {
  if (!/^[a-f0-9]{16}$/.test(token)) return null;
  return videoTokenMap.get(token) || null;
}

export function registerVideoToken(rawUrl: string): string {
  const token = crypto.createHash('sha256').update(rawUrl).digest('hex').slice(0, 16);
  if (videoTokenMap.get(token) !== rawUrl) {
    videoTokenMap.set(token, rawUrl);
    pendingTokenWrites.push({ kind: 'video', token, rawUrl });
  }
  return apiUrl(`/api/video/${token}`);
}

export function registerMediaToken(rawUrl: string): string {
  const token = crypto.createHash('sha256').update(rawUrl).digest('hex').slice(0, 16);
  if (mediaTokenMap.get(token) !== rawUrl) {
    mediaTokenMap.set(token, rawUrl);
    pendingTokenWrites.push({ kind: 'media', token, rawUrl });
  }
  return apiUrl(`/api/media/${token}`);
}

interface CachedSources {
  sources: VideoSource[];
  expiresAt: number;
}

interface SeriesLookupParams {
  title: string;
  category: string;
}

interface CatalogState {
  movies: Map<string, MovieItem>;
  series: Map<string, SeriesItem>;
  vjs: Map<string, VjItem>;
  vjNameBySlug: Map<string, string>;
  genreNameBySlug: Map<string, string>;
  genres: string[];
  episodes: Map<string, EpisodeItem>;
  movieIdBySlug: Map<string, string>;
  seriesParamsBySlug: Map<string, SeriesLookupParams>;
  episodeIdBySlug: Map<string, string>;
  rawPosterUrlByKey: Map<string, string>;
  posterFetchPending: Map<string, Promise<string | null>>;
  movieOrderScore: Map<string, number>;
  seriesOrderScore: Map<string, number>;
  movieSources: Map<string, CachedSources>;
  episodeSources: Map<string, CachedSources>;
  lastLatestSyncAt: number;
  lastFullCrawlAt: number;
  fullCrawlMoviePage: number;
  fullCrawlSeriesPage: number;
  fullCrawlMovieMaxPage: number;
  fullCrawlSeriesMaxPage: number;
  isCrawlingFull: boolean;
  latestSyncPromise: Promise<void> | null;
  fullCrawlPromise: Promise<void> | null;
  syncLoopStarted: boolean;
}

const state: CatalogState = {
  movies: new Map(),
  series: new Map(),
  vjs: new Map(),
  vjNameBySlug: new Map(),
  genreNameBySlug: new Map(),
  genres: [],
  episodes: new Map(),
  movieIdBySlug: new Map(),
  seriesParamsBySlug: new Map(),
  episodeIdBySlug: new Map(),
  rawPosterUrlByKey: new Map(),
  posterFetchPending: new Map(),
  movieOrderScore: new Map(),
  seriesOrderScore: new Map(),
  movieSources: new Map(),
  episodeSources: new Map(),
  lastLatestSyncAt: 0,
  lastFullCrawlAt: 0,
  fullCrawlMoviePage: 0,
  fullCrawlSeriesPage: 0,
  fullCrawlMovieMaxPage: 0,
  fullCrawlSeriesMaxPage: 0,
  isCrawlingFull: false,
  latestSyncPromise: null,
  fullCrawlPromise: null,
  syncLoopStarted: false,
};

/** Serialize the catalogue and opaque media tokens for Cloudflare KV snapshots. */
export function exportCatalogState(): string {
  return JSON.stringify({
    version: 1,
    movies: [...state.movies],
    series: [...state.series],
    vjs: [...state.vjs],
    vjNameBySlug: [...state.vjNameBySlug],
    genreNameBySlug: [...state.genreNameBySlug],
    genres: state.genres,
    episodes: [...state.episodes],
    movieIdBySlug: [...state.movieIdBySlug],
    seriesParamsBySlug: [...state.seriesParamsBySlug],
    episodeIdBySlug: [...state.episodeIdBySlug],
    rawPosterUrlByKey: [...state.rawPosterUrlByKey],
    movieOrderScore: [...state.movieOrderScore],
    seriesOrderScore: [...state.seriesOrderScore],
    movieSources: [...state.movieSources],
    episodeSources: [...state.episodeSources],
    lastLatestSyncAt: state.lastLatestSyncAt,
    lastFullCrawlAt: state.lastFullCrawlAt,
    fullCrawlMoviePage: state.fullCrawlMoviePage,
    fullCrawlSeriesPage: state.fullCrawlSeriesPage,
    fullCrawlMovieMaxPage: state.fullCrawlMovieMaxPage,
    fullCrawlSeriesMaxPage: state.fullCrawlSeriesMaxPage,
    mediaTokenMap: [...mediaTokenMap],
    videoTokenMap: [...videoTokenMap],
  });
}

/** Restore a previously persisted catalogue snapshot after a Worker isolate starts. */
export function importCatalogState(snapshot: string): void {
  const data = JSON.parse(snapshot) as Record<string, unknown>;
  if (data.version !== 1) throw new Error('Unsupported catalogue snapshot version');

  const mapFrom = <K, V>(value: unknown): Map<K, V> =>
    new Map(Array.isArray(value) ? (value as Array<[K, V]>) : []);

  state.movies = mapFrom(data.movies);
  state.series = mapFrom(data.series);
  state.vjs = mapFrom(data.vjs);
  state.vjNameBySlug = mapFrom(data.vjNameBySlug);
  state.genreNameBySlug = mapFrom(data.genreNameBySlug);
  state.genres = Array.isArray(data.genres) ? (data.genres as string[]) : [];
  state.episodes = mapFrom(data.episodes);
  state.movieIdBySlug = mapFrom(data.movieIdBySlug);
  state.seriesParamsBySlug = mapFrom(data.seriesParamsBySlug);
  state.episodeIdBySlug = mapFrom(data.episodeIdBySlug);
  state.rawPosterUrlByKey = mapFrom(data.rawPosterUrlByKey);
  state.posterFetchPending = new Map();
  state.movieOrderScore = mapFrom(data.movieOrderScore);
  state.seriesOrderScore = mapFrom(data.seriesOrderScore);
  state.movieSources = mapFrom(data.movieSources);
  state.episodeSources = mapFrom(data.episodeSources);
  state.lastLatestSyncAt = Number(data.lastLatestSyncAt) || 0;
  state.lastFullCrawlAt = Number(data.lastFullCrawlAt) || 0;
  state.fullCrawlMoviePage = Number(data.fullCrawlMoviePage) || 0;
  state.fullCrawlSeriesPage = Number(data.fullCrawlSeriesPage) || 0;
  state.fullCrawlMovieMaxPage = Number(data.fullCrawlMovieMaxPage) || 0;
  state.fullCrawlSeriesMaxPage = Number(data.fullCrawlSeriesMaxPage) || 0;
  state.isCrawlingFull = false;
  state.latestSyncPromise = null;
  state.fullCrawlPromise = null;
  state.syncLoopStarted = false;

  pendingTokenWrites.length = 0;
  mediaTokenMap.clear();
  for (const [key, value] of mapFrom<string, string>(data.mediaTokenMap)) mediaTokenMap.set(key, value);
  videoTokenMap.clear();
  for (const [key, value] of mapFrom<string, string>(data.videoTokenMap)) videoTokenMap.set(key, value);
}


// Concurrency limiter for lazy poster lookups
let activePosterLookups = 0;
const MAX_CONCURRENT_POSTER_LOOKUPS = 6;
const posterWaitQueue: Array<() => void> = [];

async function withPosterSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (activePosterLookups >= MAX_CONCURRENT_POSTER_LOOKUPS) {
    await new Promise<void>((resolve) => posterWaitQueue.push(resolve));
  }
  activePosterLookups++;
  try {
    return await fn();
  } finally {
    activePosterLookups--;
    const next = posterWaitQueue.shift();
    if (next) next();
  }
}

export function sanitizeText(input: string | undefined | null): string {
  if (!input) return '';
  return input
    .replace(/https?:\/\/(?:www\.)?movviez\.com[^\s"']*/gi, '')
    .replace(/https?:\/\/t\.me\/movviez[^\s"']*/gi, '')
    .replace(/\bmovviez\.com\b/gi, 'M2A FIRIMU')
    .replace(/\bmovviez\b/gi, 'M2A FIRIMU')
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
  return /^[a-z0-9_-]{1,160}$/i.test(slug);
}

function toAbsUpstreamImage(rawUrl: string | undefined | null): string {
  if (!rawUrl) return '';
  const cleaned = rawUrl.trim().replace(/^['"]|['"]$/g, '');
  if (!cleaned) return '';
  if (
    cleaned.includes('logo2.jpg') ||
    cleaned.includes('favicon.png') ||
    cleaned.includes('movviez_whatsapp')
  ) {
    return '';
  }
  return cleaned.startsWith('http://') || cleaned.startsWith('https://')
    ? cleaned
    : cleaned.startsWith('/')
      ? `${UPSTREAM_ORIGIN}${cleaned}`
      : `${UPSTREAM_ORIGIN}/${cleaned}`;
}

function normalizeImageUrl(rawUrl: string | undefined | null, cacheKey?: string): string {
  const abs = toAbsUpstreamImage(rawUrl);
  if (!abs) return '';
  if (cacheKey) {
    state.rawPosterUrlByKey.set(cacheKey, abs);
  }
  return registerMediaToken(abs);
}

async function fetchUpstream(
  path: string,
  options?: { referer?: string }
): Promise<{ ok: boolean; text: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const url = path.startsWith('http')
      ? path
      : `${UPSTREAM_ORIGIN}/${path.replace(/^\/+/, '')}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,*/*',
        Referer: options?.referer || `${UPSTREAM_ORIGIN}/`,
      },
    });
    if (!res.ok) return { ok: false, text: '' };
    return { ok: true, text: await res.text() };
  } catch {
    return { ok: false, text: '' };
  } finally {
    clearTimeout(timer);
  }
}

function makeMovieSlug(title: string, id: string): string {
  const base = slugify(title) || 'movie';
  return `${base.slice(0, 90)}-${id}`;
}

function makeSeriesSlug(rawTitle: string, rawCategory: string): string {
  const base = slugify(rawTitle) || 'series';
  const hash = crypto
    .createHash('md5')
    .update(`${rawTitle.trim().toLowerCase()}|${rawCategory.trim().toLowerCase()}`)
    .digest('hex')
    .slice(0, 6);
  return `${base.slice(0, 90)}-${hash}`;
}

function parseTitleLine(rawText: string, fallbackVj?: string): {
  title: string;
  year?: string;
  vjName: string;
} {
  let working = sanitizeText(rawText);

  // Strip trailing date like "- Dec 03, 2026"
  working = working
    .replace(/\s*-\s*(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2},\s+\d{4}$/i, '')
    .trim();

  // Extract [VJ ...]
  let vjName = fallbackVj || '';
  const vjMatch = working.match(/\[([^\]]+)\]/);
  if (vjMatch) {
    vjName = sanitizeText(vjMatch[1]);
    working = working.replace(vjMatch[0], '').trim();
  }

  // Extract year "(2026)" or "- 2026"
  let year: string | undefined;
  const parenYear = working.match(/\((\b(?:19|20)\d{2}\b)\)/);
  if (parenYear) {
    year = parenYear[1];
    working = working.replace(parenYear[0], '').trim();
  } else {
    const dashYear = working.match(/\s+-\s+(\b(?:19|20)\d{2}\b)\b/);
    if (dashYear) {
      year = dashYear[1];
      working = working.replace(dashYear[0], '').trim();
    }
  }

  // Strip "- Season N" for series display title
  working = working.replace(/\s*-\s*Season\s+\d+\b/i, '').trim();
  working = working.replace(/[-\s]+$/, '').trim();

  return {
    title: working || 'Untitled',
    year,
    vjName: vjName || 'M2A Featured VJ',
  };
}

function registerVjName(name: string): string {
  const clean = sanitizeText(name) || 'M2A Featured VJ';
  const slug = slugify(clean) || 'featured-vj';
  state.vjNameBySlug.set(slug, clean);
  if (!state.vjs.has(slug)) {
    state.vjs.set(slug, {
      slug,
      name: clean,
      avatar: '',
      movieCount: 0,
      seriesCount: 0,
    });
  }
  return slug;
}

function extractMaxPage(html: string): number {
  const $ = cheerio.load(html);
  let maxPage = 1;
  $('a[href*="page="]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const m = href.match(/[?&]page=(\d+)/);
    if (m) {
      const p = Number(m[1]);
      if (Number.isFinite(p) && p > maxPage) {
        maxPage = p;
      }
    }
  });
  return maxPage;
}

function parseListingHtml(
  html: string,
  options?: {
    vjName?: string;
    genre?: string;
    orderBase?: number;
    pageNumber?: number;
  }
): { movies: MovieItem[]; series: SeriesItem[]; maxPage: number } {
  const $ = cheerio.load(html);
  const movies: MovieItem[] = [];
  const series: SeriesItem[] = [];
  const maxPage = extractMaxPage(html);

  const pageOffset = ((options?.pageNumber || 1) - 1) * 50;
  let mIdx = 0;
  let sIdx = 0;

  $('a[href*="moviedetails.php"]').each((_, el) => {
    const a = $(el);
    const href = a.attr('href') || '';
    const idMatch = href.match(/[?&]id=(\d+)/);
    if (!idMatch) return;
    const id = idMatch[1];

    const h4 = a.find('h4').first();
    let title = '';
    let year: string | undefined;
    let vjName = options?.vjName || '';

    if (h4.length > 0) {
      title = sanitizeText(h4.text());
      a.find('p').each((__, pEl) => {
        const pText = sanitizeText($(pEl).text());
        if (/^(19|20)\d{2}$/.test(pText)) {
          year = pText;
        } else if (pText.startsWith('[') && pText.endsWith(']')) {
          vjName = sanitizeText(pText.slice(1, -1));
        } else if (!vjName && /^(vj|dj|shao)/i.test(pText)) {
          vjName = pText;
        }
      });
    } else {
      const parsed = parseTitleLine(a.text(), options?.vjName);
      title = parsed.title;
      year = parsed.year;
      vjName = parsed.vjName;
    }

    if (!title) return;
    const vjSlug = registerVjName(vjName);
    const cleanVjName = state.vjNameBySlug.get(vjSlug) || vjName || 'M2A Featured VJ';
    const slug = makeMovieSlug(title, id);
    state.movieIdBySlug.set(slug, id);

    const inlinePoster = normalizeImageUrl(
      a.find('img').first().attr('src'),
      `movie:${slug}`
    );
    const cachedRaw = state.rawPosterUrlByKey.get(`movie:${slug}`);
    const poster =
      inlinePoster ||
      (cachedRaw ? registerMediaToken(cachedRaw) : apiUrl(`/api/poster/movie/${slug}`));

    if (options?.orderBase) {
      const score = options.orderBase - (pageOffset + mIdx);
      const prev = state.movieOrderScore.get(slug) || 0;
      if (score > prev) state.movieOrderScore.set(slug, score);
    } else if (!state.movieOrderScore.has(slug)) {
      state.movieOrderScore.set(slug, Number(id) || 0);
    }
    mIdx++;

    movies.push({
      slug,
      title,
      poster,
      vjName: cleanVjName,
      vjSlug,
      year,
      category: options?.genre,
    });
  });

  $('a[href*="seriesdetails.php"]').each((_, el) => {
    const a = $(el);
    const href = a.attr('href') || '';
    let rawTitle = '';
    let rawCategory = '';
    try {
      const u = new URL(href, UPSTREAM_ORIGIN);
      rawTitle = (u.searchParams.get('title') || '').trim();
      rawCategory = (u.searchParams.get('category') || '').trim();
    } catch {
      return;
    }
    if (!rawTitle) return;

    const parsed = parseTitleLine(a.text(), rawCategory || options?.vjName);
    const displayTitle = sanitizeText(rawTitle) || parsed.title;
    const vjName = sanitizeText(rawCategory) || parsed.vjName;
    const vjSlug = registerVjName(vjName);
    const cleanVjName = state.vjNameBySlug.get(vjSlug) || vjName;
    const slug = makeSeriesSlug(rawTitle, rawCategory);
    state.seriesParamsBySlug.set(slug, {
      title: rawTitle,
      category: rawCategory || cleanVjName,
    });

    const inlinePoster = normalizeImageUrl(
      a.find('img').first().attr('src'),
      `series:${slug}`
    );
    const cachedRaw = state.rawPosterUrlByKey.get(`series:${slug}`);
    const poster =
      inlinePoster ||
      (cachedRaw ? registerMediaToken(cachedRaw) : apiUrl(`/api/poster/series/${slug}`));

    if (options?.orderBase) {
      const score = options.orderBase - (pageOffset + sIdx);
      const prev = state.seriesOrderScore.get(slug) || 0;
      if (score > prev) state.seriesOrderScore.set(slug, score);
    }
    sIdx++;

    series.push({
      slug,
      title: displayTitle,
      poster,
      vjName: cleanVjName,
      vjSlug,
      genre: options?.genre,
    });
  });

  $('a[href*="categories.php"]').each((_, el) => {
    const href = $(el).attr('href') || '';
    try {
      const u = new URL(href, UPSTREAM_ORIGIN);
      const name = (u.searchParams.get('name') || '').trim();
      if (name) registerVjName(name);
    } catch {
      // Ignore
    }
  });

  $('a[href*="genres.php?genre="]').each((_, el) => {
    const href = $(el).attr('href') || '';
    try {
      const u = new URL(href, UPSTREAM_ORIGIN);
      const gName = (u.searchParams.get('genre') || '').trim();
      const gSlug = slugify(gName);
      if (gName && gSlug) {
        state.genreNameBySlug.set(gSlug, gName);
        if (!state.genres.includes(gSlug)) {
          state.genres.push(gSlug);
        }
      }
    } catch {
      // Ignore
    }
  });

  return { movies, series, maxPage };
}

function preferResolvedPoster(nextPoster: string, prevPoster?: string): string {
  const nextIsMedia = nextPoster.includes('/api/media/');
  const prevIsMedia = Boolean(prevPoster && prevPoster.includes('/api/media/'));
  if (nextIsMedia) return nextPoster;
  if (prevIsMedia && prevPoster) return prevPoster;
  return nextPoster || prevPoster || '';
}

function upsertMovie(movie: MovieItem) {
  const existing = state.movies.get(movie.slug);
  if (!existing) {
    state.movies.set(movie.slug, movie);
  } else {
    state.movies.set(movie.slug, {
      ...existing,
      ...movie,
      poster: preferResolvedPoster(movie.poster, existing.poster),
      year: movie.year || existing.year,
      synopsis: movie.synopsis || existing.synopsis,
      category: movie.category || existing.category,
    });
  }
}

function upsertSeries(item: SeriesItem) {
  const existing = state.series.get(item.slug);
  if (!existing) {
    state.series.set(item.slug, item);
  } else {
    state.series.set(item.slug, {
      ...existing,
      ...item,
      poster: preferResolvedPoster(item.poster, existing.poster),
      genre: item.genre || existing.genre,
      synopsis: item.synopsis || existing.synopsis,
      seasons: item.seasons || existing.seasons,
      firstEpisodeSlug: item.firstEpisodeSlug || existing.firstEpisodeSlug,
    });
  }
}

function recomputeVjStats() {
  const movieCounts = new Map<string, number>();
  const seriesCounts = new Map<string, number>();
  const vjAvatar = new Map<string, string>();

  for (const m of state.movies.values()) {
    movieCounts.set(m.vjSlug, (movieCounts.get(m.vjSlug) || 0) + 1);
    if (!vjAvatar.has(m.vjSlug) && m.poster.includes('/api/media/')) {
      vjAvatar.set(m.vjSlug, m.poster);
    }
  }
  for (const s of state.series.values()) {
    seriesCounts.set(s.vjSlug, (seriesCounts.get(s.vjSlug) || 0) + 1);
    if (!vjAvatar.has(s.vjSlug) && s.poster.includes('/api/media/')) {
      vjAvatar.set(s.vjSlug, s.poster);
    }
  }

  for (const [vSlug, vj] of state.vjs.entries()) {
    state.vjs.set(vSlug, {
      ...vj,
      avatar: vj.avatar || vjAvatar.get(vSlug) || '',
      movieCount: movieCounts.get(vSlug) || 0,
      seriesCount: seriesCounts.get(vSlug) || 0,
    });
  }
}

async function fetchMovieMeta(slug: string, id: string): Promise<Partial<MovieItem> | null> {
  const res = await fetchUpstream(`/moviedetails.php?id=${encodeURIComponent(id)}`);
  if (!res.ok) return null;
  const $ = cheerio.load(res.text);

  let title = '';
  let vjName = '';
  let genre = '';
  let year = '';
  let plot = '';

  $('.detail-item').each((_, el) => {
    const label = $(el).find('b').first().text().trim().toLowerCase();
    const cloned = $(el).clone();
    cloned.find('b').remove();
    const val = sanitizeText(cloned.text());
    if (!val) return;
    if (label.startsWith('title')) title = val;
    else if (label.startsWith('kali mu')) vjName = val;
    else if (label.startsWith('genre')) genre = val;
    else if (label.startsWith('release year')) year = val;
    else if (label.startsWith('plot')) plot = val;
  });

  const poster =
    normalizeImageUrl($('img[src*="posters/"]').first().attr('src'), `movie:${slug}`) ||
    normalizeImageUrl($('meta[property="og:image"]').attr('content'), `movie:${slug}`);

  const existing = state.movies.get(slug);
  const finalVjName = vjName || existing?.vjName || 'M2A Featured VJ';
  const finalVjSlug = registerVjName(finalVjName);

  const patch: Partial<MovieItem> = {
    title: title || existing?.title,
    poster: preferResolvedPoster(poster, existing?.poster),
    vjName: finalVjName,
    vjSlug: finalVjSlug,
    year: year || existing?.year,
    category: genre || existing?.category,
    synopsis: plot || existing?.synopsis,
  };

  if (existing) {
    upsertMovie({ ...existing, ...patch });
  }
  return patch;
}

async function fetchSeriesMeta(slug: string, lookup: SeriesLookupParams): Promise<
  | (Partial<SeriesItem> & {
      _seasonLinks?: Array<{ seasonNumber: number; label: string; href: string }>;
    })
  | null
> {
  const qs = new URLSearchParams({
    title: lookup.title,
    category: lookup.category,
  });
  const res = await fetchUpstream(`/seriesdetails.php?${qs.toString()}`);
  if (!res.ok) return null;

  const $ = cheerio.load(res.text);
  const poster =
    normalizeImageUrl($('img[src*="posters/"]').first().attr('src'), `series:${slug}`) ||
    normalizeImageUrl($('meta[property="og:image"]').attr('content'), `series:${slug}`);

  let plot = '';
  const bodyClone = $('body').clone();
  bodyClone.find('script, style, ins').remove();
  const plotMatch = bodyClone
    .text()
    .replace(/\s+/g, ' ')
    .match(/Plot:\s*(.+?)(?:Available Seasons|Season \d|$)/i);
  if (plotMatch) {
    plot = sanitizeText(plotMatch[1]);
  }
  if (!plot) {
    const twDesc = sanitizeText($('meta[name="twitter:description"]').attr('content'));
    if (twDesc) {
      plot = twDesc.replace(/\s*-\s*[^-]+-\s*M2A FIRIMU$/i, '').trim();
    }
  }

  const seasonLinks: Array<{ seasonNumber: number; label: string; href: string }> = [];
  $('a[href*="episodes.php"]').each((_, el) => {
    const a = $(el);
    const href = a.attr('href') || '';
    const sMatch = href.match(/[?&]season=(\d+)/i);
    const seasonNumber = sMatch ? Number(sMatch[1]) : seasonLinks.length + 1;
    seasonLinks.push({
      seasonNumber,
      label: `Season ${seasonNumber}`,
      href,
    });
  });

  const existing = state.series.get(slug);
  const patch: Partial<SeriesItem> = {
    poster: preferResolvedPoster(poster, existing?.poster),
    synopsis: plot || existing?.synopsis,
  };

  if (existing) {
    upsertSeries({ ...existing, ...patch });
  }
  return { ...patch, _seasonLinks: seasonLinks };
}

export async function resolvePosterRawUrl(
  kind: 'movie' | 'series',
  slug: string
): Promise<string | null> {
  if (!isValidSlug(slug)) return null;
  const cacheKey = `${kind}:${slug}`;
  const cached = state.rawPosterUrlByKey.get(cacheKey);
  if (cached) return cached;

  const pending = state.posterFetchPending.get(cacheKey);
  if (pending) return pending;

  const task = withPosterSlot(async () => {
    try {
      if (kind === 'movie') {
        let id = state.movieIdBySlug.get(slug);
        if (!id) {
          const tail = slug.match(/-(\d+)$/);
          if (tail) id = tail[1];
        }
        if (!id) return null;
        await fetchMovieMeta(slug, id);
      } else {
        const lookup = state.seriesParamsBySlug.get(slug);
        if (!lookup) return null;
        await fetchSeriesMeta(slug, lookup);
      }
      return state.rawPosterUrlByKey.get(cacheKey) || null;
    } finally {
      state.posterFetchPending.delete(cacheKey);
    }
  });

  state.posterFetchPending.set(cacheKey, task);
  return task;
}

function isSupportedStreamHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === 'movviez.com' ||
    host.endsWith('.movviez.com') ||
    host.endsWith('.b-cdn.net') ||
    host.endsWith('.r2.dev') ||
    host.endsWith('.cloudfront.net')
  );
}

function extractPlayerSources(html: string, pageUrl: string): VideoSource[] {
  const $ = cheerio.load(html);
  const sources: VideoSource[] = [];
  const seenUrls = new Set<string>();

  const cleanCandidate = (value: string): string =>
    value
      .trim()
      .replace(/&amp;/gi, '&')
      .replace(/\\\//g, '/')
      .replace(/\\u0026/gi, '&')
      .replace(/^['"`]+|['"`;,]+$/g, '');

  const addSource = (rawSrc: string, typeHint?: string) => {
    const candidate = cleanCandidate(rawSrc);
    if (!candidate || /^(?:blob:|data:|javascript:)/i.test(candidate)) return;

    let parsed: URL;
    try {
      parsed = new URL(candidate, pageUrl);
    } catch {
      return;
    }
    if (!['https:', 'http:'].includes(parsed.protocol)) return;
    if (!isSupportedStreamHost(parsed.hostname)) return;

    const absoluteUrl = parsed.toString();
    if (seenUrls.has(absoluteUrl)) return;
    seenUrls.add(absoluteUrl);

    const qMatch = absoluteUrl.match(/(2160|1440|1080|720|480|360)p/i);
    const sizeNum = qMatch ? Number(qMatch[1]) : 720;
    const isHls =
      /\.m3u8(?:$|[?#])/i.test(absoluteUrl) ||
      /mpegurl/i.test(typeHint || '');
    // DASH manifests are omitted until a DASH-capable player is installed.
    if (/\.mpd(?:$|[?#])/i.test(absoluteUrl) || /dash\+xml/i.test(typeHint || '')) return;

    sources.push({
      url: registerVideoToken(absoluteUrl),
      quality: qMatch ? `${qMatch[1]}p` : isHls ? 'HLS' : 'HD',
      size: sizeNum,
      type: typeHint || (isHls ? 'application/vnd.apple.mpegurl' : 'video/mp4'),
    });
  };

  // Standard HTML5 sources, including lazy-loaded source attributes.
  $('video, source').each((_, el) => {
    const node = $(el);
    for (const attr of ['src', 'data-src', 'data-file', 'data-video', 'data-url']) {
      const value = node.attr(attr);
      if (value) addSource(value, node.attr('type'));
    }
  });

  // Some upstream player pages put the actual file in a JavaScript config object.
  const scriptText = $('script').map((_, el) => $(el).html() || '').get().join('\n');
  const combined = `${html}\n${scriptText}`;
  const configPatterns = [
    /(?:file|src|source|url|hls|mp4|videoUrl|video_url)\s*[:=]\s*["']([^"']+)["']/gi,
    /["'](?:file|src|source|url|hls|mp4|videoUrl|video_url)["']\s*:\s*["']([^"']+)["']/gi,
  ];
  for (const pattern of configPatterns) {
    for (const match of combined.matchAll(pattern)) addSource(match[1]);
  }

  // Fallback for URLs embedded in inline scripts or escaped player configuration.
  const urlPattern =
    /(?:https?:\/\/[^"'\s<>\\]+|\/(?:secure\.php|[^"'\s<>\\]+\.(?:mp4|m3u8)))(?:\?[^"'\s<>\\]*)?/gi;
  for (const match of combined.matchAll(urlPattern)) addSource(match[0]);

  return sources.sort((a, b) => b.size - a.size);
}

async function fetchPlayerSources(id: string): Promise<VideoSource[]> {
  const res = await fetchUpstream(`/player.php?id=${encodeURIComponent(id)}`, {
    referer: `${UPSTREAM_ORIGIN}/download.php?id=${encodeURIComponent(id)}`,
  });
  if (!res.ok) return [];
  return extractPlayerSources(res.text, `${UPSTREAM_ORIGIN}/player.php?id=${encodeURIComponent(id)}`);
}

/**
 * Sync latest updates (homepage, all VJs, newest pages of movies & series)
 * Called at startup, every 2 minutes in background, and whenever stale (>90s) on incoming requests.
 */
export async function syncLatestUpdates(): Promise<void> {
  if (state.latestSyncPromise) {
    return state.latestSyncPromise;
  }

  state.latestSyncPromise = (async () => {
    try {
      const orderBase = Date.now() * 1000;
      const [homeRes, vjsRes, m1Res, m2Res, s1Res, s2Res, genresRes] = await Promise.all([
        fetchUpstream('/'),
        fetchUpstream('/allvjs.php'),
        fetchUpstream('/movies.php?sort=new&page=1'),
        fetchUpstream('/movies.php?sort=new&page=2'),
        fetchUpstream('/series.php?sort=new&page=1'),
        fetchUpstream('/series.php?sort=new&page=2'),
        fetchUpstream('/genres.php'),
      ]);

      for (const [pageNumber, r] of [
        [1, homeRes],
        [1, vjsRes],
        [1, m1Res],
        [2, m2Res],
        [1, s1Res],
        [2, s2Res],
        [1, genresRes],
      ] as const) {
        if (!r.ok) continue;
        const parsed = parseListingHtml(r.text, { orderBase, pageNumber });
        parsed.movies.forEach(upsertMovie);
        parsed.series.forEach(upsertSeries);
      }

      // Eagerly resolve posters for newest 12 series so home & series top row load instantaneously
      const topSeries = getSortedSeries().slice(0, 12);
      await Promise.all(
        topSeries
          .filter((s) => !s.poster.includes('/api/media/'))
          .map((s) => resolvePosterRawUrl('series', s.slug))
      );

      recomputeVjStats();
      state.lastLatestSyncAt = Date.now();
    } finally {
      state.latestSyncPromise = null;
    }
  })();

  return state.latestSyncPromise;
}

/**
 * Crawl ALL pages of movies.php and series.php?sort=new in gentle parallel batches
 * so the entire upstream catalog is indexed and stays refreshed every 30 minutes.
 */
/**
 * Incremental full catalogue crawl. A Cloudflare Cron invocation processes a
 * bounded number of pages and persists its cursors in KV, so a 3,600+ item
 * catalogue can be indexed across many scheduled invocations without relying
 * on one long-running Worker execution or in-memory timers.
 */
export async function crawlAllPagesInBackground(force = false): Promise<void> {
  if (state.fullCrawlPromise) return state.fullCrawlPromise;
  const now = Date.now();
  const hasPendingCrawl =
    state.fullCrawlMoviePage > 0 || state.fullCrawlSeriesPage > 0;

  if (
    !force &&
    !hasPendingCrawl &&
    state.lastFullCrawlAt > 0 &&
    now - state.lastFullCrawlAt < FULL_CRAWL_INTERVAL_MS
  ) {
    return;
  }

  state.fullCrawlPromise = (async () => {
    state.isCrawlingFull = true;
    try {
      if (force) {
        state.fullCrawlMoviePage = 0;
        state.fullCrawlSeriesPage = 0;
        state.fullCrawlMovieMaxPage = 0;
        state.fullCrawlSeriesMaxPage = 0;
      }

      // Bootstrap each listing once and persist the discovered last page.
      if (state.fullCrawlMoviePage === 0) state.fullCrawlMoviePage = 1;
      if (state.fullCrawlSeriesPage === 0) state.fullCrawlSeriesPage = 1;

      if (state.fullCrawlMoviePage === 1) {
        const res = await fetchUpstream('/movies.php?sort=new&page=1');
        if (res.ok) {
          const parsed = parseListingHtml(res.text, {
            orderBase: Date.now() * 1000,
            pageNumber: 1,
          });
          parsed.movies.forEach(upsertMovie);
          state.fullCrawlMovieMaxPage = Math.min(Math.max(parsed.maxPage, 1), 1000);
          state.fullCrawlMoviePage = 2;
        }
      }

      if (state.fullCrawlSeriesPage === 1) {
        const res = await fetchUpstream('/series.php?sort=new&page=1');
        if (res.ok) {
          const parsed = parseListingHtml(res.text, {
            orderBase: Date.now() * 1000,
            pageNumber: 1,
          });
          parsed.series.forEach(upsertSeries);
          state.fullCrawlSeriesMaxPage = Math.min(Math.max(parsed.maxPage, 1), 500);
          state.fullCrawlSeriesPage = 2;
        }
      }

      const PAGE_BATCH_SIZE = 6;
      const MAX_PAGES_PER_RUN = 12;

      const crawlBatch = async (
        kind: 'movies' | 'series',
      ): Promise<void> => {
        const isMovies = kind === 'movies';
        let page = isMovies ? state.fullCrawlMoviePage : state.fullCrawlSeriesPage;
        const maxPage = isMovies ? state.fullCrawlMovieMaxPage : state.fullCrawlSeriesMaxPage;
        if (page < 2 || maxPage < 2 || page > maxPage) return;

        const stopAt = Math.min(maxPage, page + MAX_PAGES_PER_RUN - 1);
        let firstFailedPage = 0;
        for (let batchStart = page; batchStart <= stopAt; batchStart += PAGE_BATCH_SIZE) {
          const batchEnd = Math.min(stopAt, batchStart + PAGE_BATCH_SIZE - 1);
          const results = await Promise.all(
            Array.from({ length: batchEnd - batchStart + 1 }, (_, i) => batchStart + i)
              .map(async (pageNumber) => {
                const res = await fetchUpstream(
                  `/${kind}.php?sort=new&page=${pageNumber}`,
                );
                if (!res.ok) return { pageNumber, ok: false as const };
                const parsed = parseListingHtml(res.text, {
                  orderBase: Date.now() * 1000,
                  pageNumber,
                });
                if (isMovies) parsed.movies.forEach(upsertMovie);
                else parsed.series.forEach(upsertSeries);
                return { pageNumber, ok: true as const };
              }),
          );

          const failed = results.filter((result) => !result.ok).map((result) => result.pageNumber);
          if (failed.length) {
            firstFailedPage = Math.min(...failed);
            break;
          }
        }

        const nextPage = firstFailedPage || stopAt + 1;
        if (isMovies) state.fullCrawlMoviePage = nextPage;
        else state.fullCrawlSeriesPage = nextPage;
      };

      // Bound both page groups per invocation; Cron continues from the saved cursors.
      await crawlBatch('series');
      await crawlBatch('movies');

      recomputeVjStats();

      const moviesDone =
        state.fullCrawlMovieMaxPage > 0 &&
        state.fullCrawlMoviePage > state.fullCrawlMovieMaxPage;
      const seriesDone =
        state.fullCrawlSeriesMaxPage > 0 &&
        state.fullCrawlSeriesPage > state.fullCrawlSeriesMaxPage;

      if (moviesDone && seriesDone) {
        state.lastFullCrawlAt = Date.now();
        state.fullCrawlMoviePage = 0;
        state.fullCrawlSeriesPage = 0;
        state.fullCrawlMovieMaxPage = 0;
        state.fullCrawlSeriesMaxPage = 0;
      }
    } finally {
      state.isCrawlingFull = false;
      state.fullCrawlPromise = null;
    }
  })();

  return state.fullCrawlPromise;
}

/** Small status payload used by the public health endpoint while debugging sync. */
export function getCatalogStatus() {
  return {
    moviesCount: state.movies.size,
    seriesCount: state.series.size,
    vjsCount: state.vjs.size,
    lastLatestSyncAt: state.lastLatestSyncAt,
    lastFullCrawlAt: state.lastFullCrawlAt,
    fullCrawlMoviePage: state.fullCrawlMoviePage,
    fullCrawlMovieMaxPage: state.fullCrawlMovieMaxPage,
    fullCrawlSeriesPage: state.fullCrawlSeriesPage,
    fullCrawlSeriesMaxPage: state.fullCrawlSeriesMaxPage,
    crawling: state.isCrawlingFull,
  };
}

export function startCatalogSyncLoop(): void {
  if (state.syncLoopStarted) return;
  state.syncLoopStarted = true;

  // Initial warm + full background index crawl
  syncLatestUpdates()
    .then(() => {
      crawlAllPagesInBackground(true).catch(() => undefined);
    })
    .catch(() => undefined);

  // Pull new updates every 2 minutes
  const latestTimer = setInterval(() => {
    syncLatestUpdates().catch(() => undefined);
  }, LATEST_SYNC_INTERVAL_MS);
  latestTimer.unref?.();

  // Re-index full catalog every 30 minutes
  const fullTimer = setInterval(() => {
    crawlAllPagesInBackground(true).catch(() => undefined);
  }, FULL_CRAWL_INTERVAL_MS);
  fullTimer.unref?.();
}

export async function ensureWarmCatalog(): Promise<void> {
  if (state.movies.size === 0 || state.series.size === 0) {
    await syncLatestUpdates();
    if (!state.fullCrawlPromise && state.lastFullCrawlAt === 0) {
      crawlAllPagesInBackground().catch(() => undefined);
    }
    return;
  }

  // If incoming request sees latest sync is >90s old, refresh latest pages immediately
  if (Date.now() - state.lastLatestSyncAt > LATEST_STALE_ON_REQUEST_MS) {
    await syncLatestUpdates();
  }
}

function getSortedMovies(sort: string = 'new'): MovieItem[] {
  const items = [...state.movies.values()];
  if (sort === 'az') {
    return items.sort((a, b) => a.title.localeCompare(b.title));
  }
  return items.sort(
    (a, b) => (state.movieOrderScore.get(b.slug) || 0) - (state.movieOrderScore.get(a.slug) || 0)
  );
}

function getSortedSeries(sort: string = 'new'): SeriesItem[] {
  const items = [...state.series.values()];
  if (sort === 'az') {
    return items.sort((a, b) => a.title.localeCompare(b.title));
  }
  return items.sort(
    (a, b) => (state.seriesOrderScore.get(b.slug) || 0) - (state.seriesOrderScore.get(a.slug) || 0)
  );
}

export async function getHomeCatalog(): Promise<HomeCatalogData> {
  await ensureWarmCatalog();
  const allMovies = getSortedMovies('new');
  const allSeries = getSortedSeries('new');
  const allVjs = [...state.vjs.values()].sort(
    (a, b) => b.movieCount + b.seriesCount - (a.movieCount + a.seriesCount)
  );

  return {
    featured: allMovies.slice(0, 8),
    trendingMovies: allMovies.slice(0, 16),
    latestMovies: allMovies.slice(0, 16),
    featuredSeries: allSeries.slice(0, 12),
    topVjs: allVjs.slice(0, 12),
    requiresAuth: false,
    stats: {
      moviesCount: allMovies.length,
      seriesCount: allSeries.length,
      vjsCount: allVjs.length,
    },
  };
}

export async function getMoviesCatalog(params: {
  q?: string;
  vj?: string;
  year?: string;
  sort?: string;
  page?: number;
  limit?: number;
}): Promise<{
  movies: MovieItem[];
  vjs: VjItem[];
  years: string[];
  total: number;
  page: number;
  totalPages: number;
  syncing: boolean;
  requiresAuth?: boolean;
}> {
  await ensureWarmCatalog();

  if (params.vj && isValidSlug(params.vj)) {
    const vjName = state.vjNameBySlug.get(params.vj);
    if (vjName) {
      const res = await fetchUpstream(`/categories.php?name=${encodeURIComponent(vjName)}`);
      if (res.ok) {
        const parsed = parseListingHtml(res.text, {
          vjName,
          orderBase: Date.now() * 1000,
          pageNumber: 1,
        });
        parsed.movies.forEach(upsertMovie);
        parsed.series.forEach(upsertSeries);
      }
    }
  }

  let items = getSortedMovies(params.sort === 'az' ? 'az' : 'new');
  if (params.vj && isValidSlug(params.vj)) {
    items = items.filter((m) => m.vjSlug === params.vj);
  }
  if (params.year && /^\d{4}$/.test(params.year)) {
    items = items.filter((m) => m.year === params.year);
  }
  if (params.q && params.q.trim()) {
    const query = params.q.trim().toLowerCase();
    items = items.filter(
      (m) =>
        m.title.toLowerCase().includes(query) ||
        m.vjName.toLowerCase().includes(query)
    );
  }

  const years = [...new Set(items.map((m) => m.year).filter((y): y is string => Boolean(y)))].sort(
    (a, b) => Number(b) - Number(a)
  );

  const limit = Math.min(Math.max(Number(params.limit) || 36, 1), 5000);
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(Math.max(Number(params.page) || 1, 1), totalPages);
  const start = (page - 1) * limit;
  const pagedMovies = items.slice(start, start + limit);

  return {
    movies: pagedMovies,
    vjs: [...state.vjs.values()].sort((a, b) => a.name.localeCompare(b.name)),
    years,
    total,
    page,
    totalPages,
    syncing: state.isCrawlingFull,
    requiresAuth: false,
  };
}

export async function getVjsCatalog(): Promise<{ vjs: VjItem[]; requiresAuth?: boolean }> {
  await ensureWarmCatalog();
  return {
    vjs: [...state.vjs.values()].sort(
      (a, b) => b.movieCount + b.seriesCount - (a.movieCount + a.seriesCount)
    ),
    requiresAuth: false,
  };
}

export async function fetchVjCatalog(slug: string): Promise<VjItem | null> {
  if (!isValidSlug(slug)) return null;
  await ensureWarmCatalog();

  const vjName = state.vjNameBySlug.get(slug);
  if (!vjName) return null;

  const first = await fetchUpstream(`/categories.php?name=${encodeURIComponent(vjName)}&page=1`);
  if (first.ok) {
    const parsed = parseListingHtml(first.text, {
      vjName,
      orderBase: Date.now() * 1000,
      pageNumber: 1,
    });
    parsed.movies.forEach(upsertMovie);
    parsed.series.forEach(upsertSeries);

    // Follow all category pages advertised by the upstream pagination.
    const maxPage = Math.min(Math.max(parsed.maxPage, 1), 500);
    const PAGE_BATCH_SIZE = 6;
    for (let start = 2; start <= maxPage; start += PAGE_BATCH_SIZE) {
      const end = Math.min(maxPage, start + PAGE_BATCH_SIZE - 1);
      const pages = await Promise.all(
        Array.from({ length: end - start + 1 }, (_, index) => start + index)
          .map(async (pageNumber) => ({
            pageNumber,
            response: await fetchUpstream(
              `/categories.php?name=${encodeURIComponent(vjName)}&page=${pageNumber}`
            ),
          }))
      );
      for (const { pageNumber, response } of pages) {
        if (!response.ok) continue;
        const pageData = parseListingHtml(response.text, {
          vjName,
          orderBase: Date.now() * 1000,
          pageNumber,
        });
        pageData.movies.forEach(upsertMovie);
        pageData.series.forEach(upsertSeries);
      }
    }
  }

  recomputeVjStats();
  return state.vjs.get(slug) || null;
}

export async function getSeriesCatalog(params: {
  q?: string;
  vj?: string;
  genre?: string;
  sort?: string;
  page?: number;
  limit?: number;
}): Promise<{
  series: SeriesItem[];
  vjs: VjItem[];
  genres: string[];
  total: number;
  page: number;
  totalPages: number;
  syncing: boolean;
  requiresAuth?: boolean;
}> {
  await ensureWarmCatalog();

  if (params.vj && isValidSlug(params.vj)) {
    const vjName = state.vjNameBySlug.get(params.vj);
    if (vjName) {
      const res = await fetchUpstream(`/categories.php?name=${encodeURIComponent(vjName)}`);
      if (res.ok) {
        const parsed = parseListingHtml(res.text, {
          vjName,
          orderBase: Date.now() * 1000,
          pageNumber: 1,
        });
        parsed.series.forEach(upsertSeries);
      }
    }
  }

  if (params.genre) {
    const gSlug = slugify(params.genre);
    const gName = state.genreNameBySlug.get(gSlug) || params.genre;
    const res = await fetchUpstream(`/genres.php?genre=${encodeURIComponent(gName)}`);
    if (res.ok) {
      const parsed = parseListingHtml(res.text, {
        genre: gSlug,
        orderBase: Date.now() * 1000,
        pageNumber: 1,
      });
      parsed.series.forEach(upsertSeries);
      parsed.movies.forEach(upsertMovie);
    }
  }

  let items = getSortedSeries(params.sort === 'az' ? 'az' : 'new');
  if (params.vj && isValidSlug(params.vj)) {
    items = items.filter((s) => s.vjSlug === params.vj);
  }
  if (params.genre) {
    const gLower = slugify(params.genre);
    items = items.filter((s) => slugify(s.genre || '') === gLower);
  }
  if (params.q && params.q.trim()) {
    const query = params.q.trim().toLowerCase();
    items = items.filter(
      (s) =>
        s.title.toLowerCase().includes(query) ||
        s.vjName.toLowerCase().includes(query)
    );
  }

  const limit = Math.min(Math.max(Number(params.limit) || 36, 1), 5000);
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(Math.max(Number(params.page) || 1, 1), totalPages);
  const start = (page - 1) * limit;
  const pagedSeries = items.slice(start, start + limit);

  return {
    series: pagedSeries,
    vjs: [...state.vjs.values()].sort((a, b) => a.name.localeCompare(b.name)),
    genres: state.genres,
    total,
    page,
    totalPages,
    syncing: state.isCrawlingFull,
    requiresAuth: false,
  };
}

export async function getMovieDetail(slug: string): Promise<{
  movie: MovieItem;
  moreByVj: MovieItem[];
  related: MovieItem[];
} | null> {
  if (!isValidSlug(slug)) return null;
  await ensureWarmCatalog();

  let id = state.movieIdBySlug.get(slug);
  if (!id) {
    const tail = slug.match(/-(\d+)$/);
    if (tail) id = tail[1];
  }
  if (!id) return null;

  let movie = state.movies.get(slug);
  if (!movie) {
    movie = {
      slug,
      title: slug.replace(/-\d+$/, '').replace(/-/g, ' '),
      poster: apiUrl(`/api/poster/movie/${slug}`),
      vjName: 'M2A Featured VJ',
      vjSlug: 'featured-vj',
    };
    state.movies.set(slug, movie);
  }

  const cached = state.movieSources.get(slug);
  const needSources = !cached || Date.now() > cached.expiresAt;
  const needMeta = !movie.synopsis || !movie.poster.includes('/api/media/');

  const [metaPatch, freshSources] = await Promise.all([
    needMeta ? fetchMovieMeta(slug, id) : Promise.resolve(null),
    needSources ? fetchPlayerSources(id) : Promise.resolve(cached!.sources),
  ]);

  if (needSources && freshSources.length > 0) {
    state.movieSources.set(slug, {
      sources: freshSources,
      expiresAt: Date.now() + STREAM_CACHE_TTL_MS,
    });
  }

  movie = state.movies.get(slug) || { ...movie, ...(metaPatch || {}) };

  const allMovies = getSortedMovies('new').filter((m) => m.slug !== slug);
  const moreByVj = movie.vjSlug
    ? allMovies.filter((m) => m.vjSlug === movie!.vjSlug).slice(0, 6)
    : [];
  const related = allMovies.filter((m) => m.vjSlug !== movie!.vjSlug).slice(0, 6);

  return {
    movie: {
      ...movie,
      synopsis:
        movie.synopsis ||
        `${movie.title} is featured on M2A FIRIMU, presented by ${movie.vjName}.`,
      sources: freshSources,
    },
    moreByVj,
    related,
  };
}

async function fetchSeasonEpisodes(
  series: SeriesItem,
  season: { seasonNumber: number; label: string; href: string },
): Promise<EpisodeItem[]> {
  let seasonUrl: URL;
  try {
    seasonUrl = new URL(season.href, UPSTREAM_ORIGIN);
  } catch {
    return [];
  }
  seasonUrl.searchParams.set('sort', 'old');
  seasonUrl.searchParams.set('page', '1');
  const first = await fetchUpstream(`${seasonUrl.pathname}${seasonUrl.search}`);
  if (!first.ok) return [];

  const collectPage = (html: string, pageNumber: number): EpisodeItem[] => {
    const $ = cheerio.load(html);
    const episodes: EpisodeItem[] = [];
    $('a[href*="gotodown.php"]').each((idx, el) => {
      const a = $(el);
      const href = a.attr('href') || '';
      const idMatch = href.match(/[?&]id=(\d+)/);
      if (!idMatch) return;
      const epId = idMatch[1];
      const rawEpText = sanitizeText(a.text());
      const epNumMatch = rawEpText.match(/Episode\s+(\d+)/i);
      const epNum = epNumMatch ? Number(epNumMatch[1]) : (pageNumber - 1) * 50 + idx + 1;
      const epTitle = epNumMatch ? `Episode ${epNum}` : rawEpText || `Episode ${epNum}`;
      const epSlug = `${series.slug}-s${season.seasonNumber}e${epNum}-${epId}`;
      const episode: EpisodeItem = state.episodes.get(epSlug) || {
        id: epId,
        slug: epSlug,
        title: epTitle,
        seasonNumber: season.seasonNumber,
        episodeNumber: epNum,
        thumbnail: series.poster,
        seriesSlug: series.slug,
        seriesTitle: series.title,
        vjName: series.vjName,
        vjSlug: series.vjSlug,
      };
      state.episodeIdBySlug.set(epSlug, epId);
      state.episodes.set(epSlug, episode);
      episodes.push(episode);
    });
    return episodes;
  };

  const allEpisodes = new Map<string, EpisodeItem>();
  collectPage(first.text, 1).forEach((episode) => allEpisodes.set(episode.id, episode));
  const maxPage = Math.min(Math.max(extractMaxPage(first.text), 1), 500);
  const PAGE_BATCH_SIZE = 6;
  for (let start = 2; start <= maxPage; start += PAGE_BATCH_SIZE) {
    const end = Math.min(maxPage, start + PAGE_BATCH_SIZE - 1);
    const pages = await Promise.all(
      Array.from({ length: end - start + 1 }, (_, index) => start + index)
        .map(async (pageNumber) => {
          const pageUrl = new URL(seasonUrl.toString());
          pageUrl.searchParams.set('page', String(pageNumber));
          return {
            pageNumber,
            response: await fetchUpstream(`${pageUrl.pathname}${pageUrl.search}`),
          };
        })
    );
    for (const { pageNumber, response } of pages) {
      if (!response.ok) continue;
      collectPage(response.text, pageNumber).forEach((episode) =>
        allEpisodes.set(episode.id, episode)
      );
    }
  }
  return [...allEpisodes.values()].sort((a, b) => a.episodeNumber - b.episodeNumber);
}

export async function getSeriesDetail(slug: string): Promise<{
  series: SeriesItem;
  relatedSeries: SeriesItem[];
} | null> {
  if (!isValidSlug(slug)) return null;
  await ensureWarmCatalog();

  let existing = state.series.get(slug);
  const lookup = state.seriesParamsBySlug.get(slug);
  if (!existing || !lookup) return null;

  if (!existing.seasons || existing.seasons.length === 0 || !existing.poster.includes('/api/media/')) {
    const meta = await fetchSeriesMeta(slug, lookup);
    existing = state.series.get(slug) || existing;

    const seasonLinks = meta?._seasonLinks || [];
    if (seasonLinks.length > 0) {
      const seasons: SeasonGroup[] = await Promise.all(
        seasonLinks.map(async (season) => ({
          seasonNumber: season.seasonNumber,
          label: season.label,
          episodes: await fetchSeasonEpisodes(existing!, season),
        }))
      );

      seasons.sort((a, b) => a.seasonNumber - b.seasonNumber);
      const firstEp = seasons.flatMap((s) => s.episodes)[0]?.slug;
      existing = {
        ...existing,
        seasons,
        firstEpisodeSlug: firstEp,
        synopsis:
          existing.synopsis ||
          `${existing.title} is featured on M2A FIRIMU, presented by ${existing.vjName}.`,
      };
      upsertSeries(existing);
    }
  }

  const relatedSeries = getSortedSeries('new')
    .filter((s) => s.slug !== slug)
    .slice(0, 6);

  return { series: existing, relatedSeries };
}

export async function getEpisodeDetail(slug: string): Promise<{
  episode: EpisodeItem;
  series: SeriesItem;
  streams: StreamOption[];
  sources: VideoSource[];
  prevEpisode: EpisodeItem | null;
  nextEpisode: EpisodeItem | null;
} | null> {
  if (!isValidSlug(slug)) return null;
  await ensureWarmCatalog();

  let ep = state.episodes.get(slug);
  let epId = state.episodeIdBySlug.get(slug);

  if (!ep) {
    const match = slug.match(/^(.+)-s(\d+)e(\d+)-(\d+)$/i);
    if (!match) return null;
    const [, parentSeriesSlug, , , parsedId] = match;
    epId = parsedId;
    await getSeriesDetail(parentSeriesSlug);
    ep = state.episodes.get(slug);
    if (!ep) return null;
  }

  if (!epId) epId = ep.id;

  const seriesData = await getSeriesDetail(ep.seriesSlug);
  if (!seriesData) return null;

  const flatEpisodes = (seriesData.series.seasons || []).flatMap((s) => s.episodes);
  const idx = flatEpisodes.findIndex((item) => item.slug === slug);
  const prevEpisode = idx > 0 ? flatEpisodes[idx - 1] : null;
  const nextEpisode = idx >= 0 && idx < flatEpisodes.length - 1 ? flatEpisodes[idx + 1] : null;

  const cached = state.episodeSources.get(slug);
  let sources: VideoSource[];
  if (cached && Date.now() <= cached.expiresAt) {
    sources = cached.sources;
  } else {
    sources = await fetchPlayerSources(epId);
    if (sources.length > 0) {
      state.episodeSources.set(slug, {
        sources,
        expiresAt: Date.now() + STREAM_CACHE_TTL_MS,
      });
    }
  }

  return {
    episode: ep,
    series: seriesData.series,
    streams: [],
    sources,
    prevEpisode,
    nextEpisode,
  };
}

export async function searchAll(query: string): Promise<{
  movies: MovieItem[];
  series: SeriesItem[];
  vjs: VjItem[];
  requiresAuth?: boolean;
}> {
  await ensureWarmCatalog();
  const q = query.trim().slice(0, 100);
  if (!q) {
    return { movies: [], series: [], vjs: [], requiresAuth: false };
  }

  const res = await fetchUpstream(`/search_ajax.php?q=${encodeURIComponent(q)}`);
  if (res.ok) {
    const parsed = parseListingHtml(res.text, {
      orderBase: Date.now() * 1000,
      pageNumber: 1,
    });
    parsed.movies.forEach(upsertMovie);
    parsed.series.forEach(upsertSeries);
  }

  const qLower = q.toLowerCase();
  const movies = getSortedMovies('new')
    .filter(
      (m) =>
        m.title.toLowerCase().includes(qLower) ||
        m.vjName.toLowerCase().includes(qLower)
    )
    .slice(0, 60);

  const series = getSortedSeries('new')
    .filter(
      (s) =>
        s.title.toLowerCase().includes(qLower) ||
        s.vjName.toLowerCase().includes(qLower)
    )
    .slice(0, 60);

  const vjs = [...state.vjs.values()].filter((v) =>
    v.name.toLowerCase().includes(qLower)
  );

  return {
    movies,
    series,
    vjs,
    requiresAuth: false,
  };
}
