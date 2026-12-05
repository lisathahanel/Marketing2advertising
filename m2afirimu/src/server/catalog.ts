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
import {
  GOLOMU_ORIGIN,
  IZENGAD_ORIGIN,
  NETOWATCH_COLLECTION_GENRE_LABEL,
  NETOWATCH_SERIES_COLLECTIONS,
  VEXVJ_ORIGIN,
  buildVjDirectoryEntry,
  decodeOpaqueUrl,
  decodeShowSlug,
  encodeOpaqueUrl,
  extractPlayerSourcesCore,
  extractTitleAndVj,
  fetchNetoWatchCollection,
  fetchUpstreamHtml,
  isSupportedShowHost,
  isValidSlug,
  makeIzengadMovieSlug,
  makeShowSlug,
  normalizeVjName,
  parseIzengadListingHtml,
  parseIzengadMovieDetailHtml,
  parseIzengadMovieSlug,
  parseShowDetailHtml,
  parseShowEpisodeSlug,
  parseShowSeasonEpisodesHtml,
  sanitizeText,
  slugify,
  toAbsUpstreamImage,
} from '../shared/catalogCore.ts';
import { prewarmVideoStream } from './streamWarmCache.ts';

export { isValidSlug };

const LATEST_SYNC_INTERVAL_MS = 60 * 1000;
const LATEST_STALE_ON_REQUEST_MS = 45 * 1000;
const FULL_CRAWL_INTERVAL_MS = 15 * 60 * 1000;
const STREAM_CACHE_TTL_MS = 30 * 60 * 1000;

function getTokenSecret(): string | undefined {
  return typeof process !== 'undefined' ? process.env.TOKEN_SECRET : undefined;
}

export function resolveMediaToken(token: string): string | null {
  return decodeOpaqueUrl(token, getTokenSecret());
}

export function resolveVideoToken(token: string): string | null {
  return decodeOpaqueUrl(token, getTokenSecret());
}

export function registerVideoToken(rawUrl: string): string {
  return `/api/video/${encodeOpaqueUrl(rawUrl, getTokenSecret())}`;
}

export function registerMediaToken(rawUrl: string): string {
  return `/api/media/${encodeOpaqueUrl(rawUrl, getTokenSecret())}`;
}

interface CachedSources {
  sources: VideoSource[];
  expiresAt: number;
}

interface CatalogState {
  movies: Map<string, MovieItem>;
  series: Map<string, SeriesItem>;
  vjs: Map<string, VjItem>;
  vjNameBySlug: Map<string, string>;
  vjCollectionBySlug: Map<string, { path: string; vjName: string }>;
  allCollectionLinks: Map<string, { path: string; title: string; isVj: boolean; vjName?: string }>;
  genreNameBySlug: Map<string, string>;
  genres: string[];
  episodes: Map<string, EpisodeItem>;
  rawPosterUrlByKey: Map<string, string>;
  posterFetchPending: Map<string, Promise<string | null>>;
  movieOrderScore: Map<string, number>;
  seriesOrderScore: Map<string, number>;
  movieSources: Map<string, CachedSources>;
  episodeSources: Map<string, CachedSources>;
  movieMetaLoaded: Set<string>;
  lastLatestSyncAt: number;
  lastFullCrawlAt: number;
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
  vjCollectionBySlug: new Map(),
  allCollectionLinks: new Map(),
  genreNameBySlug: new Map(),
  genres: [],
  episodes: new Map(),
  rawPosterUrlByKey: new Map(),
  posterFetchPending: new Map(),
  movieOrderScore: new Map(),
  seriesOrderScore: new Map(),
  movieSources: new Map(),
  episodeSources: new Map(),
  movieMetaLoaded: new Set(),
  lastLatestSyncAt: 0,
  lastFullCrawlAt: 0,
  isCrawlingFull: false,
  latestSyncPromise: null,
  fullCrawlPromise: null,
  syncLoopStarted: false,
};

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

function registerVjName(rawName: string): { slug: string; name: string } {
  const clean = normalizeVjName(rawName);
  const slug = slugify(clean) || 'featured-vj';
  state.vjNameBySlug.set(slug, clean);
  if (!state.vjs.has(slug)) {
    state.vjs.set(slug, buildVjDirectoryEntry(slug, clean));
  }
  return { slug, name: clean };
}

function preferResolvedPoster(nextPoster: string, prevPoster?: string): string {
  const nextIsMedia = nextPoster.startsWith('/api/media/');
  const prevIsMedia = Boolean(prevPoster && prevPoster.startsWith('/api/media/'));
  if (nextIsMedia) return nextPoster;
  if (prevIsMedia && prevPoster) return prevPoster;
  return nextPoster || prevPoster || '';
}

function preferSpecificVj(
  nextName: string,
  nextSlug: string,
  prevName?: string,
  prevSlug?: string
): { vjName: string; vjSlug: string } {
  if (prevName && prevName !== 'M2A Featured VJ' && nextName === 'M2A Featured VJ') {
    return { vjName: prevName, vjSlug: prevSlug || slugify(prevName) || 'featured-vj' };
  }
  return { vjName: nextName, vjSlug: nextSlug };
}

function upsertMovie(movie: MovieItem) {
  const existing = state.movies.get(movie.slug);
  if (!existing) {
    state.movies.set(movie.slug, movie);
  } else {
    const vj = preferSpecificVj(movie.vjName, movie.vjSlug, existing.vjName, existing.vjSlug);
    state.movies.set(movie.slug, {
      ...existing,
      ...movie,
      vjName: vj.vjName,
      vjSlug: vj.vjSlug,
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
    const vj = preferSpecificVj(item.vjName, item.vjSlug, existing.vjName, existing.vjSlug);
    const mergedGenres = [existing.genre, item.genre]
      .filter(Boolean)
      .flatMap((g) => g!.split(',').map((t) => t.trim()))
      .filter((t, i, arr) => t && arr.findIndex((x) => x.toLowerCase() === t.toLowerCase()) === i)
      .join(', ');

    state.series.set(item.slug, {
      ...existing,
      ...item,
      vjName: vj.vjName,
      vjSlug: vj.vjSlug,
      poster: preferResolvedPoster(item.poster, existing.poster),
      genre: mergedGenres || item.genre || existing.genre,
      synopsis: item.synopsis || existing.synopsis,
      seasons: item.seasons || existing.seasons,
      firstEpisodeSlug: item.firstEpisodeSlug || existing.firstEpisodeSlug,
    });
  }
}

function registerGenre(rawGenre: string | undefined | null) {
  if (!rawGenre) return;
  for (const part of rawGenre.split(',')) {
    const clean = sanitizeText(part);
    const gSlug = slugify(clean);
    if (!clean || !gSlug || gSlug === 'featured') continue;
    state.genreNameBySlug.set(gSlug, clean);
    if (!state.genres.includes(gSlug)) state.genres.push(gSlug);
  }
}

function extractCollectionLinks(html: string) {
  const regex = /href=["'](?:https?:\/\/izengad\.com)?(\/collections\/([^/"']+)\/\d+)["'][^>]*>([^<]*)</gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(html)) !== null) {
    const colPath = m[1];
    const colSlugPart = m[2];
    const label = sanitizeText(m[3]);
    const isVj =
      colSlugPart.startsWith('vj-') ||
      colSlugPart.startsWith('dj-') ||
      /^(?:vj|dj)\s+/i.test(label);
    if (isVj) {
      const candidateName = colSlugPart
        .replace(/-(?:new-)?movies$/i, '')
        .replace(/-/g, ' ');
      const vj = registerVjName(candidateName);
      if (vj.name !== 'M2A Featured VJ') {
        state.vjCollectionBySlug.set(vj.slug, { path: colPath, vjName: vj.name });
        state.allCollectionLinks.set(colPath, {
          path: colPath,
          title: label || vj.name,
          isVj: true,
          vjName: vj.name,
        });
      }
    } else if (label && label.toLowerCase() !== 'view all') {
      state.allCollectionLinks.set(colPath, {
        path: colPath,
        title: label,
        isVj: false,
      });
    }
  }
}

function ingestListingHtml(
  html: string,
  origin: string,
  options?: {
    genre?: string;
    fallbackVj?: string;
    orderBase?: number;
    pageNumber?: number;
  }
): { movies: MovieItem[]; series: SeriesItem[]; maxPage: number } {
  const parsed = parseIzengadListingHtml(html, origin, {
    genre: options?.genre,
    fallbackVj: options?.fallbackVj,
    registerMedia: registerMediaToken,
  });

  if (origin === IZENGAD_ORIGIN) {
    extractCollectionLinks(html);
  }

  const pageOffset = ((options?.pageNumber || 1) - 1) * 40;

  for (const g of parsed.genres) {
    state.genreNameBySlug.set(g.slug, g.name);
    if (!state.genres.includes(g.slug)) state.genres.push(g.slug);
  }

  parsed.movies.forEach((m) => {
    const vj = registerVjName(m.vjName);
    if (m.rawPoster) state.rawPosterUrlByKey.set(`movie:${m.slug}`, m.rawPoster);
    // Rank newest movies primarily by release ID so pinned hero slider items never bury fresh posts
    const numericId = Number(m.id) || 0;
    const prev = state.movieOrderScore.get(m.slug) || 0;
    if (numericId > prev) state.movieOrderScore.set(m.slug, numericId);

    upsertMovie({
      slug: m.slug,
      title: m.title,
      poster: m.poster,
      vjName: vj.name,
      vjSlug: vj.slug,
      year: m.year,
      category: m.category,
    });
  });

  parsed.shows.forEach((s, idx) => {
    const vj = registerVjName(s.vjName);
    if (s.rawPoster) state.rawPosterUrlByKey.set(`series:${s.slug}`, s.rawPoster);
    if (options?.orderBase) {
      const score = options.orderBase - (pageOffset + idx);
      const prev = state.seriesOrderScore.get(s.slug) || 0;
      if (score > prev) state.seriesOrderScore.set(s.slug, score);
    }
    registerGenre(s.genre);
    upsertSeries({
      slug: s.slug,
      title: s.title,
      poster: s.poster,
      vjName: vj.name,
      vjSlug: vj.slug,
      genre: s.genre,
    });
  });

  return {
    movies: parsed.movies.map((m) => state.movies.get(m.slug)!).filter(Boolean),
    series: parsed.shows.map((s) => state.series.get(s.slug)!).filter(Boolean),
    maxPage: parsed.maxPage,
  };
}

function ingestNetoWatchCollection(
  collectionName: string,
  items: Awaited<ReturnType<typeof fetchNetoWatchCollection>>,
  orderBase: number
) {
  const defaultGenre = NETOWATCH_COLLECTION_GENRE_LABEL[collectionName] || '';

  items.forEach((item, idx) => {
    if (item.archived || !item.destination_url) return;
    let u: URL;
    try {
      u = new URL(item.destination_url);
    } catch {
      return;
    }
    if (!isSupportedShowHost(u.hostname)) return;

    const genreLabel = sanitizeText(item.genre) || defaultGenre;
    registerGenre(genreLabel);
    const rawPoster = toAbsUpstreamImage(item.poster, u.origin);

    const movieMatch = u.pathname.match(/\/movies\/details\/([a-z0-9-]+)\/(\d+)/i);
    if (movieMatch) {
      const pathSlug = movieMatch[1];
      const id = movieMatch[2];
      const slug = makeIzengadMovieSlug(pathSlug, id);
      const parsed = extractTitleAndVj(item.title, pathSlug);
      const vj = registerVjName(parsed.vjName);
      const poster = rawPoster ? registerMediaToken(rawPoster) : `/api/poster/movie/${slug}`;
      if (rawPoster) state.rawPosterUrlByKey.set(`movie:${slug}`, rawPoster);
      const score = orderBase - idx + (item.featured ? 500 : 0);
      const prev = state.movieOrderScore.get(slug) || 0;
      if (score > prev) state.movieOrderScore.set(slug, score);
      upsertMovie({
        slug,
        title: parsed.title,
        poster,
        vjName: vj.name,
        vjSlug: vj.slug,
        year: parsed.year,
        category: genreLabel || undefined,
      });
      return;
    }

    if (u.pathname.includes('/shows/')) {
      const parsed = extractTitleAndVj(item.title, u.pathname);
      const slug = makeShowSlug(parsed.title, u.toString(), parsed.vjName);
      if (!slug) return;
      const vj = registerVjName(parsed.vjName);
      const poster = rawPoster ? registerMediaToken(rawPoster) : `/api/poster/series/${slug}`;
      if (rawPoster) state.rawPosterUrlByKey.set(`series:${slug}`, rawPoster);
      const score = orderBase - idx + (item.featured ? 500 : 0);
      const prev = state.seriesOrderScore.get(slug) || 0;
      if (score > prev) state.seriesOrderScore.set(slug, score);

      upsertSeries({
        slug,
        title: parsed.title,
        poster,
        vjName: vj.name,
        vjSlug: vj.slug,
        genre: genreLabel || undefined,
      });
    }
  });
}

function recomputeVjStats() {
  const movieCounts = new Map<string, number>();
  const seriesCounts = new Map<string, number>();
  const vjAvatar = new Map<string, string>();

  for (const m of state.movies.values()) {
    movieCounts.set(m.vjSlug, (movieCounts.get(m.vjSlug) || 0) + 1);
    if (!vjAvatar.has(m.vjSlug) && m.poster.startsWith('/api/media/')) {
      vjAvatar.set(m.vjSlug, m.poster);
    }
  }
  for (const s of state.series.values()) {
    seriesCounts.set(s.vjSlug, (seriesCounts.get(s.vjSlug) || 0) + 1);
    if (!vjAvatar.has(s.vjSlug) && s.poster.startsWith('/api/media/')) {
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

async function fetchMovieMeta(slug: string): Promise<Partial<MovieItem> | null> {
  const parsedSlug = parseIzengadMovieSlug(slug);
  if (!parsedSlug) return null;

  const res = await fetchUpstreamHtml(parsedSlug.detailsPath, `${IZENGAD_ORIGIN}/movies`, IZENGAD_ORIGIN);
  if (!res.ok) return null;

  const parsed = parseIzengadMovieDetailHtml(res.text, IZENGAD_ORIGIN, parsedSlug.pathSlug);
  if (parsed.rawPoster) {
    state.rawPosterUrlByKey.set(`movie:${slug}`, parsed.rawPoster);
  }
  const poster = parsed.rawPoster ? registerMediaToken(parsed.rawPoster) : '';

  const existing = state.movies.get(slug);
  const chosenVj =
    parsed.vjName !== 'M2A Featured VJ'
      ? parsed.vjName
      : existing?.vjName || 'M2A Featured VJ';
  const vj = registerVjName(chosenVj);

  const patch: Partial<MovieItem> = {
    title: parsed.title || existing?.title,
    poster: preferResolvedPoster(poster, existing?.poster),
    vjName: vj.name,
    vjSlug: vj.slug,
    year: parsed.year || existing?.year,
    category: parsed.category || existing?.category,
    synopsis: parsed.synopsis || existing?.synopsis,
  };

  if (existing) {
    upsertMovie({ ...existing, ...patch });
  }
  state.movieMetaLoaded.add(slug);
  return patch;
}

async function fetchMovieWatchSources(slug: string): Promise<VideoSource[]> {
  const parsedSlug = parseIzengadMovieSlug(slug);
  if (!parsedSlug) return [];
  const res = await fetchUpstreamHtml(
    parsedSlug.watchPath,
    `${IZENGAD_ORIGIN}${parsedSlug.detailsPath}`,
    IZENGAD_ORIGIN
  );
  if (!res.ok) return [];
  return extractPlayerSourcesCore(res.text, registerVideoToken);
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
        await fetchMovieMeta(slug);
      } else {
        const decoded = decodeShowSlug(slug);
        if (!decoded) return null;
        const res = await fetchUpstreamHtml(decoded.path, `${decoded.origin}/`, decoded.origin);
        if (res.ok) {
          const parsed = parseShowDetailHtml(res.text, decoded.origin, {
            seriesSlug: slug,
            fallbackTitle: 'Series',
            fallbackVj: decoded.vjName,
            registerMedia: registerMediaToken,
          });
          if (parsed.rawPoster) {
            state.rawPosterUrlByKey.set(cacheKey, parsed.rawPoster);
          }
        }
      }
      return state.rawPosterUrlByKey.get(cacheKey) || null;
    } finally {
      state.posterFetchPending.delete(cacheKey);
    }
  });

  state.posterFetchPending.set(cacheKey, task);
  return task;
}

export async function syncLatestUpdates(): Promise<void> {
  if (state.latestSyncPromise) {
    return state.latestSyncPromise;
  }

  state.latestSyncPromise = (async () => {
    try {
      const orderBase = Date.now() * 1000;
      const [
        izHome,
        izMovies1,
        izMovies2,
        izShows,
        vexShows1,
        golShows1,
        ...netoCollections
      ] = await Promise.all([
        fetchUpstreamHtml('/', undefined, IZENGAD_ORIGIN),
        fetchUpstreamHtml('/movies?page=1', undefined, IZENGAD_ORIGIN),
        fetchUpstreamHtml('/movies?page=2', undefined, IZENGAD_ORIGIN),
        fetchUpstreamHtml('/shows', undefined, IZENGAD_ORIGIN),
        fetchUpstreamHtml('/shows?page=1', undefined, VEXVJ_ORIGIN),
        fetchUpstreamHtml('/shows?page=1', undefined, GOLOMU_ORIGIN),
        ...NETOWATCH_SERIES_COLLECTIONS.map(async (col) => ({
          col,
          items: await fetchNetoWatchCollection(col, 500),
        })),
      ]);

      for (const entry of [
        { res: izHome, origin: IZENGAD_ORIGIN, pageNumber: 1 },
        { res: izMovies1, origin: IZENGAD_ORIGIN, pageNumber: 1 },
        { res: izMovies2, origin: IZENGAD_ORIGIN, pageNumber: 2 },
        { res: izShows, origin: IZENGAD_ORIGIN, pageNumber: 1 },
        { res: vexShows1, origin: VEXVJ_ORIGIN, pageNumber: 1 },
        { res: golShows1, origin: GOLOMU_ORIGIN, pageNumber: 1 },
      ]) {
        if (!entry.res.ok) continue;
        ingestListingHtml(entry.res.text, entry.origin, {
          orderBase,
          pageNumber: entry.pageNumber,
        });
      }

      // Ingest all curated Netowatch series collections cleanly
      netoCollections.forEach((group, idx) => {
        ingestNetoWatchCollection(group.col, group.items, orderBase - idx * 1000);
      });

      // Hydrate homepage VJ collection shelves so VJ directory & counts are rich right away
      const vjCollections = [...state.vjCollectionBySlug.values()].slice(0, 6);
      if (vjCollections.length > 0) {
        await Promise.all(
          vjCollections.map(async (col) => {
            const colRes = await fetchUpstreamHtml(col.path, `${IZENGAD_ORIGIN}/`, IZENGAD_ORIGIN);
            if (colRes.ok) {
              ingestListingHtml(colRes.text, IZENGAD_ORIGIN, {
                fallbackVj: col.vjName,
                orderBase: orderBase - 50000,
                pageNumber: 1,
              });
            }
          })
        );
      }

      recomputeVjStats();
      state.lastLatestSyncAt = Date.now();
    } finally {
      state.latestSyncPromise = null;
    }
  })();

  return state.latestSyncPromise;
}

export async function crawlAllPagesInBackground(force = false): Promise<void> {
  if (state.fullCrawlPromise) {
    return state.fullCrawlPromise;
  }
  const now = Date.now();
  if (!force && state.lastFullCrawlAt > 0 && now - state.lastFullCrawlAt < FULL_CRAWL_INTERVAL_MS) {
    return;
  }

  state.fullCrawlPromise = (async () => {
    state.isCrawlingFull = true;
    try {
      const crawlBase = Date.now() * 1000;
      const [m1, vex1, gol1] = await Promise.all([
        fetchUpstreamHtml('/movies?page=1', undefined, IZENGAD_ORIGIN),
        fetchUpstreamHtml('/shows?page=1', undefined, VEXVJ_ORIGIN),
        fetchUpstreamHtml('/shows?page=1', undefined, GOLOMU_ORIGIN),
      ]);

      let totalMoviePages = 1;
      let totalVexPages = 1;
      let totalGolPages = 1;

      if (m1.ok) {
        const parsed = ingestListingHtml(m1.text, IZENGAD_ORIGIN, {
          orderBase: crawlBase,
          pageNumber: 1,
        });
        totalMoviePages = Math.min(Math.max(parsed.maxPage, 1), 150);
      }
      if (vex1.ok) {
        const parsed = ingestListingHtml(vex1.text, VEXVJ_ORIGIN, {
          orderBase: crawlBase,
          pageNumber: 1,
        });
        totalVexPages = Math.min(Math.max(parsed.maxPage, 1), 50);
      }
      if (gol1.ok) {
        const parsed = ingestListingHtml(gol1.text, GOLOMU_ORIGIN, {
          orderBase: crawlBase,
          pageNumber: 1,
        });
        totalGolPages = Math.min(Math.max(parsed.maxPage, 1), 30);
      }

      const BATCH_SIZE = 8;

      for (let start = 2; start <= totalVexPages; start += BATCH_SIZE) {
        const pages: number[] = [];
        for (let p = start; p < start + BATCH_SIZE && p <= totalVexPages; p++) pages.push(p);
        await Promise.all(
          pages.map(async (p) => {
            const res = await fetchUpstreamHtml(`/shows?page=${p}`, undefined, VEXVJ_ORIGIN);
            if (res.ok) {
              ingestListingHtml(res.text, VEXVJ_ORIGIN, { orderBase: crawlBase, pageNumber: p });
            }
          })
        );
        recomputeVjStats();
      }

      for (let start = 2; start <= totalGolPages; start += BATCH_SIZE) {
        const pages: number[] = [];
        for (let p = start; p < start + BATCH_SIZE && p <= totalGolPages; p++) pages.push(p);
        await Promise.all(
          pages.map(async (p) => {
            const res = await fetchUpstreamHtml(`/shows?page=${p}`, undefined, GOLOMU_ORIGIN);
            if (res.ok) {
              ingestListingHtml(res.text, GOLOMU_ORIGIN, { orderBase: crawlBase, pageNumber: p });
            }
          })
        );
        recomputeVjStats();
      }

      // Crawl all curated collections (VJ shelves + Horror/Cartoon/Indian/Romance)
      const allCols = [...state.allCollectionLinks.values()];
      if (allCols.length > 0) {
        await Promise.all(
          allCols.map(async (col) => {
            const res = await fetchUpstreamHtml(col.path, `${IZENGAD_ORIGIN}/`, IZENGAD_ORIGIN);
            if (res.ok) {
              ingestListingHtml(res.text, IZENGAD_ORIGIN, {
                fallbackVj: col.isVj ? col.vjName : undefined,
                genre: !col.isVj ? col.title : undefined,
                orderBase: crawlBase,
                pageNumber: 1,
              });
            }
          })
        );
        recomputeVjStats();
      }

      for (let start = 2; start <= totalMoviePages; start += BATCH_SIZE) {
        const pages: number[] = [];
        for (let p = start; p < start + BATCH_SIZE && p <= totalMoviePages; p++) pages.push(p);
        await Promise.all(
          pages.map(async (p) => {
            const res = await fetchUpstreamHtml(`/movies?page=${p}`, undefined, IZENGAD_ORIGIN);
            if (res.ok) {
              ingestListingHtml(res.text, IZENGAD_ORIGIN, { orderBase: crawlBase, pageNumber: p });
            }
          })
        );
        if (start % 24 === 2) {
          recomputeVjStats();
        }
      }

      recomputeVjStats();
      state.lastFullCrawlAt = Date.now();
    } finally {
      state.isCrawlingFull = false;
      state.fullCrawlPromise = null;
    }
  })();

  return state.fullCrawlPromise;
}

export function startCatalogSyncLoop(): void {
  if (state.syncLoopStarted) return;
  state.syncLoopStarted = true;

  syncLatestUpdates()
    .then(() => {
      crawlAllPagesInBackground(true).catch(() => undefined);
    })
    .catch(() => undefined);

  const latestTimer = setInterval(() => {
    syncLatestUpdates().catch(() => undefined);
  }, LATEST_SYNC_INTERVAL_MS);
  latestTimer.unref?.();

  const fullTimer = setInterval(() => {
    crawlAllPagesInBackground(true).catch(() => undefined);
  }, FULL_CRAWL_INTERVAL_MS);
  fullTimer.unref?.();
}

export function triggerBackgroundSyncIfStale(): void {
  if (state.movies.size === 0 || state.series.size === 0) {
    syncLatestUpdates()
      .then(() => {
        if (!state.fullCrawlPromise && state.lastFullCrawlAt === 0) {
          crawlAllPagesInBackground().catch(() => undefined);
        }
      })
      .catch(() => undefined);
    return;
  }

  if (Date.now() - state.lastLatestSyncAt > LATEST_STALE_ON_REQUEST_MS) {
    syncLatestUpdates().catch(() => undefined);
  }
}

export async function ensureWarmCatalog(): Promise<void> {
  if (state.movies.size === 0 || state.series.size === 0) {
    await syncLatestUpdates();
    if (!state.fullCrawlPromise && state.lastFullCrawlAt === 0) {
      crawlAllPagesInBackground().catch(() => undefined);
    }
    return;
  }

  // Serve warm memory immediately (Stale-While-Revalidate) so requests never block for seconds
  triggerBackgroundSyncIfStale();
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
    const col = state.vjCollectionBySlug.get(params.vj);
    if (col) {
      const res = await fetchUpstreamHtml(col.path, `${IZENGAD_ORIGIN}/`, IZENGAD_ORIGIN);
      if (res.ok) {
        ingestListingHtml(res.text, IZENGAD_ORIGIN, {
          fallbackVj: col.vjName,
          orderBase: Date.now() * 1000,
          pageNumber: 1,
        });
      }
    }
  }

  if (params.q && params.q.trim()) {
    const res = await fetchUpstreamHtml(
      `/search_elastic?s=${encodeURIComponent(params.q.trim().slice(0, 100))}`,
      `${IZENGAD_ORIGIN}/`,
      IZENGAD_ORIGIN
    );
    if (res.ok) {
      ingestListingHtml(res.text, IZENGAD_ORIGIN, {
        orderBase: Date.now() * 1000,
        pageNumber: 1,
      });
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
        m.vjName.toLowerCase().includes(query) ||
        (m.category || '').toLowerCase().includes(query)
    );
  }

  const years = [...new Set(items.map((m) => m.year).filter((y): y is string => Boolean(y)))].sort(
    (a, b) => Number(b) - Number(a)
  );

  const limit = Math.min(Math.max(Number(params.limit) || 36, 1), 100);
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(Math.max(Number(params.page) || 1, 1), totalPages);
  const start = (page - 1) * limit;

  return {
    movies: items.slice(start, start + limit),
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

  const col = state.vjCollectionBySlug.get(slug);
  const [colRes, searchRes] = await Promise.all([
    col
      ? fetchUpstreamHtml(col.path, `${IZENGAD_ORIGIN}/`, IZENGAD_ORIGIN)
      : Promise.resolve({ ok: false, status: 404, text: '', finalUrl: '' }),
    fetchUpstreamHtml(
      `/search_elastic?s=${encodeURIComponent(vjName)}`,
      `${IZENGAD_ORIGIN}/`,
      IZENGAD_ORIGIN
    ),
  ]);

  if (colRes.ok) {
    ingestListingHtml(colRes.text, IZENGAD_ORIGIN, {
      fallbackVj: vjName,
      orderBase: Date.now() * 1000,
      pageNumber: 1,
    });
  }
  if (searchRes.ok) {
    ingestListingHtml(searchRes.text, IZENGAD_ORIGIN, {
      orderBase: Date.now() * 1000,
      pageNumber: 1,
    });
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

  if (params.q && params.q.trim()) {
    const res = await fetchUpstreamHtml(
      `/search_elastic?s=${encodeURIComponent(params.q.trim().slice(0, 100))}`,
      `${IZENGAD_ORIGIN}/`,
      IZENGAD_ORIGIN
    );
    if (res.ok) {
      ingestListingHtml(res.text, IZENGAD_ORIGIN, {
        orderBase: Date.now() * 1000,
        pageNumber: 1,
      });
    }
  }

  let items = getSortedSeries(params.sort === 'az' ? 'az' : 'new');
  if (params.vj && isValidSlug(params.vj)) {
    items = items.filter((s) => s.vjSlug === params.vj);
  }
  if (params.genre) {
    const gLower = slugify(params.genre);
    items = items.filter((s) =>
      (s.genre || '')
        .split(',')
        .some((part) => slugify(part) === gLower)
    );
  }
  if (params.q && params.q.trim()) {
    const query = params.q.trim().toLowerCase();
    items = items.filter(
      (s) =>
        s.title.toLowerCase().includes(query) ||
        s.vjName.toLowerCase().includes(query) ||
        (s.genre || '').toLowerCase().includes(query)
    );
  }

  const limit = Math.min(Math.max(Number(params.limit) || 36, 1), 100);
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(Math.max(Number(params.page) || 1, 1), totalPages);
  const start = (page - 1) * limit;

  return {
    series: items.slice(start, start + limit),
    vjs: [...state.vjs.values()].sort((a, b) => a.name.localeCompare(b.name)),
    genres: state.genres,
    total,
    page,
    totalPages,
    syncing: state.isCrawlingFull,
    requiresAuth: false,
  };
}

export async function getMovieDetail(
  slug: string,
  refresh = false
): Promise<{
  movie: MovieItem;
  moreByVj: MovieItem[];
  related: MovieItem[];
} | null> {
  if (!isValidSlug(slug)) return null;
  const parsedSlug = parseIzengadMovieSlug(slug);
  if (!parsedSlug) return null;

  triggerBackgroundSyncIfStale();

  let movie = state.movies.get(slug);
  if (!movie) {
    const extracted = extractTitleAndVj(
      parsedSlug.pathSlug.replace(/-/g, ' '),
      parsedSlug.pathSlug
    );
    const vj = registerVjName(extracted.vjName);
    movie = {
      slug,
      title: extracted.title,
      poster: `/api/poster/movie/${slug}`,
      vjName: vj.name,
      vjSlug: vj.slug,
      year: extracted.year,
    };
    state.movies.set(slug, movie);
  }

  const cached = state.movieSources.get(slug);
  const needSources = refresh || !cached || Date.now() > cached.expiresAt;
  const needMeta =
    !state.movieMetaLoaded.has(slug) &&
    (!movie.synopsis || !movie.poster.startsWith('/api/media/') || !movie.category);

  const [metaPatch, freshSources] = await Promise.all([
    needMeta ? fetchMovieMeta(slug) : Promise.resolve(null),
    needSources ? fetchMovieWatchSources(slug) : Promise.resolve(cached!.sources),
  ]);

  if (needSources && freshSources.length > 0) {
    state.movieSources.set(slug, {
      sources: freshSources,
      expiresAt: Date.now() + STREAM_CACHE_TTL_MS,
    });
  }

  const primaryStreamUrl = freshSources[0]?.url;
  if (primaryStreamUrl && primaryStreamUrl.startsWith('/api/video/')) {
    const rawStream = resolveVideoToken(primaryStreamUrl.slice('/api/video/'.length));
    if (rawStream) prewarmVideoStream(rawStream);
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
        `${movie.title} presented in Luganda narration by ${movie.vjName} on M2A FIRIMU.`,
      sources: freshSources,
    },
    moreByVj,
    related,
  };
}

export async function getSeriesDetail(slug: string): Promise<{
  series: SeriesItem;
  relatedSeries: SeriesItem[];
} | null> {
  if (!isValidSlug(slug)) return null;
  const decoded = decodeShowSlug(slug);
  if (!decoded) return null;

  triggerBackgroundSyncIfStale();

  let existing = state.series.get(slug);
  if (!existing) {
    const vj = registerVjName(decoded.vjName || 'M2A Featured VJ');
    const titleGuess = decoded.path
      .split('/')
      .filter(Boolean)
      .slice(-2, -1)[0]
      ?.replace(/-/g, ' ') || 'Series';
    const parsedTitle = extractTitleAndVj(titleGuess, titleGuess);
    existing = {
      slug,
      title: parsedTitle.title,
      poster: `/api/poster/series/${slug}`,
      vjName: vj.name !== 'M2A Featured VJ' ? vj.name : parsedTitle.vjName,
      vjSlug: slugify(vj.name !== 'M2A Featured VJ' ? vj.name : parsedTitle.vjName) || 'featured-vj',
    };
    state.series.set(slug, existing);
  }

  if (
    !existing.seasons ||
    existing.seasons.length === 0 ||
    !existing.poster.startsWith('/api/media/') ||
    !existing.synopsis
  ) {
    const detailRes = await fetchUpstreamHtml(decoded.path, `${decoded.origin}/`, decoded.origin);
    if (detailRes.ok) {
      const parsed = parseShowDetailHtml(detailRes.text, decoded.origin, {
        seriesSlug: slug,
        fallbackTitle: existing.title,
        fallbackVj: existing.vjName,
        registerMedia: registerMediaToken,
      });

      if (parsed.rawPoster) {
        state.rawPosterUrlByKey.set(`series:${slug}`, parsed.rawPoster);
      }
      const nextPoster = parsed.rawPoster ? registerMediaToken(parsed.rawPoster) : existing.poster;
      const finalVj = preferSpecificVj(
        parsed.vjName,
        parsed.vjSlug,
        existing.vjName,
        existing.vjSlug
      );

      let seasons: SeasonGroup[] = [];
      if (parsed.seasonLinks.length > 0) {
        seasons = await Promise.all(
          parsed.seasonLinks.map(async (sl) => {
            const epRes = await fetchUpstreamHtml(
              sl.path,
              `${decoded.origin}${decoded.path}`,
              decoded.origin
            );
            const episodes = epRes.ok
              ? parseShowSeasonEpisodesHtml(epRes.text, decoded.origin, {
                  seriesSlug: slug,
                  seasonNumber: sl.seasonNumber,
                  seriesTitle: parsed.title,
                  vjName: finalVj.vjName,
                  vjSlug: finalVj.vjSlug,
                  fallbackThumbnail: nextPoster,
                  registerMedia: registerMediaToken,
                })
              : [];
            for (const epObj of episodes) {
              state.episodes.set(epObj.slug, epObj);
            }
            return {
              seasonNumber: sl.seasonNumber,
              label: sl.label,
              episodes,
            };
          })
        );
      } else if (parsed.inlineEpisodes.length > 0) {
        for (const epObj of parsed.inlineEpisodes) {
          state.episodes.set(epObj.slug, epObj);
        }
        seasons = [
          {
            seasonNumber: 1,
            label: 'Season 1',
            episodes: parsed.inlineEpisodes,
          },
        ];
      }

      seasons.sort((a, b) => a.seasonNumber - b.seasonNumber);
      const firstEpisodeSlug = seasons.flatMap((s) => s.episodes)[0]?.slug;

      existing = {
        ...existing,
        title: parsed.title || existing.title,
        poster: preferResolvedPoster(nextPoster, existing.poster),
        vjName: finalVj.vjName,
        vjSlug: finalVj.vjSlug,
        genre: parsed.genre || existing.genre,
        synopsis:
          parsed.synopsis ||
          existing.synopsis ||
          `${parsed.title || existing.title} translated in Luganda by ${finalVj.vjName}.`,
        seasons,
        firstEpisodeSlug: firstEpisodeSlug || existing.firstEpisodeSlug,
      };
      upsertSeries(existing);
    }
  }

  const relatedSeries = getSortedSeries('new')
    .filter((s) => s.slug !== slug)
    .slice(0, 6);

  return { series: existing, relatedSeries };
}

export async function getEpisodeDetail(
  slug: string,
  refresh = false
): Promise<{
  episode: EpisodeItem;
  series: SeriesItem;
  streams: StreamOption[];
  sources: VideoSource[];
  prevEpisode: EpisodeItem | null;
  nextEpisode: EpisodeItem | null;
} | null> {
  if (!isValidSlug(slug)) return null;
  const parsedEp = parseShowEpisodeSlug(slug);
  if (!parsedEp) return null;

  triggerBackgroundSyncIfStale();

  const cached = state.episodeSources.get(slug);
  const hasValidCachedSources = !refresh && Boolean(cached && Date.now() <= cached.expiresAt);

  const [seriesData, epWatchRes] = await Promise.all([
    getSeriesDetail(parsedEp.seriesSlug),
    hasValidCachedSources
      ? Promise.resolve(null)
      : fetchUpstreamHtml(parsedEp.epPath, `${parsedEp.origin}/`, parsedEp.origin),
  ]);

  if (!seriesData) return null;

  const resolvedSources = hasValidCachedSources
    ? cached!.sources
    : epWatchRes?.ok
      ? await extractPlayerSourcesCore(epWatchRes.text, registerVideoToken)
      : [];

  if (!hasValidCachedSources && resolvedSources.length > 0) {
    state.episodeSources.set(slug, {
      sources: resolvedSources,
      expiresAt: Date.now() + STREAM_CACHE_TTL_MS,
    });
  }

  const primaryEpUrl = resolvedSources[0]?.url;
  if (primaryEpUrl && primaryEpUrl.startsWith('/api/video/')) {
    const rawStream = resolveVideoToken(primaryEpUrl.slice('/api/video/'.length));
    if (rawStream) prewarmVideoStream(rawStream);
  }

  const flatEpisodes = (seriesData.series.seasons || []).flatMap((s) => s.episodes);
  const idx = flatEpisodes.findIndex((item) => item.slug === slug);
  const ep =
    state.episodes.get(slug) ||
    flatEpisodes[idx] || {
      id: parsedEp.epPath.split('/').pop() || '1',
      slug,
      title: `Episode ${parsedEp.episodeNumber}`,
      seasonNumber: parsedEp.seasonNumber,
      episodeNumber: parsedEp.episodeNumber,
      thumbnail: seriesData.series.poster,
      seriesSlug: parsedEp.seriesSlug,
      seriesTitle: seriesData.series.title,
      vjName: seriesData.series.vjName,
      vjSlug: seriesData.series.vjSlug,
    };

  const prevEpisode = idx > 0 ? flatEpisodes[idx - 1] : null;
  const nextEpisode = idx >= 0 && idx < flatEpisodes.length - 1 ? flatEpisodes[idx + 1] : null;

  return {
    episode: ep,
    series: seriesData.series,
    streams: [],
    sources: resolvedSources,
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

  const res = await fetchUpstreamHtml(
    `/search_elastic?s=${encodeURIComponent(q)}`,
    `${IZENGAD_ORIGIN}/`,
    IZENGAD_ORIGIN
  );
  if (res.ok) {
    ingestListingHtml(res.text, IZENGAD_ORIGIN, {
      orderBase: Date.now() * 1000,
      pageNumber: 1,
    });
  }

  const qLower = q.toLowerCase();
  const movies = getSortedMovies('new')
    .filter(
      (m) =>
        m.title.toLowerCase().includes(qLower) ||
        m.vjName.toLowerCase().includes(qLower) ||
        (m.category || '').toLowerCase().includes(qLower)
    )
    .slice(0, 60);

  const series = getSortedSeries('new')
    .filter(
      (s) =>
        s.title.toLowerCase().includes(qLower) ||
        s.vjName.toLowerCase().includes(qLower) ||
        (s.genre || '').toLowerCase().includes(qLower)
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
