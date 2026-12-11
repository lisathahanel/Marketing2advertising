import type {MovieItem} from '../lib/bloggerParser.ts';

const M2A_API = '/m2afirimu/api';
const M2A_ORIGIN = 'https://marketing2advertising.com';
const PAGE_LIMIT = 72;
const MAX_PAGES = 100;
const PAGE_CONCURRENCY = 3;

interface M2AMovie {
  slug: string;
  title: string;
  poster: string;
  vjName: string;
  vjSlug: string;
  year?: string;
  category?: string;
  synopsis?: string;
}

interface M2ASeries {
  slug: string;
  title: string;
  poster: string;
  vjName: string;
  vjSlug: string;
  genre?: string;
  synopsis?: string;
}

interface M2APage<T> {
  movies?: T[];
  series?: T[];
  totalPages?: number;
}

function publicAsset(path: string | undefined): string {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  return new URL(path.startsWith('/') ? path : `/${path}`, M2A_ORIGIN).toString();
}

async function fetchPage<T>(kind: 'movies' | 'series', page: number): Promise<M2APage<T>> {
  const response = await fetch(`${M2A_API}/${kind}?limit=${PAGE_LIMIT}&page=${page}`, {
    headers: {Accept: 'application/json'},
  });
  if (!response.ok) throw new Error(`M2A ${kind} page ${page} returned ${response.status}`);
  return (await response.json()) as M2APage<T>;
}

async function fetchAllPages<T>(kind: 'movies' | 'series'): Promise<T[]> {
  const first = await fetchPage<T>(kind, 1);
  const field = kind === 'movies' ? 'movies' : 'series';
  const firstItems = (first[field] ?? []) as T[];
  const reportedPages = first.totalPages ?? Math.ceil((first.total ?? firstItems.length) / VJS_PAGE_LIMIT);
  const pageCount = Math.min(Math.max(reportedPages || 1, 1), MAX_PAGES);
  const pages: T[] = [...firstItems];

  for (let start = 2; start <= pageCount; start += PAGE_CONCURRENCY) {
    const pageNumbers = Array.from(
      {length: Math.min(PAGE_CONCURRENCY, pageCount - start + 1)},
      (_, index) => start + index,
    );
    const batches = await Promise.all(
      pageNumbers.map((page) => fetchPage<T>(kind, page).catch(() => null)),
    );
    for (const batch of batches) {
      if (batch) pages.push(...(((batch[field] ?? []) as T[])));
    }
  }
  return pages;
}

function titleKey(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function splitGenres(value: string | undefined): string[] {
  return (value || '')
    .split(/[,|]/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export async function loadM2AAdditions(existing: MovieItem[]): Promise<MovieItem[]> {
  try {
    const [movies, series] = await Promise.all([
      fetchAllPages<M2AMovie>('movies'),
      fetchAllPages<M2ASeries>('series'),
    ]);

    const existingKeys = new Set(
      existing.map((item) => `${item.contentType}:${titleKey(item.displayTitle || item.title)}`),
    );
    const additions: MovieItem[] = [];
    const fetchedAt = Date.now();

    for (const [index, movie] of movies.entries()) {
      const key = `movie:${titleKey(movie.title || '')}`;
      if (!movie.slug || !movie.title || existingKeys.has(key)) continue;
      existingKeys.add(key);
      const publishedAt = new Date(fetchedAt - index * 1000).toISOString();
      additions.push({
        id: `m2a:movie:${movie.slug}`,
        title: movie.title,
        displayTitle: movie.title,
        pathname: `/m2a/movie/${encodeURIComponent(movie.slug)}`,
        year: movie.year || '',
        month: '',
        slug: movie.slug,
        publishedAt,
        updatedAt: publishedAt,
        posterUrl: publicAsset(movie.poster),
        backdropUrl: '',
        vjName: movie.vjName || 'M2A Featured VJ',
        genres: splitGenres(movie.category),
        labels: ['m2afirimu', 'movie'],
        contentType: 'movie',
        isLiveTv: false,
        synopsis: movie.synopsis ? [movie.synopsis] : [],
        parts: [],
      });
    }

    for (const [index, item] of series.entries()) {
      const key = `series:${titleKey(item.title || '')}`;
      if (!item.slug || !item.title || existingKeys.has(key)) continue;
      existingKeys.add(key);
      const publishedAt = new Date(fetchedAt - (movies.length + index) * 1000).toISOString();
      additions.push({
        id: `m2a:series:${item.slug}`,
        title: item.title,
        displayTitle: item.title,
        pathname: `/m2a/series/${encodeURIComponent(item.slug)}`,
        year: '',
        month: '',
        slug: item.slug,
        publishedAt,
        updatedAt: publishedAt,
        posterUrl: publicAsset(item.poster),
        backdropUrl: '',
        vjName: item.vjName || 'M2A Featured VJ',
        genres: splitGenres(item.genre),
        labels: ['m2afirimu', 'series'],
        contentType: 'series',
        isLiveTv: false,
        synopsis: item.synopsis ? [item.synopsis] : [],
        parts: [],
      });
    }

    return additions;
  } catch {
    // The Blogger catalogue must remain available if the M2A source is temporarily offline.
    return [];
  }
}


const VJS_API = '/vjs/api';
const VJS_PAGE_LIMIT = 72;

interface VJSMovie {
  slug: string;
  title: string;
  poster: string;
  backdrop?: string;
  vjName: string;
  vjSlug: string;
  year?: string;
  category?: string;
  synopsis?: string;
}

interface VJSSeries {
  slug: string;
  title: string;
  poster: string;
  backdrop?: string;
  vjName: string;
  vjSlug: string;
  genre?: string;
  synopsis?: string;
}

interface VJSPage<T> {
  movies?: T[];
  series?: T[];
  totalPages?: number;
  total?: number;
  requiresAuth?: boolean;
}

function vjsPublicAsset(path: string | undefined): string {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) {
    try {
      const url = new URL(path);
      if (url.origin === M2A_ORIGIN && url.pathname.startsWith('/api/')) {
        url.pathname = `/vjs${url.pathname}`;
      }
      return url.toString();
    } catch {
      return path;
    }
  }
  if (path.startsWith('/api/')) return `/vjs${path}`;
  if (path.startsWith('/vjs/')) return path;
  return path.startsWith('/') ? `${M2A_ORIGIN}${path}` : path;
}

async function fetchVJSPage<T>(
  kind: 'movies' | 'series',
  page: number,
): Promise<VJSPage<T>> {
  const url = `${VJS_API}/${kind}?limit=${VJS_PAGE_LIMIT}&page=${page}&sort=new`;
  let lastError: unknown = new Error(`VJS ${kind} page ${page} could not be loaded`);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: {Accept: 'application/json'},
        cache: 'no-store',
      });
      if (response.ok) return (await response.json()) as VJSPage<T>;
      const transient = [408, 425, 429, 500, 502, 503, 504].includes(response.status);
      lastError = new Error(`VJS ${kind} page ${page} returned ${response.status}`);
      if (!transient || attempt === 2) throw lastError;
    } catch (error) {
      lastError = error;
      if (attempt === 2) throw error;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 500 * (attempt + 1)));
  }
  throw lastError;
}

async function fetchAllVJSPages<T>(kind: 'movies' | 'series'): Promise<T[]> {
  const first = await fetchVJSPage<T>(kind, 1);
  const field = kind === 'movies' ? 'movies' : 'series';
  const firstItems = (first[field] ?? []) as T[];
  if (first.requiresAuth && firstItems.length === 0) {
    throw new Error(`VJS ${kind} catalogue requires authentication`);
  }

  const pageCount = Math.min(Math.max(first.totalPages ?? 1, 1), MAX_PAGES);
  const items: T[] = [...firstItems];
  for (let start = 2; start <= pageCount; start += PAGE_CONCURRENCY) {
    const pageNumbers = Array.from(
      {length: Math.min(PAGE_CONCURRENCY, pageCount - start + 1)},
      (_, index) => start + index,
    );
    const batches = await Promise.all(
      pageNumbers.map((page) => fetchVJSPage<T>(kind, page)),
    );
    for (const batch of batches) {
      items.push(...(((batch[field] ?? []) as T[])));
    }
  }
  return items;
}

async function loadVJSAdditions(existing: MovieItem[]): Promise<MovieItem[]> {
  try {
    const [movies, series] = await Promise.all([
      fetchAllVJSPages<VJSMovie>('movies'),
      fetchAllVJSPages<VJSSeries>('series'),
    ]);
    const existingKeys = new Set(
      existing.map((item) => `${item.contentType}:${titleKey(item.displayTitle || item.title)}`),
    );
    const additions: MovieItem[] = [];
    const fetchedAt = Date.now();

    for (const [index, movie] of movies.entries()) {
      const key = `movie:${titleKey(movie.title || '')}`;
      if (!movie.slug || !movie.title || existingKeys.has(key)) continue;
      existingKeys.add(key);
      const publishedAt = new Date(fetchedAt - index * 1000).toISOString();
      additions.push({
        id: `vjs:movie:${movie.slug}`,
        title: movie.title,
        displayTitle: movie.title,
        pathname: `/m2a/vjs/movie/${encodeURIComponent(movie.slug)}`,
        year: movie.year || '',
        month: '',
        slug: movie.slug,
        publishedAt,
        updatedAt: publishedAt,
        posterUrl: vjsPublicAsset(movie.poster),
        backdropUrl: vjsPublicAsset(movie.backdrop),
        vjName: movie.vjName || 'M2A Featured VJ',
        genres: splitGenres(movie.category),
        labels: ['vjs', 'movie'],
        contentType: 'movie',
        isLiveTv: false,
        synopsis: movie.synopsis ? [movie.synopsis] : [],
        parts: [],
      });
    }

    for (const [index, item] of series.entries()) {
      const key = `series:${titleKey(item.title || '')}`;
      if (!item.slug || !item.title || existingKeys.has(key)) continue;
      existingKeys.add(key);
      const publishedAt = new Date(fetchedAt - (movies.length + index) * 1000).toISOString();
      additions.push({
        id: `vjs:series:${item.slug}`,
        title: item.title,
        displayTitle: item.title,
        pathname: `/m2a/vjs/series/${encodeURIComponent(item.slug)}`,
        year: '',
        month: '',
        slug: item.slug,
        publishedAt,
        updatedAt: publishedAt,
        posterUrl: vjsPublicAsset(item.poster),
        backdropUrl: vjsPublicAsset(item.backdrop),
        vjName: item.vjName || 'M2A Featured VJ',
        genres: splitGenres(item.genre),
        labels: ['vjs', 'series'],
        contentType: 'series',
        isLiveTv: false,
        synopsis: item.synopsis ? [item.synopsis] : [],
        parts: [],
      });
    }

    return additions;
  } catch (error) {
    // Keep the existing Firimu catalogue available, but make failed imports diagnosable.
    console.warn('[Firimu] VJS catalogue sync failed:', error);
    return [];
  }
}

export async function loadLiveCatalogueAdditions(existing: MovieItem[]): Promise<MovieItem[]> {
  const m2aAdditions = await loadM2AAdditions(existing);
  const vjsAdditions = await loadVJSAdditions([...existing, ...m2aAdditions]);
  return [...m2aAdditions, ...vjsAdditions];
}
