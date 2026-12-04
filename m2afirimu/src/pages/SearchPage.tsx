import { apiUrl } from '../lib/api';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import type { MovieItem, SeriesItem, VjItem } from '../types/catalog';
import { MovieCard, SeriesCard, VjCard } from '../components/MediaCard';
import {
  CatalogEmpty,
  CatalogError,
  CatalogGridSkeleton,
  SourceAuthNotice,
} from '../components/CatalogStates';

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQ = searchParams.get('q') || '';
  const [input, setInput] = useState(initialQ);
  const [movies, setMovies] = useState<MovieItem[]>([]);
  const [series, setSeries] = useState<SeriesItem[]>([]);
  const [vjs, setVjs] = useState<VjItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [requiresAuth, setRequiresAuth] = useState(false);
  const [searchedQuery, setSearchedQuery] = useState(initialQ);

  const runSearch = useCallback(async (queryText: string) => {
    const trimmed = queryText.trim();
    if (!trimmed) {
      setMovies([]);
      setSeries([]);
      setVjs([]);
      setSearchedQuery('');
      return;
    }
    setLoading(true);
    setError('');
    setSearchedQuery(trimmed);
    try {
      const res = await fetch(apiUrl(`/api/search?q=${encodeURIComponent(trimmed)}`));
      if (!res.ok) throw new Error('Search unavailable.');
      const data = (await res.json()) as {
        movies: MovieItem[];
        series: SeriesItem[];
        vjs: VjItem[];
        requiresAuth?: boolean;
      };
      setMovies(data.movies);
      setSeries(data.series);
      setVjs(data.vjs);
      setRequiresAuth(Boolean(data.requiresAuth));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to search.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const q = searchParams.get('q') || '';
    setInput(q);
    if (q.trim()) {
      runSearch(q);
    }
  }, [searchParams, runSearch]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (trimmed) {
      setSearchParams({ q: trimmed });
    } else {
      setSearchParams({});
      setMovies([]);
      setSeries([]);
      setVjs([]);
      setSearchedQuery('');
    }
  };

  const totalResults = movies.length + series.length + vjs.length;

  return (
    <div className="mx-auto max-w-[1380px] px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-white/[0.08] pb-8">
        <h1 className="font-display text-3xl font-bold tracking-tight text-[#F4F4F6] sm:text-4xl">
          Search M2A FIRIMU
        </h1>
        <p className="mt-1.5 text-sm text-zinc-400">
          Search across Luganda translated movies, series, and Video Jockeys.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 flex max-w-2xl items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="search"
              autoFocus
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type a movie title, series name, or VJ..."
              aria-label="Search catalog"
              className="h-11 w-full rounded-lg border border-white/10 bg-[#11131A] pl-10 pr-4 text-sm text-[#F4F4F6] placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="inline-flex h-11 items-center rounded-lg bg-amber-400 px-5 text-sm font-semibold text-[#08090C] transition-colors hover:bg-amber-300 whitespace-nowrap shrink-0"
          >
            Search
          </button>
        </form>
      </div>

      <div className="mt-8 space-y-12">
        {loading && <CatalogGridSkeleton count={12} />}

        {!loading && error && (
          <CatalogError message={error} onRetry={() => runSearch(searchedQuery)} />
        )}

        {!loading && !error && !searchedQuery && (
          <CatalogEmpty
            title="Start typing to search"
            description="Enter a film title, series, or VJ name above to explore the catalog."
          />
        )}

        {!loading && !error && searchedQuery && totalResults === 0 && requiresAuth && (
          <SourceAuthNotice onRetry={() => runSearch(searchedQuery)} />
        )}

        {!loading && !error && searchedQuery && totalResults === 0 && !requiresAuth && (
          <CatalogEmpty
            title={`No matches for "${searchedQuery}"`}
            description="Try a shorter keyword or browse Movies, Series, or VJs directly."
          />
        )}

        {!loading && !error && vjs.length > 0 && (
          <section>
            <h2 className="mb-4 font-display text-xl font-bold text-[#F4F4F6]">
              Video Jockeys ({vjs.length})
            </h2>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {vjs.map((vj) => (
                <VjCard key={vj.slug} vj={vj} />
              ))}
            </div>
          </section>
        )}

        {!loading && !error && movies.length > 0 && (
          <section>
            <h2 className="mb-4 font-display text-xl font-bold text-[#F4F4F6]">
              Movies ({movies.length})
            </h2>
            <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {movies.map((m) => (
                <MovieCard key={m.slug} movie={m} />
              ))}
            </div>
          </section>
        )}

        {!loading && !error && series.length > 0 && (
          <section>
            <h2 className="mb-4 font-display text-xl font-bold text-[#F4F4F6]">
              Series ({series.length})
            </h2>
            <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {series.map((s) => (
                <SeriesCard key={s.slug} series={s} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
