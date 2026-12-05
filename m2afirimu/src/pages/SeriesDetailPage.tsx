import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Bookmark, Check, ChevronLeft, Play, Share2 } from 'lucide-react';
import type { SeriesItem } from '../types/catalog';
import { fetchJsonCached, getCachedJson, prefetchJson } from '../lib/apiCache';
import { PosterImage } from '../components/PosterImage';
import { SeriesCard } from '../components/MediaCard';
import { CatalogError } from '../components/CatalogStates';
import { useWatchlist } from '../hooks/useWatchlist';

interface SeriesDetailResponse {
  series: SeriesItem;
  relatedSeries: SeriesItem[];
}

export function SeriesDetailPage() {
  const { slug = '' } = useParams();
  const detailUrl = slug ? `/api/series/${encodeURIComponent(slug)}` : '';
  const initialCached = detailUrl ? getCachedJson<SeriesDetailResponse>(detailUrl) : null;

  const navigate = useNavigate();
  const [series, setSeries] = useState<SeriesItem | null>(initialCached?.series ?? null);
  const [relatedSeries, setRelatedSeries] = useState<SeriesItem[]>(
    initialCached?.relatedSeries ?? []
  );
  const [activeSeason, setActiveSeason] = useState<number>(
    initialCached?.series.seasons?.[0]?.seasonNumber ?? 1
  );
  const [loading, setLoading] = useState(!initialCached);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const { isSaved, toggleSave } = useWatchlist();

  const loadSeries = useCallback(async () => {
    if (!detailUrl) return;
    const cached = getCachedJson<SeriesDetailResponse>(detailUrl);
    if (cached) {
      setSeries(cached.series);
      setRelatedSeries(cached.relatedSeries);
      if (cached.series.seasons && cached.series.seasons.length > 0) {
        setActiveSeason(cached.series.seasons[0].seasonNumber);
      }
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await fetchJsonCached<SeriesDetailResponse>(detailUrl, {
        ttlMs: 60_000,
        errorMessage: 'Series could not be loaded.',
      });
      setSeries(data.series);
      setRelatedSeries(data.relatedSeries);
      if (data.series.seasons && data.series.seasons.length > 0) {
        setActiveSeason(data.series.seasons[0].seasonNumber);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load series.');
    } finally {
      setLoading(false);
    }
  }, [detailUrl]);

  useEffect(() => {
    loadSeries();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [loadSeries]);

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1380px] px-4 py-10 sm:px-6 lg:px-8">
        <div className="h-5 w-36 animate-pulse rounded bg-[#151823]" />
        <div className="mt-6 grid grid-cols-1 gap-8 md:grid-cols-12">
          <div className="aspect-[2/3] animate-pulse rounded-xl bg-[#11131A] md:col-span-3" />
          <div className="space-y-4 md:col-span-9">
            <div className="h-9 w-80 animate-pulse rounded bg-[#151823]" />
            <div className="h-24 w-full animate-pulse rounded bg-[#11131A]" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !series) {
    return (
      <div className="mx-auto max-w-[1380px] px-4 py-12 sm:px-6 lg:px-8">
        <CatalogError message={error || 'Series not found.'} onRetry={loadSeries} />
      </div>
    );
  }

  const seasons = series.seasons || [];
  const currentSeason =
    seasons.find((s) => s.seasonNumber === activeSeason) || seasons[0];
  const saved = isSaved('series', series.slug);

  return (
    <div className="pb-16">
      {/* Header Banner */}
      <div className="border-b border-white/[0.08] bg-[#0B0D12]">
        <div className="mx-auto max-w-[1380px] px-4 py-8 sm:px-6 lg:px-8">
          <div className="mb-6 flex items-center gap-2 text-xs text-zinc-400">
            <Link
              to="/series"
              className="inline-flex items-center gap-1 transition-colors hover:text-amber-400"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Series</span>
            </Link>
            <span aria-hidden="true">/</span>
            <span className="truncate text-zinc-200">{series.title}</span>
          </div>

          <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
            <div className="md:col-span-3">
              <div className="aspect-[2/3] overflow-hidden rounded-xl border border-white/[0.08] bg-[#12151E]">
                <PosterImage
                  src={series.poster}
                  alt={series.title}
                  kind="series"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>

            <div className="flex flex-col justify-center md:col-span-9">
              <h1 className="font-display text-3xl font-bold tracking-tight text-[#F4F4F6] sm:text-4xl">
                {series.title}
              </h1>

              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-sm text-zinc-400">
                {series.vjSlug ? (
                  <Link
                    to={`/vj/${series.vjSlug}`}
                    className="font-medium text-amber-400 hover:underline"
                  >
                    {series.vjName}
                  </Link>
                ) : (
                  <span className="font-medium text-amber-400">{series.vjName}</span>
                )}
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {seasons.length} {seasons.length === 1 ? 'Season' : 'Seasons'}
                </span>
                {series.genre && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{series.genre}</span>
                  </>
                )}
              </div>

              <p className="mt-5 max-w-3xl text-[15px] leading-relaxed text-zinc-300">
                {series.synopsis}
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                {series.firstEpisodeSlug && (
                  <button
                    type="button"
                    onMouseEnter={() =>
                      prefetchJson(`/api/episode/${encodeURIComponent(series.firstEpisodeSlug!)}`, 30_000)
                    }
                    onClick={() => navigate(`/episode/${series.firstEpisodeSlug}`)}
                    className="inline-flex h-11 items-center gap-2 rounded-lg bg-amber-400 px-5 text-sm font-semibold text-[#08090C] transition-colors hover:bg-amber-300 whitespace-nowrap shrink-0"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Watch Episode 1</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    toggleSave({
                      kind: 'series',
                      slug: series.slug,
                      title: series.title,
                      poster: series.poster,
                      vjName: series.vjName,
                      vjSlug: series.vjSlug,
                    })
                  }
                  className={`inline-flex h-11 items-center gap-2 rounded-lg border px-4 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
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
                  className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-4 text-xs font-semibold text-[#F4F4F6] transition-colors hover:border-white/30 whitespace-nowrap shrink-0"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-amber-400" />
                      <span>Copied</span>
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
          </div>
        </div>
      </div>

      {/* Season Tabs & Episodes */}
      <div className="mx-auto max-w-[1380px] px-4 pt-10 sm:px-6 lg:px-8">
        {seasons.length > 0 && (
          <section>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
              <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-white/10 bg-[#11131A] p-1">
                {seasons.map((season) => (
                  <button
                    key={season.seasonNumber}
                    type="button"
                    onClick={() => setActiveSeason(season.seasonNumber)}
                    className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      activeSeason === season.seasonNumber
                        ? 'bg-amber-400 text-[#08090C]'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    {season.label}
                  </button>
                ))}
              </div>

              {currentSeason && (
                <p className="font-mono text-xs text-zinc-400 tabular-nums">
                  {currentSeason.episodes.length} episodes
                </p>
              )}
            </div>

            {currentSeason && (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {currentSeason.episodes.map((ep) => (
                  <Link
                    key={ep.slug}
                    to={`/episode/${ep.slug}`}
                    onMouseEnter={() =>
                      prefetchJson(`/api/episode/${encodeURIComponent(ep.slug)}`, 30_000)
                    }
                    className="group block overflow-hidden rounded-xl border border-white/[0.07] bg-[#11131A] transition-colors hover:border-amber-400/40"
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-[#0A0B0F]">
                      <PosterImage
                        src={ep.thumbnail}
                        alt={ep.title}
                        kind="episode"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                      <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-amber-400 text-[#08090C] shadow-lg">
                          <Play className="ml-0.5 h-4 w-4 fill-current" />
                        </span>
                      </div>
                    </div>
                    <div className="p-3.5">
                      <h3 className="truncate font-display text-sm font-semibold text-[#F4F4F6] group-hover:text-amber-400">
                        {ep.title}
                      </h3>
                      <p className="mt-1 text-xs text-zinc-400 tabular-nums">
                        Season {ep.seasonNumber} · {series.vjName}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Related Series */}
        {relatedSeries.length > 0 && (
          <section className="mt-14">
            <div className="mb-5 border-b border-white/[0.07] pb-3">
              <h2 className="font-display text-xl font-bold text-[#F4F4F6]">
                More Series
              </h2>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {relatedSeries.slice(0, 6).map((item) => (
                <SeriesCard key={item.slug} series={item} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
