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
  const pageCount = Math.min(Math.max(first.totalPages ?? 1, 1), MAX_PAGES);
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
        pathname: `https://marketing2advertising.com/m2afirimu/movie/${encodeURIComponent(movie.slug)}`,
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
        pathname: `https://marketing2advertising.com/m2afirimu/series/${encodeURIComponent(item.slug)}`,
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
