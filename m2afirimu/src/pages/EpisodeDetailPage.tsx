import { apiUrl } from '../lib/api';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { EpisodeItem, SeriesItem, VideoSource } from '../types/catalog';
import { PosterImage } from '../components/PosterImage';
import { CatalogError } from '../components/CatalogStates';
import { VideoPlayerStage } from '../components/VideoPlayerStage';

export function EpisodeDetailPage() {
  const { slug = '' } = useParams();
  const [episode, setEpisode] = useState<EpisodeItem | null>(null);
  const [series, setSeries] = useState<SeriesItem | null>(null);
  const [sources, setSources] = useState<VideoSource[]>([]);
  const [prevEp, setPrevEp] = useState<EpisodeItem | null>(null);
  const [nextEp, setNextEp] = useState<EpisodeItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadEpisode = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch(apiUrl(`/api/episode/${encodeURIComponent(slug)}`));
      if (!res.ok) throw new Error('Episode could not be loaded.');
      const data = (await res.json()) as {
        episode: EpisodeItem;
        series: SeriesItem;
        sources: VideoSource[];
        prevEpisode: EpisodeItem | null;
        nextEpisode: EpisodeItem | null;
      };
      setEpisode(data.episode);
      setSeries(data.series);
      setSources(data.sources || []);
      setPrevEp(data.prevEpisode);
      setNextEp(data.nextEpisode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load episode.');
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadEpisode();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [loadEpisode]);

  if (loading) {
    return (
      <div className="mx-auto max-w-[1380px] px-4 py-10 sm:px-6 lg:px-8">
        <div className="h-5 w-48 animate-pulse rounded bg-[#151823]" />
        <div className="mt-6 aspect-video w-full animate-pulse rounded-2xl bg-[#11131A]" />
      </div>
    );
  }

  if (error || !episode || !series) {
    return (
      <div className="mx-auto max-w-[1380px] px-4 py-12 sm:px-6 lg:px-8">
        <CatalogError message={error || 'Episode not found.'} onRetry={loadEpisode} />
      </div>
    );
  }

  const seasonObj =
    series.seasons?.find((s) => s.seasonNumber === episode.seasonNumber) ||
    series.seasons?.[0];

  return (
    <div className="mx-auto max-w-[1380px] px-4 py-8 pb-16 sm:px-6 lg:px-8">
      {/* Breadcrumb */}
      <div className="mb-5 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
        <Link to="/series" className="hover:text-amber-400 transition-colors">
          Series
        </Link>
        <span aria-hidden="true">/</span>
        <Link
          to={`/series/${series.slug}`}
          className="hover:text-amber-400 transition-colors truncate max-w-[200px]"
        >
          {series.title}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-zinc-200">{episode.title}</span>
      </div>

      {/* Episode Screening Stage */}
      <VideoPlayerStage
        title={`${series.title} · ${episode.title}`}
        subtitle={`Season ${episode.seasonNumber} · ${series.vjName}`}
        poster={episode.thumbnail}
        posterKind="episode"
        sources={sources}
        rightControls={
          <>
            {prevEp && (
              <Link
                to={`/episode/${prevEp.slug}`}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-amber-400/40 whitespace-nowrap shrink-0"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Previous</span>
              </Link>
            )}
            {nextEp && (
              <Link
                to={`/episode/${nextEp.slug}`}
                className="inline-flex h-9 items-center gap-1 rounded-lg bg-amber-400 px-3 text-xs font-semibold text-[#08090C] transition-colors hover:bg-amber-300 whitespace-nowrap shrink-0"
              >
                <span>Next Episode</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </>
        }
      />

      {/* Episode Metadata & Season Drawer */}
      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#F4F4F6] sm:text-3xl">
            {series.title} — {episode.title}
          </h1>
          <div className="mt-2 flex items-center gap-2 text-sm text-zinc-400">
            <Link
              to={`/series/${series.slug}`}
              className="font-medium text-amber-400 hover:underline"
            >
              All Seasons
            </Link>
            <span aria-hidden="true">·</span>
            <span>Season {episode.seasonNumber}</span>
            <span aria-hidden="true">·</span>
            {series.vjSlug ? (
              <Link to={`/vj/${series.vjSlug}`} className="hover:text-zinc-200">
                {series.vjName}
              </Link>
            ) : (
              <span>{series.vjName}</span>
            )}
          </div>
          <p className="mt-4 text-sm leading-relaxed text-zinc-300">
            {series.synopsis}
          </p>
        </div>

        <div className="lg:col-span-7">
          {seasonObj && (
            <div className="rounded-xl border border-white/[0.08] bg-[#11131A] p-4">
              <h2 className="mb-3 font-display text-sm font-semibold text-zinc-200">
                {seasonObj.label} Episodes
              </h2>
              <div className="grid max-h-[360px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                {seasonObj.episodes.map((ep) => {
                  const active = ep.slug === episode.slug;
                  return (
                    <Link
                      key={ep.slug}
                      to={`/episode/${ep.slug}`}
                      className={`flex items-center gap-3 rounded-lg border p-2 transition-colors ${
                        active
                          ? 'border-amber-400/50 bg-amber-400/10'
                          : 'border-white/[0.06] bg-[#0B0D12] hover:border-white/20'
                      }`}
                    >
                      <div className="h-12 w-20 shrink-0 overflow-hidden rounded bg-[#141722]">
                        <PosterImage
                          src={ep.thumbnail}
                          alt={ep.title}
                          kind="episode"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`truncate text-xs font-semibold ${
                            active ? 'text-amber-400' : 'text-zinc-200'
                          }`}
                        >
                          {ep.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
                          Season {ep.seasonNumber}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
