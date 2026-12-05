import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Play, Search } from 'lucide-react';
import type { HomeCatalogData } from '../types/catalog';
import { fetchJsonCached, getCachedJson } from '../lib/apiCache';
import { MovieCard, SeriesCard, VjCard } from '../components/MediaCard';
import {
  CatalogError,
  CatalogGridSkeleton,
  SourceAuthNotice,
} from '../components/CatalogStates';
import { PosterImage } from '../components/PosterImage';

const HERO_IMAGE = `${import.meta.env.BASE_URL}src/assets/images/m2a_cinema_hero_1796361797197.jpg`;
const STUDIO_IMAGE = `${import.meta.env.BASE_URL}src/assets/images/m2a_vj_studio_1796361797240.jpg`;

export function HomePage() {
  const cachedHome = getCachedJson<HomeCatalogData>('/api/home');
  const [data, setData] = useState<HomeCatalogData | null>(cachedHome);
  const [loading, setLoading] = useState(!cachedHome);
  const [error, setError] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const navigate = useNavigate();

  const loadHome = useCallback(async (bypassCache = false) => {
    const cached = !bypassCache ? getCachedJson<HomeCatalogData>('/api/home') : null;
    if (cached) {
      setData(cached);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const json = await fetchJsonCached<HomeCatalogData>('/api/home', {
        bypassCache,
        errorMessage: 'Failed to load catalog.',
      });
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach catalog.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHome();
  }, [loadHome]);

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    if (q) {
      navigate(`/search?q=${encodeURIComponent(q)}`);
    } else {
      navigate('/search');
    }
  };

  const spotlight = data?.featured?.[0];

  return (
    <div className="pb-16">
      {/* Split Hero Section */}
      <section className="border-b border-white/[0.08] bg-[#0B0D12]">
        <div className="mx-auto max-w-[1380px] px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
            {/* Left Typographic Anchor */}
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-xs font-medium tracking-wide text-amber-400">
                Luganda Translated Cinema · Curated VJs
              </p>
              <h1 className="mt-3 max-w-xl font-display text-4xl font-bold tracking-tight text-[#F4F4F6] sm:text-5xl">
                Every film, series, and VJ voice in one place.
              </h1>
              <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-zinc-300">
                Explore M2A FIRIMU for newly translated blockbusters, multi-season series,
                and dedicated Video Jockey collections—each opening in its own dedicated screen.
              </p>

              {/* Quick Catalog Search */}
              <form
                onSubmit={handleHeroSearch}
                className="mt-7 flex max-w-md items-center gap-2"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="search"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search title, series, or VJ..."
                    aria-label="Search M2A FIRIMU catalog"
                    className="h-11 w-full rounded-lg border border-white/10 bg-[#131620] pl-10 pr-4 text-sm text-[#F4F4F6] placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex h-11 items-center justify-center rounded-lg bg-amber-400 px-5 text-sm font-semibold text-[#08090C] transition-colors hover:bg-amber-300 whitespace-nowrap shrink-0"
                >
                  Search
                </button>
              </form>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  to="/movies"
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-4 text-xs font-semibold text-[#F4F4F6] transition-colors hover:border-amber-400/50 hover:text-amber-400 whitespace-nowrap shrink-0"
                >
                  <span>Browse Movies</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  to="/series"
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-4 text-xs font-semibold text-[#F4F4F6] transition-colors hover:border-amber-400/50 hover:text-amber-400 whitespace-nowrap shrink-0"
                >
                  <span>Explore Series</span>
                </Link>
                <Link
                  to="/vjs"
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-4 text-xs font-semibold text-[#F4F4F6] transition-colors hover:border-amber-400/50 hover:text-amber-400 whitespace-nowrap shrink-0"
                >
                  <span>All VJs</span>
                </Link>
              </div>
            </div>

            {/* Right Visual Showcase Container */}
            <div className="relative min-h-[280px] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#12151E] lg:col-span-6 lg:min-h-[380px]">
              <img
                src={HERO_IMAGE}
                alt="M2A FIRIMU screening room"
                fetchPriority="high"
                decoding="async"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#08090C] via-[#08090C]/35 to-transparent" />

              {spotlight && (
                <Link
                  to={`/movie/${spotlight.slug}`}
                  className="group absolute bottom-4 left-4 right-4 flex items-center gap-4 rounded-xl border border-white/10 bg-[#0D0F15]/90 p-3.5 backdrop-blur-md transition-colors hover:border-amber-400/50"
                >
                  <div className="h-16 w-11 shrink-0 overflow-hidden rounded-md border border-white/10 bg-[#141824]">
                    <PosterImage
                      src={spotlight.poster}
                      alt={spotlight.title}
                      fetchPriority="high"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-medium text-amber-400">
                      Featured Premiere
                    </p>
                    <h2 className="truncate font-display text-base font-semibold text-[#F4F4F6] group-hover:text-amber-300">
                      {spotlight.title}
                    </h2>
                    <p className="truncate text-xs text-zinc-400">
                      {spotlight.vjName}
                      {spotlight.year ? ` · ${spotlight.year}` : ''}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-400 text-[#08090C] transition-transform group-hover:scale-105">
                    <Play className="ml-0.5 h-4 w-4 fill-current" />
                  </span>
                </Link>
              )}
            </div>
          </div>

          {/* Full-width 3-Column Metrics Strip */}
          {data && (
            <div className="mt-8 grid grid-cols-3 divide-x divide-white/[0.08] rounded-xl border border-white/[0.08] bg-[#11131A]">
              <Link
                to="/movies"
                className="px-4 py-4 transition-colors hover:bg-white/[0.03] sm:px-6"
              >
                <p className="font-mono text-xl font-semibold text-[#F4F4F6] tabular-nums sm:text-2xl">
                  {data.stats.moviesCount}+
                </p>
                <p className="mt-0.5 text-xs text-zinc-400">Translated Movies</p>
              </Link>
              <Link
                to="/series"
                className="px-4 py-4 transition-colors hover:bg-white/[0.03] sm:px-6"
              >
                <p className="font-mono text-xl font-semibold text-[#F4F4F6] tabular-nums sm:text-2xl">
                  {data.stats.seriesCount}+
                </p>
                <p className="mt-0.5 text-xs text-zinc-400">Multi-Season Series</p>
              </Link>
              <Link
                to="/vjs"
                className="px-4 py-4 transition-colors hover:bg-white/[0.03] sm:px-6"
              >
                <p className="font-mono text-xl font-semibold text-[#F4F4F6] tabular-nums sm:text-2xl">
                  {data.stats.vjsCount}
                </p>
                <p className="mt-0.5 text-xs text-zinc-400">Featured VJs</p>
              </Link>
            </div>
          )}
        </div>
      </section>

      <div className="mx-auto max-w-[1380px] space-y-16 px-4 pt-12 sm:px-6 lg:px-8">
        {loading && (
          <div className="space-y-12">
            <div>
              <div className="mb-5 h-7 w-56 animate-pulse rounded bg-[#141722]" />
              <CatalogGridSkeleton count={12} />
            </div>
          </div>
        )}

        {!loading && error && <CatalogError message={error} onRetry={() => loadHome(true)} />}

        {!loading && data?.requiresAuth && data.latestMovies.length === 0 && (
          <SourceAuthNotice onRetry={() => loadHome(true)} />
        )}

        {!loading && data && !data.requiresAuth && (
          <>
            {/* Section 1: Latest & Trending Movies */}
            <section>
              <div className="mb-6 flex items-baseline justify-between gap-4 border-b border-white/[0.07] pb-3.5">
                <div>
                  <h2 className="font-display text-2xl font-bold tracking-tight text-[#F4F4F6]">
                    Latest Translated Movies
                  </h2>
                  <p className="mt-1 text-xs text-zinc-400">
                    Fresh releases narrated by Uganda’s top Video Jockeys
                  </p>
                </div>
                <Link
                  to="/movies"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400 transition-colors hover:text-amber-300 whitespace-nowrap shrink-0"
                >
                  <span>View All Movies</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {data.latestMovies.slice(0, 12).map((movie) => (
                  <MovieCard key={movie.slug} movie={movie} />
                ))}
              </div>
            </section>

            {/* Section 2: Featured Series */}
            <section>
              <div className="mb-6 flex items-baseline justify-between gap-4 border-b border-white/[0.07] pb-3.5">
                <div>
                  <h2 className="font-display text-2xl font-bold tracking-tight text-[#F4F4F6]">
                    Popular Series
                  </h2>
                  <p className="mt-1 text-xs text-zinc-400">
                    Complete seasons and episodes ready to browse
                  </p>
                </div>
                <Link
                  to="/series"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400 transition-colors hover:text-amber-300 whitespace-nowrap shrink-0"
                >
                  <span>View All Series</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {data.featuredSeries.slice(0, 12).map((series) => (
                  <SeriesCard key={series.slug} series={series} />
                ))}
              </div>
            </section>

            {/* Section 3: Featured Video Jockeys */}
            <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#11131A]">
                  <div className="aspect-[4/3] w-full overflow-hidden">
                    <img
                      src={STUDIO_IMAGE}
                      alt="M2A FIRIMU Voice Narration Studio"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="p-6">
                    <h2 className="font-display text-2xl font-bold tracking-tight text-[#F4F4F6]">
                      The Voices Behind Every Frame
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                      Choose your favorite Video Jockey to open their dedicated library of
                      Luganda-translated films and series.
                    </p>
                    <Link
                      to="/vjs"
                      className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-amber-400 px-4 text-xs font-semibold text-[#08090C] transition-colors hover:bg-amber-300"
                    >
                      <span>Explore All {data.stats.vjsCount} VJs</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-8">
                <div className="mb-5 flex items-baseline justify-between gap-4 border-b border-white/[0.07] pb-3.5">
                  <h2 className="font-display text-2xl font-bold tracking-tight text-[#F4F4F6]">
                    Top Video Jockeys
                  </h2>
                  <Link
                    to="/vjs"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400 transition-colors hover:text-amber-300 whitespace-nowrap shrink-0"
                  >
                    <span>Directory</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {data.topVjs.slice(0, 10).map((vj) => (
                    <VjCard key={vj.slug} vj={vj} />
                  ))}
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
