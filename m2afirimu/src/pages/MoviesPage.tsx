import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import type { MovieItem, VjItem } from '../types/catalog';
import { fetchJsonCached, getCachedJson } from '../lib/apiCache';
import { MovieCard } from '../components/MediaCard';
import {
  CatalogEmpty,
  CatalogError,
  CatalogGridSkeleton,
  SourceAuthNotice,
} from '../components/CatalogStates';

const PAGE_SIZE = 36;

interface MoviesResponse {
  movies: MovieItem[];
  vjs: VjItem[];
  years: string[];
  total: number;
  page: number;
  totalPages: number;
  requiresAuth?: boolean;
}

export function MoviesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialVj = searchParams.get('vj') || '';
  const initialYear = searchParams.get('year') || '';
  const initialQ = searchParams.get('q') || '';
  const initialSort = searchParams.get('sort') || 'new';

  const [movies, setMovies] = useState<MovieItem[]>([]);
  const [vjs, setVjs] = useState<VjItem[]>([]);
  const [years, setYears] = useState<string[]>([]);
  const [selectedVj, setSelectedVj] = useState(initialVj);
  const [selectedYear, setSelectedYear] = useState(initialYear);
  const [selectedSort, setSelectedSort] = useState(initialSort);
  const [queryInput, setQueryInput] = useState(initialQ);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQ);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [requiresAuth, setRequiresAuth] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(queryInput.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [queryInput]);

  const fetchMoviesPage = useCallback(
    async (
      targetPage: number,
      append: boolean,
      filters: { vj: string; year: string; q: string; sort: string }
    ) => {
      const qs = new URLSearchParams();
      qs.set('page', String(targetPage));
      qs.set('limit', String(PAGE_SIZE));
      qs.set('sort', filters.sort || 'new');
      if (filters.vj) qs.set('vj', filters.vj);
      if (filters.year) qs.set('year', filters.year);
      if (filters.q) qs.set('q', filters.q);
      const url = `/api/movies?${qs.toString()}`;

      const cached = !append ? getCachedJson<MoviesResponse>(url) : null;
      if (cached) {
        setMovies(cached.movies);
        setVjs(cached.vjs);
        setYears(cached.years);
        setTotal(cached.total);
        setPage(cached.page);
        setTotalPages(cached.totalPages);
        setRequiresAuth(Boolean(cached.requiresAuth));
        setLoading(false);
        return;
      }

      if (append) setLoadingMore(true);
      else setLoading(true);
      setError('');
      try {
        const data = await fetchJsonCached<MoviesResponse>(url, {
          errorMessage: 'Unable to load movies.',
        });

        setMovies((prev) => {
          if (!append) return data.movies;
          const seen = new Set(prev.map((m) => m.slug));
          return [...prev, ...data.movies.filter((m) => !seen.has(m.slug))];
        });
        setVjs(data.vjs);
        setYears(data.years);
        setTotal(data.total);
        setPage(data.page);
        setTotalPages(data.totalPages);
        setRequiresAuth(Boolean(data.requiresAuth));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load movies.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    []
  );

  useEffect(() => {
    fetchMoviesPage(1, false, {
      vj: selectedVj,
      year: selectedYear,
      q: debouncedQuery,
      sort: selectedSort,
    });
  }, [fetchMoviesPage, selectedVj, selectedYear, debouncedQuery, selectedSort]);

  const updateUrlParams = (nextVj: string, nextYear: string, nextQ: string, nextSort: string) => {
    const next = new URLSearchParams();
    if (nextVj) next.set('vj', nextVj);
    if (nextYear) next.set('year', nextYear);
    if (nextQ) next.set('q', nextQ);
    if (nextSort && nextSort !== 'new') next.set('sort', nextSort);
    setSearchParams(next, { replace: true });
  };

  const hasFilters = Boolean(selectedVj || selectedYear || queryInput.trim() || selectedSort !== 'new');

  return (
    <div className="mx-auto max-w-[1380px] px-4 py-10 sm:px-6 lg:px-8">
      {/* Header & Controls */}
      <div className="border-b border-white/[0.08] pb-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#F4F4F6] sm:text-4xl">
              Movies
            </h1>
            <p className="mt-1.5 text-sm text-zinc-400">
              Browse Luganda translated films by title, release year, or Video Jockey.
            </p>
          </div>
          <p className="font-mono text-xs text-zinc-400 tabular-nums">
            {total.toLocaleString()} {total === 1 ? 'title' : 'titles'}
          </p>
        </div>

        <div className="mt-6 flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="search"
              value={queryInput}
              onChange={(e) => {
                setQueryInput(e.target.value);
                updateUrlParams(selectedVj, selectedYear, e.target.value, selectedSort);
              }}
              placeholder="Search all movies by title or VJ..."
              aria-label="Filter movies"
              className="h-10 w-full rounded-lg border border-white/10 bg-[#11131A] pl-10 pr-4 text-sm text-[#F4F4F6] placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Sort movies"
              value={selectedSort}
              onChange={(e) => {
                setSelectedSort(e.target.value);
                updateUrlParams(selectedVj, selectedYear, queryInput, e.target.value);
              }}
              className="h-10 rounded-lg border border-white/10 bg-[#11131A] px-3 text-sm text-[#F4F4F6] focus:border-amber-400 focus:outline-none"
            >
              <option value="new">Newest First</option>
              <option value="az">A to Z</option>
            </select>

            <select
              aria-label="Filter by Video Jockey"
              value={selectedVj}
              onChange={(e) => {
                setSelectedVj(e.target.value);
                updateUrlParams(e.target.value, selectedYear, queryInput, selectedSort);
              }}
              className="h-10 rounded-lg border border-white/10 bg-[#11131A] px-3 text-sm text-[#F4F4F6] focus:border-amber-400 focus:outline-none"
            >
              <option value="">All VJs</option>
              {vjs.map((vj) => (
                <option key={vj.slug} value={vj.slug}>
                  {vj.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by Release Year"
              value={selectedYear}
              onChange={(e) => {
                setSelectedYear(e.target.value);
                updateUrlParams(selectedVj, e.target.value, queryInput, selectedSort);
              }}
              className="h-10 rounded-lg border border-white/10 bg-[#11131A] px-3 text-sm text-[#F4F4F6] focus:border-amber-400 focus:outline-none"
            >
              <option value="">All Years</option>
              {years.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>

            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSelectedVj('');
                  setSelectedYear('');
                  setSelectedSort('new');
                  setQueryInput('');
                  setDebouncedQuery('');
                  setSearchParams({}, { replace: true });
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 text-xs font-medium text-zinc-300 transition-colors hover:text-amber-400 whitespace-nowrap shrink-0"
              >
                <X className="h-3.5 w-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Results Grid */}
      <div className="mt-8">
        {loading && <CatalogGridSkeleton count={18} />}

        {!loading && error && (
          <CatalogError
            message={error}
            onRetry={() =>
              fetchMoviesPage(1, false, {
                vj: selectedVj,
                year: selectedYear,
                q: debouncedQuery,
                sort: selectedSort,
              })
            }
          />
        )}

        {!loading && !error && requiresAuth && movies.length === 0 && (
          <SourceAuthNotice
            onRetry={() =>
              fetchMoviesPage(1, false, {
                vj: selectedVj,
                year: selectedYear,
                q: debouncedQuery,
                sort: selectedSort,
              })
            }
          />
        )}

        {!loading && !error && !requiresAuth && movies.length === 0 && (
          <CatalogEmpty
            title="No matching movies"
            description="Try clearing your active VJ, year, or search filter."
            action={
              <button
                type="button"
                onClick={() => {
                  setSelectedVj('');
                  setSelectedYear('');
                  setSelectedSort('new');
                  setQueryInput('');
                  setDebouncedQuery('');
                  setSearchParams({}, { replace: true });
                }}
                className="h-10 rounded-lg bg-amber-400 px-4 text-xs font-semibold text-[#08090C] hover:bg-amber-300"
              >
                Reset Filters
              </button>
            }
          />
        )}

        {!loading && !error && movies.length > 0 && (
          <>
            <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {movies.map((movie) => (
                <MovieCard key={movie.slug} movie={movie} />
              ))}
            </div>

            {page < totalPages && (
              <div className="mt-10 flex justify-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() =>
                    fetchMoviesPage(page + 1, true, {
                      vj: selectedVj,
                      year: selectedYear,
                      q: debouncedQuery,
                      sort: selectedSort,
                    })
                  }
                  className="inline-flex h-11 items-center rounded-lg border border-white/15 bg-[#12151E] px-6 text-sm font-semibold text-[#F4F4F6] transition-colors hover:border-amber-400/50 hover:text-amber-400 disabled:opacity-60"
                >
                  {loadingMore
                    ? 'Loading More Movies...'
                    : `Load More Movies (${Math.max(0, total - movies.length).toLocaleString()} remaining)`}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
