import { Link } from 'react-router-dom';
import { Play } from 'lucide-react';
import type { MovieItem, SeriesItem, VjItem } from '../types/catalog';
import { prefetchJson } from '../lib/apiCache';
import { PosterImage } from './PosterImage';

export function MovieCard({ movie }: { movie: MovieItem }) {
  const warmDetail = () => {
    prefetchJson(`/api/movie/${encodeURIComponent(movie.slug)}`, 30_000);
  };

  return (
    <Link
      to={`/movie/${movie.slug}`}
      onMouseEnter={warmDetail}
      onFocus={warmDetail}
      onTouchStart={warmDetail}
      className="group block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-xl"
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl border border-white/[0.07] bg-[#12151E]">
        <PosterImage
          src={movie.poster}
          alt={movie.title}
          kind="movie"
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent opacity-60 transition-opacity duration-200 group-hover:opacity-90" />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-400 text-[#08090C] shadow-lg transition-transform duration-200 group-hover:scale-105">
            <Play className="ml-0.5 h-5 w-5 fill-current" />
          </span>
        </div>
      </div>

      <div className="mt-2.5 px-0.5">
        <h3 className="truncate font-display text-[15px] font-semibold leading-snug text-[#F4F4F6] transition-colors group-hover:text-amber-400">
          {movie.title}
        </h3>
        <div className="mt-1 flex items-center gap-1.5 truncate text-xs text-zinc-400">
          <span className="truncate">{movie.vjName}</span>
          {movie.year && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums shrink-0">{movie.year}</span>
            </>
          )}
        </div>
      </div>
    </Link>
  );
}

export function SeriesCard({ series }: { series: SeriesItem }) {
  const warmDetail = () => {
    prefetchJson(`/api/series/${encodeURIComponent(series.slug)}`, 60_000);
  };

  return (
    <Link
      to={`/series/${series.slug}`}
      onMouseEnter={warmDetail}
      onFocus={warmDetail}
      onTouchStart={warmDetail}
      className="group block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-xl"
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl border border-white/[0.07] bg-[#12151E]">
        <PosterImage
          src={series.poster}
          alt={series.title}
          kind="series"
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent opacity-60 transition-opacity duration-200 group-hover:opacity-90" />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-400 text-[#08090C] shadow-lg transition-transform duration-200 group-hover:scale-105">
            <Play className="ml-0.5 h-5 w-5 fill-current" />
          </span>
        </div>
      </div>

      <div className="mt-2.5 px-0.5">
        <h3 className="truncate font-display text-[15px] font-semibold leading-snug text-[#F4F4F6] transition-colors group-hover:text-amber-400">
          {series.title}
        </h3>
        <div className="mt-1 flex items-center gap-1.5 truncate text-xs text-zinc-400">
          <span className="truncate">{series.vjName}</span>
          <span aria-hidden="true">·</span>
          <span className="shrink-0">{series.genre || 'Series'}</span>
        </div>
      </div>
    </Link>
  );
}

export function VjCard({ vj }: { vj: VjItem }) {
  const totalCount = vj.movieCount + vj.seriesCount;
  const warmDetail = () => {
    prefetchJson(`/api/vj/${encodeURIComponent(vj.slug)}`, 60_000);
  };

  return (
    <Link
      to={`/vj/${vj.slug}`}
      onMouseEnter={warmDetail}
      onFocus={warmDetail}
      onTouchStart={warmDetail}
      className="group flex items-center gap-4 rounded-xl border border-white/[0.07] bg-[#11131A] p-3.5 transition-colors duration-200 hover:border-amber-400/40 hover:bg-[#161923] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
    >
      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#0B0D12]">
        <PosterImage
          src={vj.avatar}
          alt={vj.name}
          kind="vj"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="truncate font-display text-[15px] font-semibold text-[#F4F4F6] transition-colors group-hover:text-amber-400">
          {vj.name}
        </h3>
        <p className="mt-1 truncate text-xs text-zinc-400 tabular-nums">
          {totalCount > 0
            ? `${vj.movieCount} Movies · ${vj.seriesCount} Series`
            : 'View VJ Collection'}
        </p>
      </div>
    </Link>
  );
}
