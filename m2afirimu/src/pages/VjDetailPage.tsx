import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import type { MovieItem, SeriesItem, VjItem } from '../types/catalog';
import { fetchJsonCached, getCachedJson } from '../lib/apiCache';
import { MovieCard, SeriesCard } from '../components/MediaCard';
import { PosterImage } from '../components/PosterImage';
import {
  CatalogEmpty,
  CatalogError,
  CatalogGridSkeleton,
  SourceAuthNotice,
} from '../components/CatalogStates';

interface VjDetailResponse {
  vj: VjItem | null;
  movies: MovieItem[];
  series: SeriesItem[];
  requiresAuth?: boolean;
}

export function VjDetailPage() {
  const { slug = '' } = useParams();
  const detailUrl = slug ? `/api/vj/${encodeURIComponent(slug)}` : '';
  const initialCached = detailUrl ? getCachedJson<VjDetailResponse>(detailUrl) : null;

  const [vj, setVj] = useState<VjItem | null>(initialCached?.vj ?? null);
  const [movies, setMovies] = useState<MovieItem[]>(initialCached?.movies ?? []);
  const [series, setSeries] = useState<SeriesItem[]>(initialCached?.series ?? []);
  const [activeTab, setActiveTab] = useState<'movies' | 'series'>(
    initialCached && initialCached.movies.length === 0 && initialCached.series.length > 0
      ? 'series'
      : 'movies'
  );
  const [loading, setLoading] = useState(!initialCached);
  const [error, setError] = useState('');
  const [requiresAuth, setRequiresAuth] = useState(Boolean(initialCached?.requiresAuth));

  const loadVj = useCallback(async () => {
    if (!detailUrl) return;
    const cached = getCachedJson<VjDetailResponse>(detailUrl);
    if (cached) {
      setVj(cached.vj);
      setMovies(cached.movies);
      setSeries(cached.series);
      setRequiresAuth(Boolean(cached.requiresAuth));
      setActiveTab(cached.movies.length === 0 && cached.series.length > 0 ? 'series' : 'movies');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await fetchJsonCached<VjDetailResponse>(detailUrl, {
        ttlMs: 60_000,
        errorMessage: 'VJ profile could not be loaded.',
      });
      setVj(data.vj);
      setMovies(data.movies);
      setSeries(data.series);
      setRequiresAuth(Boolean(data.requiresAuth));
      if (data.movies.length === 0 && data.series.length > 0) {
        setActiveTab('series');
      } else {
        setActiveTab('movies');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load VJ profile.');
    } finally {
      setLoading(false);
    }
  }, [detailUrl]);

  useEffect(() => {
    loadVj();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [loadVj]);

  if (loading) {
    return (
      <div className="mx-auto max-w-[1380px] px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-8 flex items-center gap-5">
          <div className="h-24 w-24 animate-pulse rounded-xl bg-[#151823]" />
          <div className="space-y-2">
            <div className="h-7 w-48 animate-pulse rounded bg-[#151823]" />
            <div className="h-4 w-32 animate-pulse rounded bg-[#11131A]" />
          </div>
        </div>
        <CatalogGridSkeleton count={12} />
      </div>
    );
  }

  if (!error && requiresAuth && !vj) {
    return (
      <div className="mx-auto max-w-[1380px] px-4 py-12 sm:px-6 lg:px-8">
        <SourceAuthNotice onRetry={loadVj} />
      </div>
    );
  }

  if (error || !vj) {
    return (
      <div className="mx-auto max-w-[1380px] px-4 py-12 sm:px-6 lg:px-8">
        <CatalogError message={error || 'VJ not found.'} onRetry={loadVj} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1380px] px-4 py-8 sm:px-6 lg:px-8">
      {/* Breadcrumb */}
      <div className="mb-6 flex items-center gap-2 text-xs text-zinc-400">
        <Link
          to="/vjs"
          className="inline-flex items-center gap-1 transition-colors hover:text-amber-400"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span>Video Jockeys</span>
        </Link>
        <span aria-hidden="true">/</span>
        <span className="truncate text-zinc-200">{vj.name}</span>
      </div>

      {/* VJ Profile Header */}
      <div className="flex flex-col justify-between gap-6 rounded-2xl border border-white/[0.08] bg-[#11131A] p-6 sm:flex-row sm:items-center">
        <div className="flex items-center gap-5">
          <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-[#0B0D12]">
            <PosterImage
              src={vj.avatar}
              alt={vj.name}
              kind="vj"
              className="h-full w-full object-cover"
            />
          </div>
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#F4F4F6]">
              {vj.name}
            </h1>
            <p className="mt-1.5 text-sm text-zinc-400 tabular-nums">
              {movies.length} Movies · {series.length} Series · Luganda Narrations
            </p>
          </div>
        </div>

        {/* Segmented Control */}
        <div className="flex items-center gap-1 self-start rounded-lg border border-white/10 bg-[#0A0B0F] p-1 sm:self-center">
          <button
            type="button"
            onClick={() => setActiveTab('movies')}
            className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'movies'
                ? 'bg-amber-400 text-[#08090C]'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            Movies ({movies.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('series')}
            className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'series'
                ? 'bg-amber-400 text-[#08090C]'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            Series ({series.length})
          </button>
        </div>
      </div>

      {/* VJ Library */}
      <div className="mt-8">
        {activeTab === 'movies' && (
          <>
            {movies.length === 0 ? (
              <CatalogEmpty
                title="No movies listed for this VJ yet"
                description="Switch to Series or browse the full Movies catalog."
              />
            ) : (
              <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {movies.map((m) => (
                  <MovieCard key={m.slug} movie={m} />
                ))}
              </div>
            )}
          </>
        )}

        {activeTab === 'series' && (
          <>
            {series.length === 0 ? (
              <CatalogEmpty
                title="No series listed for this VJ yet"
                description="Switch to Movies or explore all series."
              />
            ) : (
              <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {series.map((s) => (
                  <SeriesCard key={s.slug} series={s} />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
