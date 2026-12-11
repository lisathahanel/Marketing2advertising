import React, {useCallback, useEffect, useState} from 'react';
import {Link, useParams} from 'react-router-dom';
import {ChevronLeft, Film, Play} from 'lucide-react';
import {FirimuPlayer} from '../components/FirimuPlayer.tsx';
import {PosterImage} from '../components/PosterImage.tsx';
import type {MoviePart} from '../lib/bloggerParser.ts';

function apiAsset(path: string, source: string): string {
  if (!path || source !== 'vjs') return path;
  if (/^https?:\/\//i.test(path)) {
    try {
      const url = new URL(path);
      if (url.origin === window.location.origin && url.pathname.startsWith('/api/')) {
        url.pathname = `/vjs${url.pathname}`;
      }
      return url.toString();
    } catch {
      return path;
    }
  }
  return path.startsWith('/api/') ? `/vjs${path}` : path;
}

async function fetchApiJson<T>(url: string): Promise<T> {
  let lastError: unknown = new Error('The M2A playback service is temporarily unavailable.');
  for (let attempt = 0; attempt < 3; attempt += 1) {
    let response: Response;
    try {
      response = await fetch(url, {headers: {Accept: 'application/json'}});
    } catch (error) {
      lastError = error;
      if (attempt === 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 450 * (attempt + 1)));
      continue;
    }

    if (response.ok) return await response.json() as T;
    const transient = [429, 500, 502, 503, 504].includes(response.status);
    const error = new Error(`Playback service returned ${response.status}.`);
    if (!transient || attempt === 2) throw error;
    lastError = error;
    await new Promise((resolve) => setTimeout(resolve, 450 * (attempt + 1)));
  }
  throw lastError;
}

interface StreamSource { url: string; quality?: string; type?: string; size?: number }
interface M2AMovie { slug: string; title: string; poster: string; vjName: string; year?: string; synopsis?: string; sources?: StreamSource[] }
interface M2AEpisode { id: string; slug: string; title: string; seasonNumber: number; episodeNumber: number; thumbnail: string }
interface M2ASeason { seasonNumber: number; label: string; episodes: M2AEpisode[] }
interface M2ASeries { slug: string; title: string; poster: string; vjName: string; synopsis?: string; seasons?: M2ASeason[] }
interface MovieResponse { movie: M2AMovie }
interface SeriesResponse { series: M2ASeries }
interface EpisodeResponse { episode: M2AEpisode; sources?: StreamSource[] }

function toParts(sources: StreamSource[] | undefined, poster: string, title: string, sourceMode: string): MoviePart[] {
  const seen = new Set<string>();
  const uniqueSources = (sources || []).filter((source) => {
    if (!source.url) return false;
    try {
      const normalized = new URL(source.url, window.location.origin);
      normalized.hash = '';
      const key = normalized.toString();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    } catch {
      return false;
    }
  });

  return uniqueSources.map((source, index) => {
    const kind = (source.type || source.url).toLowerCase();
    const sourceType: MoviePart['sourceType'] =
      kind.includes('iframe') || kind.includes('embed') ? 'iframe' :
      kind.includes('youtube') || source.url.includes('youtube.com') || source.url.includes('youtu.be') ? 'youtube' : 'video';
    const label = source.quality || source.type || (index === 0 ? 'Main Stream' : `Stream ${index + 1}`);
    return {
      index: index + 1,
      partNumber: index + 1,
      title: `${title} — ${label}`,
      label,
      url: apiAsset(source.url, sourceMode),
      sourceType,
      posterUrl: poster,
    };
  });
}

export const M2ADetailPage: React.FC = () => {
  const {source = 'm2a', kind = 'movie', slug = ''} = useParams<{source: string; kind: string; slug: string}>();
  const API = source === 'vjs' ? '/vjs/api' : '/m2afirimu/api';
  const isSeries = kind === 'series';
  const [movie, setMovie] = useState<M2AMovie | null>(null);
  const [series, setSeries] = useState<M2ASeries | null>(null);
  const [activeEpisode, setActiveEpisode] = useState<M2AEpisode | null>(null);
  const [parts, setParts] = useState<MoviePart[]>([]);
  const [activeSourceIndex, setActiveSourceIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const activePart = parts[activeSourceIndex] ?? null;
  const poster = series?.poster || movie?.poster || activeEpisode?.thumbnail || '';

  const loadEpisode = useCallback(async (episode: M2AEpisode, posterUrl: string) => {
    const normalizedEpisode = {...episode, thumbnail: apiAsset(episode.thumbnail, source)};
    setActiveEpisode(normalizedEpisode);
    setParts([]);
    setActiveSourceIndex(0);
    setError('');
    try {
      const data = await fetchApiJson<EpisodeResponse>(`${API}/episode/${encodeURIComponent(episode.slug)}`);
      setParts(toParts(data.sources, posterUrl, episode.title, source));
      setActiveSourceIndex(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load this episode.');
    }
  }, [API, source]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setMovie(null);
    setSeries(null);
    setActiveEpisode(null);
    setParts([]);
    setActiveSourceIndex(0);
    const endpoint = isSeries ? 'series' : 'movie';
    fetchApiJson<MovieResponse | SeriesResponse>(`${API}/${endpoint}/${encodeURIComponent(slug)}`)
      .then(async (data) => {
        if (!active) return;
        if (!isSeries) {
          const found = (data as MovieResponse).movie;
          const normalizedMovie = {...found, poster: apiAsset(found.poster, source)};
          setMovie(normalizedMovie);
          setParts(toParts(found.sources, normalizedMovie.poster, found.title, source));
          setActiveSourceIndex(0);
        } else {
          const rawSeries = (data as SeriesResponse).series;
          const found = {...rawSeries, poster: apiAsset(rawSeries.poster, source)};
          setSeries(found);
          const first = found.seasons?.flatMap((season) => season.episodes)[0];
          if (first) await loadEpisode(first, found.poster);
        }
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load this title.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isSeries, slug, loadEpisode, source]);

  const handleSourceError = useCallback((): boolean => {
    if (activeSourceIndex + 1 >= parts.length) return false;
    setActiveSourceIndex((index) => Math.min(index + 1, parts.length - 1));
    return true;
  }, [activeSourceIndex, parts.length]);

  const title = series?.title || movie?.title || 'Loading title';
  const vjName = series?.vjName || movie?.vjName || 'M2A Featured VJ';
  const synopsis = series?.synopsis || movie?.synopsis || '';
  const playerMoviePath = activeEpisode ? `m2a:episode:${activeEpisode.slug}` : `m2a:movie:${slug}`;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <Link to="/" className="mb-5 inline-flex items-center gap-1.5 text-sm text-[#A4A9B8] hover:text-white">
        <ChevronLeft className="h-4 w-4" /> Back to Firimu
      </Link>
      {loading ? (
        <div className="aspect-video w-full animate-pulse rounded-2xl bg-[#0E111E]" />
      ) : error && !movie && !series ? (
        <div className="rounded-xl border border-white/10 bg-[#0E111E] p-8 text-center text-white">{error}</div>
      ) : (
        <>
          <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_260px]">
            <div className="min-w-0">
              <FirimuPlayer
                moviePathname={playerMoviePath}
                movieSlug={activeEpisode?.slug || slug}
                movieTitle={activeEpisode?.title || title}
                part={activePart}
                fallbackPoster={poster}
                autoResume
                onSourceError={handleSourceError}
              />
              {error && <p className="mt-3 text-sm text-amber-300">{error}</p>}
              <h1 className="mt-5 font-display text-2xl font-bold text-white sm:text-3xl">{title}</h1>
              <p className="mt-2 text-sm text-[#A4A9B8]">{vjName}{movie?.year ? ` · ${movie.year}` : ''}</p>
              {synopsis && <p className="mt-4 max-w-4xl text-sm leading-7 text-[#D0D3DC]">{synopsis}</p>}
              {!activePart && !loading && !error && (
                <p className="mt-4 text-sm text-[#A4A9B8]">No playable stream is currently available for this title.</p>
              )}
            </div>
            <aside className="min-w-0">
              <div className="overflow-hidden rounded-xl border border-white/10 bg-[#0E111E]">
                <div className="aspect-[2/3]">
                  <PosterImage src={poster} alt={title} className="h-full w-full object-cover" />
                </div>
                <div className="p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white"><Film className="h-4 w-4" /> {isSeries ? 'Series' : 'Movie'}</div>
                  <p className="mt-2 text-xs text-[#A4A9B8]">Playing directly inside Marketing2Advertising Firimu</p>
                </div>
              </div>
            </aside>
          </section>
          {isSeries && series?.seasons?.map((season) => (
            <section key={season.seasonNumber} className="mt-8">
              <h2 className="mb-3 font-display text-lg font-bold text-white">{season.label}</h2>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {season.episodes.map((episode) => (
                  <button key={episode.slug} type="button" onClick={() => void loadEpisode(episode, series.poster)}
                    className={`flex min-h-14 items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors ${activeEpisode?.slug === episode.slug ? 'border-[#0483EE] bg-[#0063E5]/15' : 'border-white/10 bg-[#0E111E] hover:border-white/30'}`}>
                    <Play className="h-4 w-4 shrink-0 text-[#0483EE]" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-white">{episode.title}</span>
                      <span className="text-xs text-[#A4A9B8]">S{episode.seasonNumber} · Episode {episode.episodeNumber}</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </>
      )}
    </main>
  );
};
