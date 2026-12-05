import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Bookmark, Check, ChevronLeft, Share2 } from 'lucide-react';
import type { MovieItem } from '../types/catalog';
import { fetchJsonCached, getCachedJson } from '../lib/apiCache';
import { MovieCard } from '../components/MediaCard';
import { PosterImage } from '../components/PosterImage';
import { CatalogError } from '../components/CatalogStates';
import { VideoPlayerStage } from '../components/VideoPlayerStage';
import { useWatchlist } from '../hooks/useWatchlist';

interface MovieDetailResponse {
  movie: MovieItem;
  moreByVj: MovieItem[];
  related: MovieItem[];
}

export function MovieDetailPage() {
  const { slug = '' } = useParams();
  const detailUrl = slug ? `/api/movie/${encodeURIComponent(slug)}` : '';
  const initialCached = detailUrl ? getCachedJson<MovieDetailResponse>(detailUrl) : null;

  const [movie, setMovie] = useState<MovieItem | null>(initialCached?.movie ?? null);
  const [moreByVj, setMoreByVj] = useState<MovieItem[]>(initialCached?.moreByVj ?? []);
  const [related, setRelated] = useState<MovieItem[]>(initialCached?.related ?? []);
  const [loading, setLoading] = useState(!initialCached);
  const [error, setError] = useState('');

  const [theaterWide, setTheaterWide] = useState(false);
  const [copied, setCopied] = useState(false);

  const { isSaved, toggleSave } = useWatchlist();

  const loadMovie = useCallback(async () => {
    if (!detailUrl) return;
    const cached = getCachedJson<MovieDetailResponse>(detailUrl);
    if (cached) {
      setMovie(cached.movie);
      setMoreByVj(cached.moreByVj);
      setRelated(cached.related);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await fetchJsonCached<MovieDetailResponse>(detailUrl, {
        ttlMs: 30_000,
        errorMessage: 'Movie could not be loaded.',
      });
      setMovie(data.movie);
      setMoreByVj(data.moreByVj);
      setRelated(data.related);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load movie.');
    } finally {
      setLoading(false);
    }
  }, [detailUrl]);

  useEffect(() => {
    loadMovie();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [loadMovie]);

  const refreshStreams = useCallback(async () => {
    if (!slug) return;
    try {
      const data = await fetchJsonCached<{ movie: MovieItem }>(
        `/api/movie/${encodeURIComponent(slug)}?refresh=1`,
        { bypassCache: true, ttlMs: 30_000 }
      );
      setMovie((prev) =>
        prev ? { ...prev, sources: data.movie.sources || [] } : data.movie
      );
    } catch {
      // Ignore transient refresh failure
    }
  }, [slug]);

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1380px] px-4 py-10 sm:px-6 lg:px-8">
        <div className="h-5 w-40 animate-pulse rounded bg-[#151823]" />
        <div className="mt-6 aspect-video w-full animate-pulse rounded-2xl bg-[#11131A]" />
        <div className="mt-8 h-8 w-80 animate-pulse rounded bg-[#151823]" />
      </div>
    );
  }

  if (error || !movie) {
    return (
      <div className="mx-auto max-w-[1380px] px-4 py-12 sm:px-6 lg:px-8">
        <CatalogError message={error || 'Movie not found.'} onRetry={loadMovie} />
      </div>
    );
  }

  const saved = isSaved('movie', movie.slug);

  return (
    <div className="pb-16">
      <div
        className={`mx-auto px-4 pt-6 sm:px-6 lg:px-8 ${
          theaterWide ? 'max-w-[1600px]' : 'max-w-[1380px]'
        }`}
      >
        {/* Breadcrumb */}
        <div className="mb-5 flex items-center gap-2 text-xs text-zinc-400">
          <Link
            to="/movies"
            className="inline-flex items-center gap-1 transition-colors hover:text-amber-400"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Movies</span>
          </Link>
          <span aria-hidden="true">/</span>
          <span className="truncate text-zinc-200">{movie.title}</span>
        </div>

        {/* Theater Screening Stage */}
        <VideoPlayerStage
          title={movie.title}
          subtitle={`${movie.vjName} · Luganda Audio`}
          poster={movie.poster}
          posterKind="movie"
          sources={movie.sources || []}
          allowTheaterToggle
          theaterWide={theaterWide}
          onToggleTheater={() => setTheaterWide((prev) => !prev)}
          onRetryRefresh={refreshStreams}
        />

        {/* Movie Details Split */}
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-3">
            <div className="aspect-[2/3] overflow-hidden rounded-xl border border-white/[0.08] bg-[#12151E]">
              <PosterImage
                src={movie.poster}
                alt={movie.title}
                className="h-full w-full object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-9">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl font-bold tracking-tight text-[#F4F4F6] sm:text-4xl">
                  {movie.title}
                </h1>
                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-sm text-zinc-400">
                  {movie.vjSlug ? (
                    <Link
                      to={`/vj/${movie.vjSlug}`}
                      className="font-medium text-amber-400 hover:underline"
                    >
                      {movie.vjName}
                    </Link>
                  ) : (
                    <span className="font-medium text-amber-400">{movie.vjName}</span>
                  )}
                  {movie.year && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{movie.year}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>Luganda Translated</span>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    toggleSave({
                      kind: 'movie',
                      slug: movie.slug,
                      title: movie.title,
                      poster: movie.poster,
                      vjName: movie.vjName,
                      vjSlug: movie.vjSlug,
                    })
                  }
                  className={`inline-flex h-10 items-center gap-2 rounded-lg border px-4 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    saved
                      ? 'border-amber-400/40 bg-amber-400/15 text-amber-300'
                      : 'border-white/15 bg-white/[0.04] text-[#F4F4F6] hover:border-amber-400/40'
                  }`}
                >
                  <Bookmark className={`h-3.5 w-3.5 ${saved ? 'fill-current' : ''}`} />
                  <span>{saved ? 'In Watchlist' : 'Save to Watchlist'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-4 text-xs font-semibold text-[#F4F4F6] transition-colors hover:border-white/30 whitespace-nowrap shrink-0"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-amber-400" />
                      <span>Link Copied</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="h-3.5 w-3.5" />
                      <span>Share</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="mt-6 border-t border-white/[0.08] pt-6">
              <h2 className="font-display text-sm font-semibold text-zinc-200">
                Synopsis
              </h2>
              <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-zinc-300">
                {movie.synopsis}
              </p>
            </div>
          </div>
        </div>

        {/* More by same VJ */}
        {moreByVj.length > 0 && (
          <section className="mt-14">
            <div className="mb-5 flex items-baseline justify-between border-b border-white/[0.07] pb-3">
              <h2 className="font-display text-xl font-bold text-[#F4F4F6]">
                More by {movie.vjName}
              </h2>
              {movie.vjSlug && (
                <Link
                  to={`/vj/${movie.vjSlug}`}
                  className="text-xs font-semibold text-amber-400 hover:text-amber-300"
                >
                  View VJ Profile
                </Link>
              )}
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {moreByVj.slice(0, 6).map((item) => (
                <MovieCard key={item.slug} movie={item} />
              ))}
            </div>
          </section>
        )}

        {/* Related Movies */}
        {related.length > 0 && (
          <section className="mt-14">
            <div className="mb-5 border-b border-white/[0.07] pb-3">
              <h2 className="font-display text-xl font-bold text-[#F4F4F6]">
                More Translated Movies
              </h2>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {related.slice(0, 6).map((item) => (
                <MovieCard key={item.slug} movie={item} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
