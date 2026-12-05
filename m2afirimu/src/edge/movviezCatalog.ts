import { load } from 'cheerio';
import type { EpisodeItem, HomeCatalogData, MovieItem, SeasonGroup, SeriesItem, VjItem, VideoSource } from '../types/catalog.ts';
import {
  MOVVIEZ_ORIGIN,
  fetchUpstreamHtml,
  isAllowedVideoHost,
  normalizeVjName,
  slugify,
  toAbsUpstreamImage,
} from '../shared/catalogCore.ts';

export interface MovviezKV {
  get<T = string>(key: string, options?: { type?: 'text' | 'json' }): Promise<T | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

export interface MovviezEnv {
  CATALOG?: MovviezKV;
  TOKEN_SECRET?: string;
  MOVVIEZ_PROXY_TOKEN?: string;
}

type Pair<T> = [string, T];
interface SeriesParams { title: string; category: string; }
interface CatalogState {
  version: number;
  movies: Pair<MovieItem>[];
  series: Pair<SeriesItem>[];
  vjs: Pair<VjItem>[];
  genres: string[];
  genreNameBySlug: Pair<string>[];
  vjNameBySlug: Pair<string>[];
  movieIdBySlug: Pair<string>[];
  seriesParamsBySlug: Pair<SeriesParams>[];
  episodeIdBySlug: Pair<string>[];
  episodes: Pair<EpisodeItem>[];
  movieOrderScore: Pair<number>[];
  seriesOrderScore: Pair<number>[];
  rawPosterUrlByKey: Pair<string>[];
  fullCrawlMoviePage: number;
  fullCrawlMovieMaxPage: number;
  fullCrawlSeriesPage: number;
  fullCrawlSeriesMaxPage: number;
  seriesSyncCursor?: number;
  lastLatestSyncAt?: number;
  lastFullCrawlAt?: number;
  lastVjSyncAt?: number;
  lastEpisodesFullSyncAt?: number;
  [key: string]: unknown;
}

type RegisterMedia = (url: string) => string;
type RegisterVideo = (url: string) => string;

const STATE_KEY = 'catalog-state-v1';
const PAGE_BATCH = 5;
const SERIES_BATCH = 8;

function emptyState(): CatalogState {
  return {
    version: 1, movies: [], series: [], vjs: [], genres: [],
    genreNameBySlug: [], vjNameBySlug: [], movieIdBySlug: [],
    seriesParamsBySlug: [], episodeIdBySlug: [], episodes: [],
    movieOrderScore: [], seriesOrderScore: [], rawPosterUrlByKey: [],
    fullCrawlMoviePage: 0, fullCrawlMovieMaxPage: 1,
    fullCrawlSeriesPage: 0, fullCrawlSeriesMaxPage: 1,
  };
}

async function readState(env: MovviezEnv): Promise<CatalogState | null> {
  if (!env.CATALOG) return null;
  try {
    const value = await env.CATALOG.get<unknown>(STATE_KEY, { type: 'json' });
    if (!value || typeof value !== 'object') return null;
    const state = value as CatalogState;
    if (!Array.isArray(state.movies) || !Array.isArray(state.series)) return null;
    return state;
  } catch {
    return null;
  }
}

async function saveState(env: MovviezEnv, state: CatalogState): Promise<void> {
  if (!env.CATALOG) return;
  await env.CATALOG.put(STATE_KEY, JSON.stringify(state));
}

function pairsToMap<T>(pairs: Pair<T>[] | undefined): Map<string, T> {
  return new Map(Array.isArray(pairs) ? pairs : []);
}

function mapToPairs<T>(map: Map<string, T>): Pair<T>[] {
  return [...map.entries()];
}

function text(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function stableHash(value: string): string {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0').slice(0, 6);
}

function absoluteUrl(raw: string, base = MOVVIEZ_ORIGIN): string {
  if (!raw) return '';
  try { return new URL(raw, base).toString(); } catch { return ''; }
}

function posterFromCard(card: ReturnType<ReturnType<typeof load>>): string {
  const img = card.find('img').first();
  const raw = img.attr('data-src') || img.attr('data-lazy-src') || img.attr('data-original') || img.attr('src') || '';
  return toAbsUpstreamImage(raw, MOVVIEZ_ORIGIN);
}

function findCard(anchor: ReturnType<ReturnType<typeof load>>): ReturnType<ReturnType<typeof load>> {
  let card = anchor;
  for (let depth = 0; depth < 5; depth += 1) {
    if (card.find('img').length > 0 || text(card.text()).length > 30) return card;
    card = card.parent();
    if (!card.length) break;
  }
  return anchor.parent();
}

function parseVj(raw: string, fallback = 'M2A Featured VJ'): string {
  const match = raw.match(/\bVJ\s+([A-Za-z0-9][A-Za-z0-9 .'-]{0,45})/i);
  return normalizeVjName(match ? 'VJ ' + match[1].replace(/[\]\[|,;].*$/, '').trim() : fallback);
}

function parseMovieTitle(raw: string): string {
  return text(raw
    .replace(/^\s*(?:download|watch|play)\s+/i, '')
    .replace(/\bby\s+VJ\s+[^|,[\]]+/i, '')
    .replace(/\[?\bVJ\s+[^\]]+\]?/i, '')
    .replace(/\b(?:19|20)\d{2}\b/g, '')
    .replace(/\bfree\s*$/i, '')
    .replace(/[|•–—-]\s*$/g, ''));
}

function getMaxPage(html: string): number {
  const $ = load(html);
  let max = 1;
  $('a[href*="page="]').each((_i, el) => {
    const href = $(el).attr('href') || '';
    try {
      const u = new URL(href, MOVVIEZ_ORIGIN);
      const n = Number(u.searchParams.get('page'));
      if (Number.isInteger(n) && n > max) max = n;
    } catch { /* ignore malformed pagination */ }
  });
  return max;
}

function parseMovieListing(
  html: string,
  state: CatalogState,
  pageNumber = 1,
  crawlOrderBase = 0,
): number {
  const $ = load(html);
  const movies = pairsToMap(state.movies);
  const ids = pairsToMap(state.movieIdBySlug);
  const scores = pairsToMap(state.movieOrderScore);
  const rawPosters = pairsToMap(state.rawPosterUrlByKey);
  let added = 0;
  const selectors = 'a[href*="player.php?id="],a[href*="movie.php?id="],a[href*="moviedetails.php?id="],a[href*="movie-details.php?id="]';
  $(selectors).each((_i, el) => {
    const a = $(el);
    let u: URL;
    try { u = new URL(a.attr('href') || '', MOVVIEZ_ORIGIN); } catch { return; }
    const id = u.searchParams.get('id') || '';
    if (!/^\d{1,12}$/.test(id)) return;
    const card = findCard(a);
    const img = card.find('img').first();
    const cardText = text(card.text());
    const headingText = text(card.find('h2,h3,h4').first().text());
    const candidates = [headingText, img.attr('alt') || '', a.attr('title') || '', cardText]
      .map(text)
      .filter((value) => value && !/^(?:watch|play|download|view details)$/i.test(value));
    const rawTitle = candidates[0] || cardText;
    const rawContext = rawTitle + ' ' + cardText;
    const title = parseMovieTitle(rawTitle);
    if (!title || title.length < 2) return;
    const vjName = parseVj(rawContext);
    const year = rawContext.match(/\b((?:19|20)\d{2})\b/)?.[1] || undefined;
    const rawPoster = posterFromCard(card);
    const slug = slugify(title) + '-' + id;
    const poster = rawPoster || (movies.get(slug)?.poster || '');
    const item: MovieItem = {
      ...(movies.get(slug) || {}),
      slug, title, poster, vjName, vjSlug: slugify(vjName) || 'featured-vj', year,
    };
    movies.set(slug, item);
    ids.set(slug, id);
    if (rawPoster) rawPosters.set('movie:' + slug, rawPoster);
    scores.set(slug, pageNumber === 1 ? Date.now() * 1000 - _i : crawlOrderBase - pageNumber * 1000 - _i);
    added += 1;
  });
  state.movies = mapToPairs(movies);
  state.movieIdBySlug = mapToPairs(ids);
  state.movieOrderScore = mapToPairs(scores);
  state.rawPosterUrlByKey = mapToPairs(rawPosters);
  return added;
}

function existingSeriesSlug(state: CatalogState, title: string, category: string): string {
  const params = pairsToMap(state.seriesParamsBySlug);
  for (const [slug, p] of params) {
    if (p.title.toLowerCase() === title.toLowerCase() && p.category.toLowerCase() === category.toLowerCase()) return slug;
  }
  return slugify(title) + '-' + stableHash(title.toLowerCase() + '|' + category.toLowerCase());
}

function parseSeriesListing(html: string, state: CatalogState, pageNumber = 1, crawlOrderBase = 0): number {
  const $ = load(html);
  const series = pairsToMap(state.series);
  const params = pairsToMap(state.seriesParamsBySlug);
  const scores = pairsToMap(state.seriesOrderScore);
  const rawPosters = pairsToMap(state.rawPosterUrlByKey);
  let added = 0;
  $('a[href*="seriesdetails.php"]').each((_i, el) => {
    const a = $(el);
    let u: URL;
    try { u = new URL(a.attr('href') || '', MOVVIEZ_ORIGIN); } catch { return; }
    const title = text(u.searchParams.get('title') || a.attr('title') || a.find('img').attr('alt') || a.text());
    const category = text(u.searchParams.get('category') || '');
    if (!title || !category) return;
    const slug = existingSeriesSlug(state, title, category);
    const card = findCard(a);
    const raw = [a.attr('title'), card.text()].join(' ');
    const vjName = parseVj(category, category);
    const poster = posterFromCard(card) || series.get(slug)?.poster || '';
    const item: SeriesItem = {
      ...(series.get(slug) || {}),
      slug, title, poster, vjName, vjSlug: slugify(vjName) || 'featured-vj',
      synopsis: series.get(slug)?.synopsis || undefined,
    };
    const year = raw.match(/\b((?:19|20)\d{2})\b/)?.[1];
    if (year && !item.synopsis) item.synopsis = '';
    series.set(slug, item);
    params.set(slug, { title, category });
    if (poster) rawPosters.set('series:' + slug, poster);
    scores.set(slug, pageNumber === 1 ? Date.now() * 1000 - _i : crawlOrderBase - pageNumber * 1000 - _i);
    added += 1;
  });
  state.series = mapToPairs(series);
  state.seriesParamsBySlug = mapToPairs(params);
  state.seriesOrderScore = mapToPairs(scores);
  state.rawPosterUrlByKey = mapToPairs(rawPosters);
  return added;
}

function buildVjs(state: CatalogState): VjItem[] {
  const counts = new Map<string, { name: string; movies: number; series: number; avatar: string }>();
  for (const [, m] of state.movies) {
    const slug = m.vjSlug || slugify(m.vjName);
    const item = counts.get(slug) || { name: m.vjName, movies: 0, series: 0, avatar: '' };
    item.movies += 1;
    if (!item.avatar && m.poster) item.avatar = m.poster;
    counts.set(slug, item);
  }
  for (const [, s] of state.series) {
    const slug = s.vjSlug || slugify(s.vjName);
    const item = counts.get(slug) || { name: s.vjName, movies: 0, series: 0, avatar: '' };
    item.series += 1;
    if (!item.avatar && s.poster) item.avatar = s.poster;
    counts.set(slug, item);
  }
  const existing = pairsToMap(state.vjs);
  for (const [slug, old] of existing) {
    if (!counts.has(slug)) counts.set(slug, { name: old.name, movies: old.movieCount || 0, series: old.seriesCount || 0, avatar: old.avatar || '' });
  }
  return [...counts.entries()]
    .map(([slug, v]) => ({
      slug, name: v.name, avatar: v.avatar,
      movieCount: v.movies, seriesCount: v.series,
    }))
    .sort((a, b) => b.movieCount + b.seriesCount - a.movieCount - a.seriesCount);
}

function stripProviderBrand(value: string | undefined, title = '', vjName = ''): string {
  let cleaned = text(value || '').replace(/\s*[-|]\s*Movviez\s*$/i, '');
  const suffix = ' - ' + title + ' By ' + vjName;
  if (title && vjName && cleaned.toLowerCase().endsWith(suffix.toLowerCase())) {
    cleaned = cleaned.slice(0, -suffix.length);
  }
  return text(cleaned);
}

function publicMovie(item: MovieItem, registerMedia: RegisterMedia): MovieItem {
  const poster = item.poster && /^https?:\/\//i.test(item.poster) ? registerMedia(item.poster) : item.poster;
  const synopsis = item.synopsis ? stripProviderBrand(item.synopsis, item.title, item.vjName) : item.synopsis;
  return { ...item, poster, synopsis };
}

function publicEpisode(item: EpisodeItem, registerMedia: RegisterMedia): EpisodeItem {
  const thumbnail = item.thumbnail && /^https?:\/\//i.test(item.thumbnail) ? registerMedia(item.thumbnail) : item.thumbnail;
  return { ...item, thumbnail };
}

function publicSeries(item: SeriesItem, registerMedia: RegisterMedia): SeriesItem {
  const poster = item.poster && /^https?:\/\//i.test(item.poster) ? registerMedia(item.poster) : item.poster;
  const seasons = item.seasons?.map((season) => ({
    ...season,
    episodes: season.episodes.map((episode) => publicEpisode(episode, registerMedia)),
  }));
  const synopsis = item.synopsis ? stripProviderBrand(item.synopsis, item.title, item.vjName) : item.synopsis;
  return { ...item, poster, seasons, synopsis };
}

function publicVj(item: VjItem, registerMedia: RegisterMedia): VjItem {
  const avatar = item.avatar && /^https?:\/\//i.test(item.avatar) ? registerMedia(item.avatar) : item.avatar;
  return { ...item, avatar };
}

function pageResponse<T>(items: T[], page: number, limit: number): { items: T[]; total: number; page: number; totalPages: number } {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(Math.max(page, 1), totalPages);
  return { items: items.slice((safePage - 1) * limit, safePage * limit), total, page: safePage, totalPages };
}

function ordered<T>(items: T[], scores: Pair<number>[] | undefined, sort: string, getTitle: (item: T) => string): T[] {
  if (sort === 'az') return items.sort((a, b) => getTitle(a).localeCompare(getTitle(b)));
  const scoreMap = pairsToMap(scores);
  return items.sort((a, b) => {
    const sa = scoreMap.get((a as { slug: string }).slug) || 0;
    const sb = scoreMap.get((b as { slug: string }).slug) || 0;
    return sort === 'old' ? sa - sb : sb - sa;
  });
}

function response(data: unknown, status = 200, cacheSeconds = 0): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': cacheSeconds ? 'public, max-age=30, s-maxage=' + cacheSeconds + ', stale-while-revalidate=120' : 'no-store',
    },
  });
}

async function fetchMovviez(path: string): Promise<{ ok: boolean; text: string; status: number }> {
  const result = await fetchUpstreamHtml(path, MOVVIEZ_ORIGIN + '/', MOVVIEZ_ORIGIN);
  return { ok: result.ok, text: result.text, status: result.status };
}

async function resolvePlayer(id: string, registerVideo: RegisterVideo): Promise<VideoSource[]> {
  const page = await fetchMovviez('/player.php?id=' + encodeURIComponent(id));
  if (!page.ok) return [];
  const $ = load(page.text);
  const found = new Map<string, { type: string; label: string; resolution: string }>();
  $('source,video').each((_i, el) => {
    const node = $(el);
    const raw = node.attr('src') || node.attr('data-src') || node.attr('data-video-src') || node.attr('data-file') || '';
    if (!raw) return;
    const absolute = absoluteUrl(raw);
    try {
      const u = new URL(absolute);
      if (!isAllowedVideoHost(u.hostname)) return;
      u.hash = '';
      found.set(u.toString(), {
        type: node.attr('type') || 'video/mp4',
        label: node.attr('label') || node.attr('data-quality') || '',
        resolution: node.attr('res') || node.attr('size') || '',
      });
    } catch { /* ignore invalid sources */ }
  });
  const searchable = page.text.replace(/\\u0026/gi, '&').replace(/\\\//g, '/');
  for (const match of searchable.matchAll(/https?:\/\/[^"'\\s<>]+/gi)) {
    const raw = match[0].replace(/[),;]+$/, '');
    if (!/secure\.php|\.mp4(?:\?|$)|\.m3u8(?:\?|$)/i.test(raw)) continue;
    try {
      const u = new URL(raw);
      if (isAllowedVideoHost(u.hostname)) found.set(u.toString(), { type: 'video/mp4', label: '', resolution: '' });
    } catch { /* ignore */ }
  }
  return [...found.entries()].map(([raw, meta]) => {
    const q = (raw + ' ' + meta.label + ' ' + meta.resolution).match(/(1080|720|480|360)p?/i);
    const size = q ? Number(q[1]) : 720;
    return { url: registerVideo(raw), quality: q ? q[1] + 'p' : 'HD MP4', size, type: meta.type };
  }).sort((a, b) => b.size - a.size);
}

function parseSeasonLinks(html: string): Array<{ path: string; seasonNumber: number; label: string }> {
  const $ = load(html);
  const seasons = new Map<number, { path: string; seasonNumber: number; label: string }>();
  $('a[href*="episodes.php"]').each((_i, el) => {
    const href = $(el).attr('href') || '';
    try {
      const u = new URL(href, MOVVIEZ_ORIGIN);
      const n = Number(u.searchParams.get('season') || 1);
      if (!Number.isInteger(n) || n < 1) return;
      seasons.set(n, { path: u.pathname + u.search, seasonNumber: n, label: text($(el).text()) || 'Season ' + n });
    } catch { /* ignore */ }
  });
  return [...seasons.values()].sort((a, b) => a.seasonNumber - b.seasonNumber);
}

function parseEpisodesPage(
  html: string,
  series: SeriesItem,
  seasonNumber: number,
): EpisodeItem[] {
  const $ = load(html);
  const episodes: EpisodeItem[] = [];
  const seen = new Set<string>();
  $('a[href*="player.php?id="],a[href*="gotodown.php?id="]').each((_i, el) => {
    const a = $(el);
    try {
      const u = new URL(a.attr('href') || '', MOVVIEZ_ORIGIN);
      const id = u.searchParams.get('id') || '';
      if (!/^\d{1,12}$/.test(id) || seen.has(id)) return;
      const card = findCard(a);
      const cardText = text(card.text());
      const rawTitle = text(a.attr('title') || a.text() || cardText);
      const epMatch = (rawTitle + ' ' + cardText).match(/\b(?:episode|ep\.?)\s*0*(\d+)\b/i);
      const episodeNumber = epMatch ? Number(epMatch[1]) : episodes.length + 1;
      const cleanTitle = rawTitle.replace(/\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2},\s+\d{4}$/i, '').trim();
      const title = cleanTitle && cleanTitle.length < 100 ? cleanTitle : 'Episode ' + episodeNumber;
      const poster = posterFromCard(card) || series.poster;
      const slug = series.slug + '-s' + seasonNumber + 'e' + episodeNumber + '-p' + id;
      episodes.push({
        id, slug, title: /^watch|^play$/i.test(title) ? 'Episode ' + episodeNumber : title,
        seasonNumber, episodeNumber, thumbnail: poster,
        seriesSlug: series.slug, seriesTitle: series.title,
        vjName: series.vjName, vjSlug: series.vjSlug,
      });
      seen.add(id);
    } catch { /* ignore malformed links */ }
  });
  return episodes.sort((a, b) => a.episodeNumber - b.episodeNumber);
}

async function loadSeriesDetail(
  series: SeriesItem,
  params: SeriesParams,
): Promise<{ series: SeriesItem; episodes: EpisodeItem[] }> {
  const detailPath = '/seriesdetails.php?category=' + encodeURIComponent(params.category) + '&title=' + encodeURIComponent(params.title);
  const detail = await fetchMovviez(detailPath);
  if (!detail.ok) return { series, episodes: [] };
  const $ = load(detail.text);
  const plotText = stripProviderBrand(text($('meta[name="description"]').attr('content') || $('[class*="plot"],[class*="synopsis"],[id*="plot"]').first().text()), series.title, series.vjName);
  const seasonLinks = parseSeasonLinks(detail.text);
  const seasonResults = await Promise.all(seasonLinks.map(async (season) => {
    const epPage = await fetchMovviez(season.path);
    const episodes = epPage.ok ? parseEpisodesPage(epPage.text, series, season.seasonNumber) : [];
    return { seasonNumber: season.seasonNumber, label: season.label, episodes };
  }));
  const seasons: SeasonGroup[] = seasonResults;
  const allEpisodes: EpisodeItem[] = seasonResults.flatMap((season) => season.episodes);
  if (!seasonLinks.length) {
    const inline = parseEpisodesPage(detail.text, series, 1);
    if (inline.length) {
      seasons.push({ seasonNumber: 1, label: 'Season 1', episodes: inline });
      allEpisodes.push(...inline);
    }
  }
  const updated: SeriesItem = {
    ...series,
    synopsis: plotText || series.synopsis || '',
    seasons,
    firstEpisodeSlug: allEpisodes[0]?.slug,
  };
  return { series: updated, episodes: allEpisodes };
}

async function getDetailedSeries(
  env: MovviezEnv,
  state: CatalogState,
  slug: string,
): Promise<{ series: SeriesItem; relatedSeries: SeriesItem[] } | null> {
  const seriesMap = pairsToMap(state.series);
  const params = pairsToMap(state.seriesParamsBySlug).get(slug);
  const base = seriesMap.get(slug);
  if (!base || !params) return null;
  let detailed = base;
  let episodesMap = pairsToMap(state.episodes);
  const hasCachedEpisodes = Array.isArray(base.seasons) && base.seasons.some((season) => season.episodes?.length > 0);
  if (!hasCachedEpisodes) {
    const loaded = await loadSeriesDetail(base, params);
    detailed = loaded.series;
    for (const ep of loaded.episodes) episodesMap.set(ep.slug, ep);
    seriesMap.set(slug, detailed);
    state.series = mapToPairs(seriesMap);
    state.episodes = mapToPairs(episodesMap);
    const ids = pairsToMap(state.episodeIdBySlug);
    for (const ep of loaded.episodes) ids.set(ep.slug, ep.id);
    state.episodeIdBySlug = mapToPairs(ids);
    await saveState(env, state);
  }
  const related = [...seriesMap.values()].filter((s) => s.slug !== slug && s.vjSlug === detailed.vjSlug).slice(0, 6);
  return { series: detailed, relatedSeries: related };
}

function makeYears(movies: MovieItem[]): string[] {
  return [...new Set(movies.map((m) => m.year).filter((v): v is string => Boolean(v)))].sort((a, b) => Number(b) - Number(a));
}

export async function handleMovviezCatalogApi(
  pathname: string,
  url: URL,
  env: MovviezEnv,
  registerMedia: RegisterMedia,
  registerVideo: RegisterVideo,
): Promise<Response | null> {
  const isCatalogRoute = pathname === '/api/home' || pathname === '/api/movies' || pathname === '/api/series' || pathname === '/api/vjs' || pathname === '/api/search' || pathname === '/api/catalog-status' || pathname.startsWith('/api/movie/') || pathname.startsWith('/api/series/') || pathname.startsWith('/api/episode/') || pathname.startsWith('/api/vj/');
  if (!isCatalogRoute) return null;
  const state = await readState(env);
  if (!state) return null;
  const moviesMap = pairsToMap(state.movies);
  const seriesMap = pairsToMap(state.series);
  const vjs = buildVjs(state);
  state.vjs = vjs.map((v): Pair<VjItem> => [v.slug, v]);
  const q = (url.searchParams.get('q') || '').trim().slice(0, 100).toLowerCase();

  if (pathname === '/api/catalog-status') {
    return response({
      provider: 'M2A',
      movies: state.movies.length,
      series: state.series.length,
      episodes: state.episodes.length,
      vjs: vjs.length,
      moviePages: { completed: state.fullCrawlMoviePage, total: state.fullCrawlMovieMaxPage },
      seriesPages: { completed: state.fullCrawlSeriesPage, total: state.fullCrawlSeriesMaxPage },
      seriesEpisodeCursor: state.seriesSyncCursor || 0,
      lastLatestSyncAt: state.lastLatestSyncAt || null,
      lastFullCrawlAt: state.lastFullCrawlAt || null,
      lastEpisodesFullSyncAt: state.lastEpisodesFullSyncAt || null,
      playerValidation: state.playerValidationAt ? { at: state.playerValidationAt, sourceCount: state.playerValidationSourceCount || 0, httpStatus: state.playerValidationHttpStatus || 0, contentType: state.playerValidationContentType || '' } : null,
      syncing: state.fullCrawlMoviePage < state.fullCrawlMovieMaxPage || state.fullCrawlSeriesPage < state.fullCrawlSeriesMaxPage || state.series.some(([, item]) => !Array.isArray(item.seasons) || !item.seasons.some((season) => season.episodes?.length > 0)),
    }, 200, 0);
  }

  if (pathname === '/api/home') {
    const movies = ordered([...moviesMap.values()], state.movieOrderScore, 'new', (m) => m.title);
    const series = ordered([...seriesMap.values()], state.seriesOrderScore, 'new', (s) => s.title);
    const data: HomeCatalogData = {
      featured: movies.slice(0, 8).map((m) => publicMovie(m, registerMedia)),
      trendingMovies: movies.slice(0, 16).map((m) => publicMovie(m, registerMedia)),
      latestMovies: movies.slice(0, 20).map((m) => publicMovie(m, registerMedia)),
      featuredSeries: series.slice(0, 10).map((s) => publicSeries(s, registerMedia)),
      topVjs: vjs.slice(0, 12).map((v) => publicVj(v, registerMedia)),
      stats: { moviesCount: movies.length, seriesCount: series.length, vjsCount: vjs.length },
      requiresAuth: false,
    };
    return response(data, 200, 60);
  }

  if (pathname === '/api/movies') {
    let items = [...moviesMap.values()];
    const vj = url.searchParams.get('vj') || '';
    const year = url.searchParams.get('year') || '';
    if (vj) items = items.filter((m) => m.vjSlug === vj);
    if (year) items = items.filter((m) => m.year === year);
    if (q) items = items.filter((m) => m.title.toLowerCase().includes(q) || m.vjName.toLowerCase().includes(q));
    const sort = url.searchParams.get('sort') || 'new';
    items = ordered(items, state.movieOrderScore, sort, (m) => m.title);
    const limit = Math.min(72, Math.max(1, Number(url.searchParams.get('limit')) || 36));
    const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
    const result = pageResponse(items, page, limit);
    return response({
      movies: result.items.map((m) => publicMovie(m, registerMedia)),
      vjs: vjs.map((v) => publicVj(v, registerMedia)),
      years: makeYears([...moviesMap.values()]), total: result.total,
      page: result.page, totalPages: result.totalPages,
      syncing: state.fullCrawlMoviePage < state.fullCrawlMovieMaxPage,
      requiresAuth: false,
    }, 200, 60);
  }

  if (pathname === '/api/series') {
    let items = [...seriesMap.values()];
    const vj = url.searchParams.get('vj') || '';
    const genre = url.searchParams.get('genre') || '';
    if (vj) items = items.filter((s) => s.vjSlug === vj);
    if (genre) items = items.filter((s) => slugify(s.genre || '') === slugify(genre));
    if (q) items = items.filter((s) => s.title.toLowerCase().includes(q) || s.vjName.toLowerCase().includes(q));
    items = ordered(items, state.seriesOrderScore, url.searchParams.get('sort') || 'new', (s) => s.title);
    const limit = Math.min(72, Math.max(1, Number(url.searchParams.get('limit')) || 36));
    const result = pageResponse(items, Math.max(1, Number(url.searchParams.get('page')) || 1), limit);
    const genres = [...new Set([...seriesMap.values()].map((s) => s.genre).filter((v): v is string => Boolean(v)))].map(slugify);
    return response({
      series: result.items.map((s) => publicSeries(s, registerMedia)),
      vjs: vjs.map((v) => publicVj(v, registerMedia)),
      genres: genres.length ? genres : (state.genres || []),
      total: result.total, page: result.page, totalPages: result.totalPages,
      syncing: state.fullCrawlSeriesPage < state.fullCrawlSeriesMaxPage,
      requiresAuth: false,
    }, 200, 60);
  }

  if (pathname === '/api/vjs') {
    return response({ vjs: vjs.map((v) => publicVj(v, registerMedia)), requiresAuth: false }, 200, 180);
  }

  if (pathname.startsWith('/api/vj/')) {
    const slug = pathname.slice('/api/vj/'.length);
    const vj = vjs.find((v) => v.slug === slug);
    if (!vj) return response({ error: 'VJ profile not found.' }, 404);
    const movies = [...moviesMap.values()].filter((m) => m.vjSlug === slug).map((m) => publicMovie(m, registerMedia));
    const series = [...seriesMap.values()].filter((s) => s.vjSlug === slug).map((s) => publicSeries(s, registerMedia));
    return response({ vj: publicVj(vj, registerMedia), movies, series, requiresAuth: false }, 200, 90);
  }

  if (pathname.startsWith('/api/movie/')) {
    const slug = pathname.slice('/api/movie/'.length);
    const movie = moviesMap.get(slug);
    if (!movie) return null;
    const id = pairsToMap(state.movieIdBySlug).get(slug) || slug.match(/-(\d{3,})$/)?.[1];
    if (!id) return response({ error: 'Movie player identifier is missing.' }, 404);
    const sources = await resolvePlayer(id, registerVideo);
    return response({
      movie: { ...publicMovie(movie, registerMedia), sources },
      moreByVj: [...moviesMap.values()].filter((m) => m.vjSlug === movie.vjSlug && m.slug !== slug).slice(0, 8).map((m) => publicMovie(m, registerMedia)),
      related: [],
    }, sources.length ? 200 : 503, 0);
  }

  if (pathname.startsWith('/api/series/')) {
    const slug = pathname.slice('/api/series/'.length);
    if (!seriesMap.has(slug)) return null;
    const detail = await getDetailedSeries(env, state, slug);
    if (!detail) return response({ error: 'Series not found.' }, 404);
    return response({
      series: publicSeries(detail.series, registerMedia),
      relatedSeries: detail.relatedSeries.map((s) => publicSeries(s, registerMedia)),
    }, 200, 30);
  }

  if (pathname.startsWith('/api/episode/')) {
    const slug = pathname.slice('/api/episode/'.length);
    const episodes = pairsToMap(state.episodes);
    let episode = episodes.get(slug);
    let series: SeriesItem | undefined;
    let playerId = episode?.id || pairsToMap(state.episodeIdBySlug).get(slug);
    if (episode) series = seriesMap.get(episode.seriesSlug);
    if (!episode) {
      const match = slug.match(/^(.*)-s(\d+)e(\d+)-p(\d+)$/);
      if (match) {
        const seriesSlug = match[1];
        playerId = match[4];
        series = seriesMap.get(seriesSlug);
        if (series) episode = {
          id: playerId, slug, title: 'Episode ' + match[3],
          seasonNumber: Number(match[2]), episodeNumber: Number(match[3]),
          thumbnail: series.poster, seriesSlug, seriesTitle: series.title,
          vjName: series.vjName, vjSlug: series.vjSlug,
        };
      }
    }
    if (!episode || !series || !playerId) return null;
    const detail = await getDetailedSeries(env, state, series.slug);
    if (detail) series = detail.series;
    const flat = (series.seasons || []).flatMap((s) => s.episodes);
    const idx = flat.findIndex((e) => e.slug === slug);
    const sources = await resolvePlayer(playerId, registerVideo);
    return response({
      episode: publicEpisode(episode, registerMedia), series: publicSeries(series, registerMedia), streams: [], sources,
      prevEpisode: idx > 0 ? publicEpisode(flat[idx - 1], registerMedia) : null,
      nextEpisode: idx >= 0 && idx < flat.length - 1 ? publicEpisode(flat[idx + 1], registerMedia) : null,
    }, sources.length ? 200 : 503, 0);
  }

  if (pathname === '/api/search') {
    if (!q) return response({ movies: [], series: [], vjs: [], requiresAuth: false });
    const movies = [...moviesMap.values()].filter((m) => m.title.toLowerCase().includes(q) || m.vjName.toLowerCase().includes(q)).slice(0, 50);
    const series = [...seriesMap.values()].filter((s) => s.title.toLowerCase().includes(q) || s.vjName.toLowerCase().includes(q)).slice(0, 50);
    const filteredVjs = vjs.filter((v) => v.name.toLowerCase().includes(q));
    return response({
      movies: movies.map((m) => publicMovie(m, registerMedia)),
      series: series.map((s) => publicSeries(s, registerMedia)),
      vjs: filteredVjs.map((v) => publicVj(v, registerMedia)),
      requiresAuth: false,
    }, 200, 60);
  }

  return null;
}

function mergeVjDirectory(html: string, state: CatalogState): void {
  const $ = load(html);
  const vjs = pairsToMap(state.vjs);
  $('a').each((_i, el) => {
    const a = $(el);
    const name = text(a.text() || a.attr('title') || '');
    const href = a.attr('href') || '';
    if (!name || name.length > 50) return;
    if (!/\bVJ\b/i.test(name) && !/[?&]category=/i.test(href) && !/vj/i.test(href)) return;
    const normalized = normalizeVjName(name);
    const slug = slugify(normalized);
    if (!slug) return;
    const img = a.find('img').first();
    const avatar = toAbsUpstreamImage(img.attr('data-src') || img.attr('src') || '', MOVVIEZ_ORIGIN);
    const old = vjs.get(slug);
    vjs.set(slug, {
      slug, name: normalized, avatar: avatar || old?.avatar || '',
      movieCount: old?.movieCount || 0, seriesCount: old?.seriesCount || 0,
    });
  });
  state.vjs = mapToPairs(vjs);
}

export async function syncMovviezCatalog(env: MovviezEnv): Promise<void> {
  if (!env.CATALOG) return;
  const state = (await readState(env)) || emptyState();
  const now = Date.now();
  if (typeof state.syncLockUntil === 'number' && state.syncLockUntil > now) return;
  state.syncLockUntil = now + 4 * 60 * 1000;

  try {
    const existingMovieScores = pairsToMap(state.movieOrderScore);
    const existingSeriesScores = pairsToMap(state.seriesOrderScore);
    const movieOrderBase = Number(state.fullCrawlOrderBase) || Math.max(0, ...existingMovieScores.values()) || now * 1000;
    const seriesOrderBase = Number(state.fullSeriesOrderBase) || Math.max(0, ...existingSeriesScores.values()) || now * 1000;
    state.fullCrawlOrderBase = movieOrderBase;
    state.fullSeriesOrderBase = seriesOrderBase;

    const latestMovies = await fetchMovviez('/movies.php?page=1');
    if (latestMovies.ok) {
      state.fullCrawlMovieMaxPage = Math.max(state.fullCrawlMovieMaxPage || 1, getMaxPage(latestMovies.text));
      parseMovieListing(latestMovies.text, state, 1, movieOrderBase);
    }

    const startMovie = Math.max(2, (state.fullCrawlMoviePage || 1) + 1);
    const endMovie = Math.min(state.fullCrawlMovieMaxPage || 1, startMovie + PAGE_BATCH - 1);
    let lastMoviePage = state.fullCrawlMoviePage || 1;
    for (let page = startMovie; page <= endMovie; page += 1) {
      const result = await fetchMovviez('/movies.php?page=' + page);
      if (!result.ok) break;
      parseMovieListing(result.text, state, page, movieOrderBase);
      lastMoviePage = page;
    }
    if (lastMoviePage > (state.fullCrawlMoviePage || 0)) state.fullCrawlMoviePage = lastMoviePage;

    const latestSeries = await fetchMovviez('/series.php?sort=new&page=1');
    if (latestSeries.ok) {
      state.fullCrawlSeriesMaxPage = Math.max(state.fullCrawlSeriesMaxPage || 1, getMaxPage(latestSeries.text));
      parseSeriesListing(latestSeries.text, state, 1, seriesOrderBase);
    }
    const startSeries = Math.max(2, (state.fullCrawlSeriesPage || 1) + 1);
    const endSeries = Math.min(state.fullCrawlSeriesMaxPage || 1, startSeries + 1);
    let lastSeriesPage = state.fullCrawlSeriesPage || 1;
    for (let page = startSeries; page <= endSeries; page += 1) {
      const result = await fetchMovviez('/series.php?sort=new&page=' + page);
      if (!result.ok) break;
      parseSeriesListing(result.text, state, page, seriesOrderBase);
      lastSeriesPage = page;
    }
    if (lastSeriesPage > (state.fullCrawlSeriesPage || 0)) state.fullCrawlSeriesPage = lastSeriesPage;

    if (!state.lastVjSyncAt || now - state.lastVjSyncAt > 24 * 60 * 60 * 1000) {
      const vjPage = await fetchMovviez('/allvjs.php');
      if (vjPage.ok) {
        mergeVjDirectory(vjPage.text, state);
        state.lastVjSyncAt = now;
      }
    }

    const seriesRows = state.series || [];
    const cursor = Math.max(0, Number(state.seriesSyncCursor) || 0);
    const seriesMap = pairsToMap(seriesRows);
    const paramsMap = pairsToMap(state.seriesParamsBySlug);
    const episodeMap = pairsToMap(state.episodes);
    const episodeIds = pairsToMap(state.episodeIdBySlug);
    let processed = 0;
    for (let offset = 0; offset < SERIES_BATCH && offset < seriesRows.length; offset += 1) {
      const index = (cursor + offset) % Math.max(1, seriesRows.length);
      const [slug, item] = seriesRows[index];
      const params = paramsMap.get(slug);
      const hasEpisodes = Array.isArray(item.seasons) && item.seasons.some((season) => season.episodes?.length > 0);
      if (!params || hasEpisodes) {
        processed += 1;
        continue;
      }
      const loaded = await loadSeriesDetail(item, params);
      {
        seriesMap.set(slug, loaded.series);
        for (const ep of loaded.episodes) {
          episodeMap.set(ep.slug, ep);
          episodeIds.set(ep.slug, ep.id);
        }
      }
      processed += 1;
    }
    state.series = mapToPairs(seriesMap);
    state.episodes = mapToPairs(episodeMap);
    state.episodeIdBySlug = mapToPairs(episodeIds);
    state.seriesSyncCursor = (cursor + processed) % Math.max(1, seriesRows.length);
    if (state.seriesSyncCursor === 0 && seriesRows.length) state.lastEpisodesFullSyncAt = now;

    if (!state.playerValidationAt || (Boolean(env.MOVVIEZ_PROXY_TOKEN) && [403, 429].includes(Number(state.playerValidationHttpStatus)))) {
      const nocturne = seriesMap.get('nocturne-4baa6f');
      const sampleEpisode = nocturne?.seasons?.flatMap((season) => season.episodes || []).find((episode) => episode.id === '127318');
      if (sampleEpisode) {
        const sources = await resolvePlayer(sampleEpisode.id, (rawUrl) => rawUrl);
        let streamStatus = 0;
        let streamType = '';
        let streamMessage = '';
        let streamServer = '';
        let streamRetryAfter = '';
        const sampleSource = sources[0];
        if (sampleSource) {
          try {
            const streamResponse = await fetch(sampleSource.url, {
              method: 'GET',
              headers: {
                'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36',
                Referer: MOVVIEZ_ORIGIN + '/player.php?id=' + sampleEpisode.id,
                Origin: MOVVIEZ_ORIGIN,
                Accept: 'video/mp4,video/*;q=0.9,*/*;q=0.8',
                ...(env.MOVVIEZ_PROXY_TOKEN ? { 'X-M2A-Proxy-Token': env.MOVVIEZ_PROXY_TOKEN } : {}),
                Range: 'bytes=0-1023',
              },
            });
            streamStatus = streamResponse.status;
            streamType = streamResponse.headers.get('content-type') || '';
            streamServer = streamResponse.headers.get('server') || '';
            streamRetryAfter = streamResponse.headers.get('retry-after') || '';
            if (streamStatus === 429 || streamStatus >= 400) {
              streamMessage = (await streamResponse.text()).slice(0, 500);
            } else {
              await streamResponse.body?.cancel();
            }
          } catch {
            streamStatus = 0;
          }
        }
        state.playerValidationAt = now;
        state.playerValidationSourceCount = sources.length;
        state.playerValidationHttpStatus = streamStatus;
        state.playerValidationContentType = streamType;
        state.playerValidationMessage = streamMessage;
        state.playerValidationServer = streamServer;
        state.playerValidationRetryAfter = streamRetryAfter;
        console.log('M2A_PLAYER_VALIDATION ' + JSON.stringify({
          episodeId: sampleEpisode.id,
          sourceCount: sources.length,
          httpStatus: streamStatus,
          contentType: streamType,
          server: streamServer,
          retryAfter: streamRetryAfter,
          message: streamMessage,
        }));
      }
    }

    state.vjs = buildVjs(state).map((v): Pair<VjItem> => [v.slug, v]);
    state.lastLatestSyncAt = now;
    if (state.fullCrawlMoviePage >= state.fullCrawlMovieMaxPage &&
        state.fullCrawlSeriesPage >= state.fullCrawlSeriesMaxPage) {
      state.lastFullCrawlAt = now;
    }
    delete state.syncLockUntil;
    await saveState(env, state);
  } catch (error) {
    delete state.syncLockUntil;
    await saveState(env, state).catch(() => undefined);
    console.error('Movviez catalogue sync failed', error);
  }
}
