import type {
  HomeCatalogData,
  MovieItem,
  SeasonGroup,
  SeriesItem,
  VjItem,
} from '../types/catalog.ts';
import {
  GOLOMU_ORIGIN,
  IZENGAD_ORIGIN,
  NETOWATCH_COLLECTION_GENRE_LABEL,
  NETOWATCH_SERIES_COLLECTIONS,
  NETO_APP_USER_AGENT,
  VEXVJ_ORIGIN,
  buildVjDirectoryEntry,
  clampRangeHeader,
  decodeOpaqueUrl,
  decodeShowSlug,
  encodeOpaqueUrl,
  extractPlayerSourcesCore,
  extractTitleAndVj,
  fetchNetoWatchCollection,
  fetchUpstreamHtml,
  isAllowedImageHost,
  isAllowedVideoHost,
  isSupportedShowHost,
  isValidSlug,
  makeIzengadMovieSlug,
  makeShowSlug,
  normalizeVjName,
  parseIzengadListingHtml,
  parseIzengadMovieDetailHtml,
  parseIzengadMovieSlug,
  parseShowDetailHtml,
  parseShowEpisodeSlug,
  parseShowSeasonEpisodesHtml,
  resolveDirectVideoUrl,
  rewriteHlsManifestCore,
  sanitizeText,
  slugify,
  toAbsUpstreamImage,
} from '../shared/catalogCore.ts';

const PUBLIC_API_PREFIX = '/m2afirimu/api';

export interface EdgeEnv {
  TOKEN_SECRET?: string;
}

export interface EdgeExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

function jsonResponse(data: unknown, status = 200, cacheSeconds = 0): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control':
        cacheSeconds > 0
          ? `public, max-age=${Math.min(cacheSeconds, 60)}, s-maxage=${cacheSeconds}, stale-while-revalidate=300`
          : 'no-store',
    },
  });
}

function getEdgeCache(): Cache | null {
  try {
    if (typeof caches !== 'undefined' && 'default' in caches) {
      return (caches as unknown as { default: Cache }).default;
    }
  } catch {
    // Ignore if global caches.default is unavailable
  }
  return null;
}

async function cachedJsonFetch(
  request: Request,
  ttlSeconds: number,
  producer: () => Promise<Response>
): Promise<Response> {
  const cache = getEdgeCache();
  if (cache && request.method === 'GET' && ttlSeconds > 0) {
    const cached = await cache.match(request.url);
    if (cached) return cached;
  }
  const response = await producer();
  if (cache && request.method === 'GET' && ttlSeconds > 0 && response.ok) {
    await cache.put(request.url, response.clone()).catch(() => undefined);
  }
  return response;
}

async function fetchUpstreamHtmlCached(
  path: string,
  ttlSeconds: number,
  origin = IZENGAD_ORIGIN,
  referer?: string
): Promise<{ ok: boolean; text: string }> {
  const cache = getEdgeCache();
  const originHost = new URL(origin).hostname;
  const cacheUrl = `https://edge-cache.m2a.internal/${originHost}${path.startsWith('/') ? path : `/${path}`}`;
  if (cache && ttlSeconds > 0) {
    const cached = await cache.match(cacheUrl);
    if (cached) {
      return { ok: true, text: await cached.text() };
    }
  }
  const result = await fetchUpstreamHtml(path, referer, origin);
  if (cache && ttlSeconds > 0 && result.ok) {
    await cache
      .put(
        cacheUrl,
        new Response(result.text, {
          status: 200,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': `public, max-age=${ttlSeconds}`,
          },
        })
      )
      .catch(() => undefined);
  }
  return result;
}

async function fetchNetoWatchSeriesMerged(
  registerMedia: (rawUrl: string) => string
): Promise<{
  series: SeriesItem[];
  movies: MovieItem[];
  genres: string[];
}> {
  const groups = await Promise.all(
    NETOWATCH_SERIES_COLLECTIONS.map(async (col) => ({
      col,
      items: await fetchNetoWatchCollection(col, 500),
    }))
  );

  const seriesMap = new Map<string, SeriesItem>();
  const movieMap = new Map<string, MovieItem>();
  const genreSet = new Set<string>();

  for (const group of groups) {
    const fallbackGenre = NETOWATCH_COLLECTION_GENRE_LABEL[group.col] || '';
    for (const item of group.items) {
      if (item.archived || !item.destination_url) continue;
      let u: URL;
      try {
        u = new URL(item.destination_url);
      } catch {
        continue;
      }
      if (!isSupportedShowHost(u.hostname)) continue;

      const genreLabel = sanitizeText(item.genre) || fallbackGenre;
      for (const part of genreLabel.split(',')) {
        const gs = slugify(sanitizeText(part));
        if (gs && gs !== 'featured') genreSet.add(gs);
      }
      const rawPoster = toAbsUpstreamImage(item.poster, u.origin);

      const movieMatch = u.pathname.match(/\/movies\/details\/([a-z0-9-]+)\/(\d+)/i);
      if (movieMatch) {
        const pathSlug = movieMatch[1];
        const slug = makeIzengadMovieSlug(pathSlug, movieMatch[2]);
        if (!movieMap.has(slug)) {
          const parsed = extractTitleAndVj(item.title, pathSlug);
          const vjName = normalizeVjName(parsed.vjName);
          movieMap.set(slug, {
            slug,
            title: parsed.title,
            poster: rawPoster ? registerMedia(rawPoster) : `${PUBLIC_API_PREFIX}/poster/movie/${slug}`,
            vjName,
            vjSlug: slugify(vjName) || 'featured-vj',
            year: parsed.year,
            category: genreLabel || undefined,
          });
        }
        continue;
      }

      if (u.pathname.includes('/shows/')) {
        const parsed = extractTitleAndVj(item.title, u.pathname);
        const slug = makeShowSlug(parsed.title, u.toString(), parsed.vjName);
        if (!slug) continue;
        const existing = seriesMap.get(slug);
        if (!existing) {
          const vjName = normalizeVjName(parsed.vjName);
          seriesMap.set(slug, {
            slug,
            title: parsed.title,
            poster: rawPoster ? registerMedia(rawPoster) : `${PUBLIC_API_PREFIX}/poster/series/${slug}`,
            vjName,
            vjSlug: slugify(vjName) || 'featured-vj',
            genre: genreLabel || undefined,
          });
        } else if (genreLabel && !existing.genre?.toLowerCase().includes(genreLabel.toLowerCase())) {
          existing.genre = [existing.genre, genreLabel].filter(Boolean).join(', ');
        }
      }
    }
  }

  return {
    series: [...seriesMap.values()],
    movies: [...movieMap.values()],
    genres: [...genreSet],
  };
}

function buildVjsFromCatalog(movies: MovieItem[], series: SeriesItem[]): VjItem[] {
  const counts = new Map<string, { name: string; movies: number; series: number; avatar: string }>();
  for (const m of movies) {
    const cur = counts.get(m.vjSlug) || { name: m.vjName, movies: 0, series: 0, avatar: '' };
    cur.movies += 1;
    if (!cur.avatar && m.poster.startsWith(`${PUBLIC_API_PREFIX}/media/`)) cur.avatar = m.poster;
    counts.set(m.vjSlug, cur);
  }
  for (const s of series) {
    const cur = counts.get(s.vjSlug) || { name: s.vjName, movies: 0, series: 0, avatar: '' };
    cur.series += 1;
    if (!cur.avatar && s.poster.startsWith(`${PUBLIC_API_PREFIX}/media/`)) cur.avatar = s.poster;
    counts.set(s.vjSlug, cur);
  }
  return [...counts.entries()]
    .map(([slug, info]) =>
      buildVjDirectoryEntry(slug, info.name, info.avatar, info.movies, info.series)
    )
    .sort((a, b) => b.movieCount + b.seriesCount - (a.movieCount + a.seriesCount));
}

function publicApiPath(path: string): string {
  return path.startsWith('/api/') ? `/m2afirimu${path}` : path;
}

function toPublicMovie(m: MovieItem): MovieItem {
  return {
    slug: m.slug,
    title: m.title,
    poster: publicApiPath(m.poster),
    vjName: m.vjName,
    vjSlug: m.vjSlug,
    year: m.year,
    category: m.category,
  };
}

function toPublicSeries(s: SeriesItem): SeriesItem {
  return {
    slug: s.slug,
    title: s.title,
    poster: publicApiPath(s.poster),
    vjName: s.vjName,
    vjSlug: s.vjSlug,
    genre: s.genre,
  };
}


function decodeHtmlText(value: string): string {
  return value
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_match, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_match, code: string) => String.fromCodePoint(parseInt(code, 16)));
}

function htmlAttribute(tag: string, name: string): string {
  const pattern = "\\b" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))";
  const match = tag.match(new RegExp(pattern, 'i'));
  return decodeHtmlText(match?.[1] || match?.[2] || match?.[3] || '');
}

function htmlText(fragment: string): string {
  return sanitizeText(decodeHtmlText(
    fragment
      .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  ).replace(/\s+/g, ' '));
}

function parseMovieCardsFast(
  html: string,
  registerMedia: (rawUrl: string) => string,
  genre?: string,
  fallbackVj?: string
): MovieItem[] {
  const movies = new Map<string, MovieItem>();
  const anchors = html.matchAll(/<a\b([^>]*\bhref\s*=\s*(?:"[^"]*"|'[^']*')[^>]*)>([\s\S]*?)<\/a>/gi);
  for (const match of anchors) {
    const attrs = match[1] || '';
    const href = htmlAttribute(attrs, 'href');
    const idMatch = href.match(/\/movies\/details\/([a-z0-9-]+)\/(\d+)/i);
    if (!idMatch) continue;
    const pathSlug = idMatch[1];
    const slug = makeIzengadMovieSlug(pathSlug, idMatch[2]);
    const inner = match[2] || '';
    const imgTag = inner.match(/<img\b[^>]*>/i)?.[0] || '';
    const rawTitle = htmlAttribute(attrs, 'title') || htmlAttribute(imgTag, 'alt') || htmlText(inner);
    const parsed = extractTitleAndVj(rawTitle, pathSlug);
    if (!parsed.title || parsed.title === 'Untitled') continue;

    const rawPoster = toAbsUpstreamImage(
      htmlAttribute(imgTag, 'data-src') || htmlAttribute(imgTag, 'src'),
      IZENGAD_ORIGIN
    );
    const vjName = parsed.vjName !== 'M2A Featured VJ' ? parsed.vjName : fallbackVj || parsed.vjName;
    const existing = movies.get(slug);
    const poster = rawPoster ? registerMedia(rawPoster) : existing?.poster || '/m2afirimu/api/poster/movie/' + slug;
    movies.set(slug, {
      slug,
      title: parsed.title,
      poster,
      vjName,
      vjSlug: slugify(vjName) || 'featured-vj',
      year: parsed.year,
      category: genre,
    });
  }
  return [...movies.values()];
}

function parseMovieDetailFast(
  html: string,
  fallbackSlug: string
): { title: string; vjName: string; category: string; year: string; synopsis: string; rawPoster: string } {
  const heading = html.match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/i)?.[1]
    || html.match(/<meta\b[^>]*property=["']og:title["'][^>]*content=["']([^"']*)["'][^>]*>/i)?.[1]
    || '';
  const parsed = extractTitleAndVj(htmlText(heading), fallbackSlug);
  const synopsis = htmlText(
    html.match(/<div\b[^>]*class=["'][^"']*poster-dtl-item[^"']*["'][^>]*>[\s\S]*?<h3\b[^>]*>([\s\S]*?)<\/h3>/i)?.[1]
    || html.match(/<meta\b[^>]*name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>/i)?.[1]
    || ''
  );
  const posterTag = html.match(/<div\b[^>]*class=["'][^"']*dtl-poster-img[^"']*["'][^>]*>[\s\S]*?<img\b[^>]*>/i)?.[0] || '';
  const poster = htmlAttribute(posterTag, 'src')
    || html.match(/<meta\b[^>]*property=["']og:image["'][^>]*content=["']([^"']*)["'][^>]*>/i)?.[1]
    || '';
  const genres: string[] = [];
  for (const match of html.matchAll(/<a\b([^>]*href=["'][^"']*genre_id=[^"']*["'][^>]*)>([\s\S]*?)<\/a>/gi)) {
    const name = htmlText(match[2] || '') || htmlAttribute(match[1] || '', 'title');
    if (name && !genres.includes(name)) genres.push(name);
  }
  const dateText = htmlText(html.match(/<[^>]*class=["'][^"']*video-post-date[^"']*["'][^>]*>([\s\S]*?)<\/[^>]+>/i)?.[1] || '');
  const year = parsed.year || dateText.match(/\b((?:19|20)\d{2})\b/)?.[1] || '';
  return {
    title: parsed.title,
    vjName: parsed.vjName,
    category: genres.join(', '),
    year,
    synopsis,
    rawPoster: toAbsUpstreamImage(poster, IZENGAD_ORIGIN),
  };
}

function extractPlayerSourcesFast(
  html: string,
  registerVideo: (rawUrl: string) => string
): Array<{ url: string; quality: string; size: number; type: string }> {
  const candidates: Array<{ url: string; type?: string; label?: string; resolution?: string }> = [];
  const seen = new Set<string>();
  const add = (raw: string, type?: string, label?: string, resolution?: string) => {
    const url = decodeHtmlText(raw.trim());
    if (!/^https?:\/\//i.test(url) || seen.has(url)) return;
    try {
      if (!isAllowedVideoHost(new URL(url).hostname)) return;
    } catch { return; }
    seen.add(url);
    candidates.push({url, type, label, resolution});
  };
  for (const match of html.matchAll(/<source\b[^>]*>/gi)) {
    const tag = match[0];
    add(htmlAttribute(tag, 'src'), htmlAttribute(tag, 'type'), htmlAttribute(tag, 'label'), htmlAttribute(tag, 'res') || htmlAttribute(tag, 'size'));
  }
  for (const match of html.matchAll(/<video\b[^>]*>/gi)) add(htmlAttribute(match[0], 'src'));
  if (candidates.length === 0) {
    for (const match of html.matchAll(/(https?:\/\/[^"'\s<>]+(?:\.(?:mp4|m3u8)(?:\?[^"'\s<>]*)?|dropbox\.com\/(?:scl\/fi|s)\/[^"'\s<>]+))/gi)) {
      add(match[1]);
    }
  }
  return candidates.map((candidate) => {
    const qualityMatch = candidate.url.match(/(1080|720|480|360)p/i)
      || candidate.resolution?.match(/^(1080|720|480|360)$/)
      || candidate.label?.match(/(1080|720|480|360)p/i);
    const size = qualityMatch ? Number(qualityMatch[1]) : 720;
    const isHls = candidate.url.toLowerCase().includes('.m3u8') || (candidate.type || '').toLowerCase().includes('mpegurl');
    return {
      url: registerVideo(candidate.url),
      quality: qualityMatch ? qualityMatch[1] + 'p' : 'HD MP4',
      size,
      type: candidate.type || (isHls ? 'application/x-mpegURL' : 'video/mp4'),
    };
  }).sort((a, b) => b.size - a.size);
}

export async function handleEdgeApi(
');
  const match = tag.match(new RegExp('\\\\b' + escaped + '\\\\s*=\\\\s*(?:"([^"]*)"|\\'([^\\']*)\\'|([^\\\\s>]+))', 'i'));
  return decodeHtmlText(match?.[1] || match?.[2] || match?.[3] || '');
}

function htmlText(fragment: string): string {
  return sanitizeText(decodeHtmlText(
    fragment
      .replace(/<script\\b[\\s\\S]*?<\\/script>/gi, ' ')
      .replace(/<style\\b[\\s\\S]*?<\\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  ).replace(/\\s+/g, ' '));
}

function parseMovieCardsFast(
  html: string,
  registerMedia: (rawUrl: string) => string,
  genre?: string,
  fallbackVj?: string
): MovieItem[] {
  const movies = new Map<string, MovieItem>();
  const anchors = html.matchAll(/<a\\b([^>]*\\bhref\\s*=\\s*(?:"[^"]*"|'[^']*')[^>]*)>([\\s\\S]*?)<\\/a>/gi);
  for (const match of anchors) {
    const attrs = match[1] || '';
    const href = htmlAttribute(attrs, 'href');
    const idMatch = href.match(/\\/movies\\/details\\/([a-z0-9-]+)\\/(\\d+)/i);
    if (!idMatch) continue;
    const pathSlug = idMatch[1];
    const slug = makeIzengadMovieSlug(pathSlug, idMatch[2]);
    const inner = match[2] || '';
    const imgTag = inner.match(/<img\\b[^>]*>/i)?.[0] || '';
    const rawTitle = htmlAttribute(attrs, 'title') || htmlAttribute(imgTag, 'alt') || htmlText(inner);
    const parsed = extractTitleAndVj(rawTitle, pathSlug);
    if (!parsed.title || parsed.title === 'Untitled') continue;

    const rawPoster = toAbsUpstreamImage(
      htmlAttribute(imgTag, 'data-src') || htmlAttribute(imgTag, 'src'),
      IZENGAD_ORIGIN
    );
    const vjName = parsed.vjName !== 'M2A Featured VJ' ? parsed.vjName : fallbackVj || parsed.vjName;
    const existing = movies.get(slug);
    const poster = rawPoster ? registerMedia(rawPoster) : existing?.poster || `${PUBLIC_API_PREFIX}/poster/movie/${slug}`;
    movies.set(slug, {
      slug,
      title: parsed.title,
      poster,
      vjName,
      vjSlug: slugify(vjName) || 'featured-vj',
      year: parsed.year,
      category: genre,
    });
  }
  return [...movies.values()];
}

function parseMovieDetailFast(
  html: string,
  fallbackSlug: string
): { title: string; vjName: string; category: string; year: string; synopsis: string; rawPoster: string } {
  const heading = html.match(/<h2\\b[^>]*>([\\s\\S]*?)<\\/h2>/i)?.[1]
    || html.match(/<meta\\b[^>]*property=["']og:title["'][^>]*content=["']([^"']*)["'][^>]*>/i)?.[1]
    || '';
  const parsed = extractTitleAndVj(htmlText(heading), fallbackSlug);
  const synopsis = htmlText(
    html.match(/<div\\b[^>]*class=["'][^"']*poster-dtl-item[^"']*["'][^>]*>[\\s\\S]*?<h3\\b[^>]*>([\\s\\S]*?)<\\/h3>/i)?.[1]
    || html.match(/<meta\\b[^>]*name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>/i)?.[1]
    || ''
  );
  const posterTag = html.match(/<div\\b[^>]*class=["'][^"']*dtl-poster-img[^"']*["'][^>]*>[\\s\\S]*?<img\\b[^>]*>/i)?.[0] || '';
  const poster = htmlAttribute(posterTag, 'src')
    || html.match(/<meta\\b[^>]*property=["']og:image["'][^>]*content=["']([^"']*)["'][^>]*>/i)?.[1]
    || '';
  const genres: string[] = [];
  for (const match of html.matchAll(/<a\\b([^>]*href=["'][^"']*genre_id=[^"']*["'][^>]*)>([\\s\\S]*?)<\\/a>/gi)) {
    const name = htmlText(match[2] || '') || htmlAttribute(match[1] || '', 'title');
    if (name && !genres.includes(name)) genres.push(name);
  }
  const dateText = htmlText(html.match(/<[^>]*class=["'][^"']*video-post-date[^"']*["'][^>]*>([\\s\\S]*?)<\\/[^>]+>/i)?.[1] || '');
  const year = parsed.year || dateText.match(/\\b((?:19|20)\\d{2})\\b/)?.[1] || '';
  return {
    title: parsed.title,
    vjName: parsed.vjName,
    category: genres.join(', '),
    year,
    synopsis,
    rawPoster: toAbsUpstreamImage(poster, IZENGAD_ORIGIN),
  };
}

function extractPlayerSourcesFast(
  html: string,
  registerVideo: (rawUrl: string) => string
): Array<{ url: string; quality: string; size: number; type: string }> {
  const candidates: Array<{ url: string; type?: string; label?: string; resolution?: string }> = [];
  const seen = new Set<string>();
  const add = (raw: string, type?: string, label?: string, resolution?: string) => {
    const url = decodeHtmlText(raw.trim()).replace(/&amp;/g, '&');
    if (!/^https?:\\/\\//i.test(url) || seen.has(url)) return;
    try {
      if (!isAllowedVideoHost(new URL(url).hostname)) return;
    } catch { return; }
    seen.add(url);
    candidates.push({url, type, label, resolution});
  };
  for (const match of html.matchAll(/<source\\b[^>]*>/gi)) {
    const tag = match[0];
    add(htmlAttribute(tag, 'src'), htmlAttribute(tag, 'type'), htmlAttribute(tag, 'label'), htmlAttribute(tag, 'res') || htmlAttribute(tag, 'size'));
  }
  for (const match of html.matchAll(/<video\\b[^>]*>/gi)) add(htmlAttribute(match[0], 'src'));
  if (candidates.length === 0) {
    for (const match of html.matchAll(/(https?:\\/\\/[^"'\\s<>]+(?:\\.(?:mp4|m3u8)(?:\\?[^"'\\s<>]*)?|dropbox\\.com\\/(?:scl\\/fi|s)\\/[^"'\\s<>]+))/gi)) {
      add(match[1]);
    }
  }
  return candidates.map((candidate) => {
    const qualityMatch = candidate.url.match(/(1080|720|480|360)p/i)
      || candidate.resolution?.match(/^(1080|720|480|360)$/)
      || candidate.label?.match(/(1080|720|480|360)p/i);
    const size = qualityMatch ? Number(qualityMatch[1]) : 720;
    const isHls = candidate.url.toLowerCase().includes('.m3u8') || (candidate.type || '').toLowerCase().includes('mpegurl');
    return {
      url: registerVideo(candidate.url),
      quality: qualityMatch ? `${qualityMatch[1]}p` : 'HD MP4',
      size,
      type: candidate.type || (isHls ? 'application/x-mpegURL' : 'video/mp4'),
    };
  }).sort((a, b) => b.size - a.size);
}

export async function handleEdgeApi(
  request: Request,
  env: EdgeEnv,
  _ctx: EdgeExecutionContext
): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname.startsWith('/m2afirimu')
    ? url.pathname.slice('/m2afirimu'.length) || '/'
    : url.pathname;
  const secret = env.TOKEN_SECRET;

  const registerMedia = (rawUrl: string) => `${PUBLIC_API_PREFIX}/media/${encodeOpaqueUrl(rawUrl, secret)}`;
  const registerVideo = (rawUrl: string) => `${PUBLIC_API_PREFIX}/video/${encodeOpaqueUrl(rawUrl, secret)}`;

  // 1. Opaque Image Proxy
  if (pathname.startsWith('/api/media/')) {
    const token = pathname.slice('/api/media/'.length);
    const raw = decodeOpaqueUrl(token, secret);
    if (!raw) return new Response('Not found', { status: 404 });

    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return new Response('Invalid protocol', { status: 400 });
      }
      if (!isAllowedImageHost(parsed.hostname)) {
        return new Response('Host not allowed', { status: 403 });
      }
      const imgHeaders: Record<string, string> = isSupportedShowHost(parsed.hostname)
        ? { 'User-Agent': NETO_APP_USER_AGENT, Referer: `${parsed.origin}/` }
        : { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36' };
      const upstream = await fetch(parsed.toString(), {
        headers: imgHeaders,
      });
      if (!upstream.ok) return new Response('Not found', { status: 404 });

      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      if (!contentType.startsWith('image/')) {
        return new Response('Not an image', { status: 400 });
      }
      return new Response(upstream.body, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Cache-Control': 'public, max-age=604800, immutable',
        },
      });
    } catch {
      return new Response('Invalid URL', { status: 400 });
    }
  }

  // 2. Lazy On-Demand Poster Resolver & Proxy
  if (pathname.startsWith('/api/poster/')) {
    const rest = pathname.slice('/api/poster/'.length).split('/');
    const kind = rest[0];
    const slug = rest[1] || '';
    if ((kind !== 'movie' && kind !== 'series') || !isValidSlug(slug)) {
      return new Response('Invalid request', { status: 400 });
    }

    return cachedJsonFetch(request, 86400, async () => {
      let rawPoster = '';
      if (kind === 'movie') {
        const parsedSlug = parseIzengadMovieSlug(slug);
        if (!parsedSlug) return new Response('Not found', { status: 404 });
        const detail = await fetchUpstreamHtml(parsedSlug.detailsPath, `${IZENGAD_ORIGIN}/`, IZENGAD_ORIGIN);
        if (!detail.ok) return new Response('Not found', { status: 404 });
        rawPoster = parseIzengadMovieDetailHtml(detail.text, IZENGAD_ORIGIN, parsedSlug.pathSlug).rawPoster;
      } else {
        const decoded = decodeShowSlug(slug);
        if (!decoded) return new Response('Not found', { status: 404 });
        const detail = await fetchUpstreamHtml(decoded.path, `${decoded.origin}/`, decoded.origin);
        if (!detail.ok) return new Response('Not found', { status: 404 });
        rawPoster = parseShowDetailHtml(detail.text, decoded.origin, {
          seriesSlug: slug,
          fallbackTitle: 'Series',
          fallbackVj: decoded.vjName,
          registerMedia,
        }).rawPoster;
      }

      if (!rawPoster) return new Response('Poster not found', { status: 404 });
      const parsed = new URL(rawPoster);
      if (!isAllowedImageHost(parsed.hostname)) {
        return new Response('Host not allowed', { status: 403 });
      }

      const posterHeaders: Record<string, string> = isSupportedShowHost(parsed.hostname)
        ? { 'User-Agent': NETO_APP_USER_AGENT, Referer: `${parsed.origin}/` }
        : { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36' };
      const imgRes = await fetch(parsed.toString(), {
        headers: posterHeaders,
      });
      if (!imgRes.ok) return new Response('Not found', { status: 404 });

      const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
      if (!contentType.startsWith('image/')) {
        return new Response('Not an image', { status: 400 });
      }
      return new Response(imgRes.body, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Cache-Control': 'public, max-age=86400',
        },
      });
    });
  }

  // 3. Edge Preload Warmer (resolves CDN redirect + warms Edge connection)
  if (pathname.startsWith('/api/preload/')) {
    const token = pathname.slice('/api/preload/'.length);
    const raw = decodeOpaqueUrl(token, secret);
    if (!raw) return jsonResponse({ ok: false }, 404);
    try {
      const parsed = new URL(raw);
      if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && isAllowedVideoHost(parsed.hostname)) {
        _ctx.waitUntil(resolveDirectVideoUrl(parsed.toString()).catch(() => undefined));
        return jsonResponse({ ok: true, cachedBytes: 0, totalSize: null }, 200, 0);
      }
    } catch {
      // Ignore invalid URL
    }
    return jsonResponse({ ok: false }, 400);
  }

  // 4. Opaque Byte-Range Video & HLS Playlist Proxy
  if (pathname.startsWith('/api/video/')) {
    const token = pathname.slice('/api/video/'.length);
    const raw = decodeOpaqueUrl(token, secret);
    if (!raw) return new Response('Stream not found', { status: 404 });

    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return new Response('Invalid protocol', { status: 400 });
      }
      if (!isAllowedVideoHost(parsed.hostname)) {
        return new Response('Stream host not allowed', { status: 403 });
      }

      const isLikelyHls = parsed.pathname.toLowerCase().endsWith('.m3u8');
      let targetUrl = parsed.toString();
      if (!isLikelyHls && parsed.hostname.toLowerCase().endsWith('dropbox.com')) {
        targetUrl = await resolveDirectVideoUrl(targetUrl);
      }

      const rawRange = request.headers.get('range');
      const isInitialOpenZero = Boolean(rawRange && /^bytes=0-\s*$/i.test(rawRange.trim()));
      const maxChunk = isInitialOpenZero ? 1024 * 1024 : 12 * 1024 * 1024;

      const buildEdgeVideoHeaders = (uStr: string): Headers => {
        const uHost = new URL(uStr).hostname;
        const isShow = isSupportedShowHost(uHost);
        const h = new Headers({
          'User-Agent': isShow
            ? NETO_APP_USER_AGENT
            : 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        });
        if (isShow) h.set('Referer', `${new URL(uStr).origin}/`);
        const clamped = clampRangeHeader(rawRange, maxChunk);
        if (clamped) h.set('Range', clamped);
        return h;
      };

      let upstream = await fetch(targetUrl, {
        method: request.method === 'HEAD' ? 'HEAD' : 'GET',
        headers: buildEdgeVideoHeaders(targetUrl),
      });

      if (
        targetUrl !== parsed.toString() &&
        (upstream.status === 403 || upstream.status === 404 || upstream.status === 410)
      ) {
        targetUrl = parsed.toString();
        upstream = await fetch(targetUrl, {
          method: request.method === 'HEAD' ? 'HEAD' : 'GET',
          headers: buildEdgeVideoHeaders(targetUrl),
        });
      }

      if (!upstream.ok && upstream.status !== 206) {
        if (upstream.status === 429 && !isLikelyHls) {
          return new Response(null, {
            status: 302,
            headers: {
              Location: targetUrl,
              'Referrer-Policy': 'no-referrer',
              'Cache-Control': 'no-store',
            },
          });
        }
        const status =
          upstream.status === 404 ? 404 : upstream.status === 429 ? 429 : 502;
        return new Response(
          status === 429 ? 'Daily stream limit reached' : 'Stream unavailable',
          { status }
        );
      }

      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
      const isHlsManifest = contentType.includes('mpegurl') || isLikelyHls;

      if (isHlsManifest) {
        const playlistText = await upstream.text();
        const rewritten = rewriteHlsManifestCore(
          playlistText,
          targetUrl,
          registerVideo
        );
        return new Response(rewritten, {
          status: 200,
          headers: {
            'Content-Type': 'application/vnd.apple.mpegurl',
            'Content-Disposition': 'inline',
            'X-Content-Type-Options': 'nosniff',
            'Cache-Control': 'no-store',
          },
        });
      }

      const outHeaders = new Headers();
      for (const h of [
        'content-type',
        'content-length',
        'content-range',
        'accept-ranges',
        'etag',
        'last-modified',
      ]) {
        const val = upstream.headers.get(h);
        if (val) outHeaders.set(h, val);
      }
      if (!outHeaders.has('accept-ranges')) {
        outHeaders.set('Accept-Ranges', 'bytes');
      }
      outHeaders.set('Content-Disposition', 'inline');
      outHeaders.set('X-Content-Type-Options', 'nosniff');
      outHeaders.set('Cache-Control', 'private, max-age=600');

      return new Response(upstream.body, {
        status: upstream.status,
        headers: outHeaders,
      });
    } catch {
      return new Response('Stream error', { status: 500 });
    }
  }

  // 4. Home Catalog (60s Edge cache for fresh updates)
  if (pathname === '/api/home') {
    return cachedJsonFetch(request, 60, async () => {
      const [homeRes, m1Res, m2Res, netowatchData, vex1Res] = await Promise.all([
        fetchUpstreamHtmlCached('/', 60, IZENGAD_ORIGIN),
        fetchUpstreamHtmlCached('/movies?page=1', 60, IZENGAD_ORIGIN),
        fetchUpstreamHtmlCached('/movies?page=2', 60, IZENGAD_ORIGIN),
        fetchNetoWatchSeriesMerged(registerMedia),
        fetchUpstreamHtmlCached('/shows?page=1', 60, VEXVJ_ORIGIN),
      ]);

      const movieMap = new Map<string, MovieItem>();
      const seriesMap = new Map<string, SeriesItem>();
      let maxMoviePages = 97;

      const ingestHtml = (res: { ok: boolean; text: string }, origin: string, trackPages = false) => {
        if (!res.ok) return;
        const parsed = parseIzengadListingHtml(res.text, origin, { registerMedia });
        if (trackPages && parsed.maxPage > 1) maxMoviePages = parsed.maxPage;
        for (const m of parsed.movies) {
          const prev = movieMap.get(m.slug);
          const next = toPublicMovie(m);
          movieMap.set(m.slug, {
            ...next,
            poster: next.poster.startsWith(`${PUBLIC_API_PREFIX}/media/`) ? next.poster : prev?.poster || next.poster,
          });
        }
        for (const s of parsed.shows) {
          if (!seriesMap.has(s.slug)) seriesMap.set(s.slug, toPublicSeries(s));
        }
      };

      ingestHtml(homeRes, IZENGAD_ORIGIN);
      ingestHtml(m1Res, IZENGAD_ORIGIN, true);
      ingestHtml(m2Res, IZENGAD_ORIGIN);
      ingestHtml(vex1Res, VEXVJ_ORIGIN);

      for (const m of netowatchData.movies) {
        if (!movieMap.has(m.slug)) movieMap.set(m.slug, m);
      }
      for (const s of netowatchData.series) {
        if (!seriesMap.has(s.slug)) seriesMap.set(s.slug, s);
      }

      const movies = [...movieMap.values()].sort((a, b) => {
        const idA = Number(a.slug.match(/--m(\d+)$/)?.[1] || 0);
        const idB = Number(b.slug.match(/--m(\d+)$/)?.[1] || 0);
        return idB - idA;
      });
      const series = [...seriesMap.values()];
      const vjs = buildVjsFromCatalog(movies, series);

      const payload: HomeCatalogData = {
        featured: movies.slice(0, 8),
        trendingMovies: movies.slice(0, 16),
        latestMovies: movies.slice(0, 16),
        featuredSeries: series.slice(0, 12),
        topVjs: vjs.slice(0, 12),
        requiresAuth: false,
        stats: {
          moviesCount: Math.max(movies.length, maxMoviePages * 18),
          seriesCount: series.length,
          vjsCount: vjs.length,
        },
      };
      return jsonResponse(payload, 200, 60);
    });
  }

  // 5. Paginated Movies Catalog
  if (pathname === '/api/movies') {
    return cachedJsonFetch(request, 120, async () => {
      const q = (url.searchParams.get('q') || '').trim().slice(0, 100);
      const vjSlug = (url.searchParams.get('vj') || '').trim();
      const year = (url.searchParams.get('year') || '').trim();
      const sort = url.searchParams.get('sort') === 'az' ? 'az' : 'new';
      const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 36, 1), 72);
      const page = Math.max(Number(url.searchParams.get('page')) || 1, 1);

      const collected: MovieItem[] = [];
      const seen = new Set<string>();

      const homeRes = await fetchUpstreamHtmlCached('/', 120, IZENGAD_ORIGIN);
      const homeMovies = homeRes.ok
        ? parseIzengadListingHtml(homeRes.text, IZENGAD_ORIGIN, { registerMedia }).movies.map(toPublicMovie)
        : [];

      if (q || vjSlug) {
        const searchTerm = q || vjSlug.replace(/^vj-/, 'vj ');
        const [searchRes, p1Res, p2Res] = await Promise.all([
          fetchUpstreamHtmlCached(
            `/search_elastic?s=${encodeURIComponent(searchTerm)}`,
            120,
            IZENGAD_ORIGIN
          ),
          fetchUpstreamHtmlCached('/movies?page=1', 120, IZENGAD_ORIGIN),
          fetchUpstreamHtmlCached('/movies?page=2', 120, IZENGAD_ORIGIN),
        ]);

        for (const r of [searchRes, p1Res, p2Res]) {
          if (!r.ok) continue;
          const parsed = parseIzengadListingHtml(r.text, IZENGAD_ORIGIN, { registerMedia });
          for (const m of parsed.movies) {
            if (!seen.has(m.slug)) {
              seen.add(m.slug);
              collected.push(toPublicMovie(m));
            }
          }
        }
        for (const hm of homeMovies) {
          if (!seen.has(hm.slug)) {
            seen.add(hm.slug);
            collected.push(hm);
          }
        }

        let filtered = collected;
        if (vjSlug) filtered = filtered.filter((m) => m.vjSlug === vjSlug);
        if (q) {
          const ql = q.toLowerCase();
          filtered = filtered.filter(
            (m) => m.title.toLowerCase().includes(ql) || m.vjName.toLowerCase().includes(ql)
          );
        }
        if (/^\d{4}$/.test(year)) filtered = filtered.filter((m) => m.year === year);
        if (sort === 'az') filtered.sort((a, b) => a.title.localeCompare(b.title));

        const total = filtered.length;
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const safePage = Math.min(page, totalPages);
        const start = (safePage - 1) * limit;
        const years = [...new Set(filtered.map((m) => m.year).filter((y): y is string => Boolean(y)))].sort(
          (a, b) => Number(b) - Number(a)
        );

        return jsonResponse(
          {
            movies: filtered.slice(start, start + limit),
            vjs: buildVjsFromCatalog(collected, []),
            years,
            total,
            page: safePage,
            totalPages,
            syncing: false,
            requiresAuth: false,
          },
          200,
          120
        );
      }

      const startIndex = (page - 1) * limit;
      const endIndex = startIndex + limit - 1;
      const firstUpPage = Math.floor(startIndex / 18) + 1;
      const lastUpPage = Math.floor(endIndex / 18) + 1;
      const upPages: number[] = [];
      for (let p = firstUpPage; p <= lastUpPage; p++) upPages.push(p);

      const responses = await Promise.all(
        upPages.map((p) => {
          const target = sort === 'az' ? `/movies?filter=alpha&page=${p}` : `/movies?page=${p}`;
          return fetchUpstreamHtmlCached(target, 60, IZENGAD_ORIGIN);
        })
      );

      let maxPage = 1;
      for (const r of responses) {
        if (!r.ok) continue;
        const parsed = parseIzengadListingHtml(r.text, IZENGAD_ORIGIN, { registerMedia });
        if (parsed.maxPage > maxPage) maxPage = parsed.maxPage;
        for (const m of parsed.movies) {
          if (!seen.has(m.slug)) {
            seen.add(m.slug);
            collected.push(toPublicMovie(m));
          }
        }
      }

      if (sort === 'new') {
        collected.sort((a, b) => {
          const idA = Number(a.slug.match(/--m(\d+)$/)?.[1] || 0);
          const idB = Number(b.slug.match(/--m(\d+)$/)?.[1] || 0);
          return idB - idA;
        });
      } else {
        collected.sort((a, b) => a.title.localeCompare(b.title));
      }

      const offsetInFirst = startIndex - (firstUpPage - 1) * 18;
      let paged = collected.slice(offsetInFirst, offsetInFirst + limit);
      if (/^\d{4}$/.test(year)) {
        paged = paged.filter((m) => m.year === year);
      }

      const estimatedTotal = Math.max(paged.length + startIndex, maxPage * 18);
      const totalPages = Math.max(1, Math.ceil(estimatedTotal / limit));
      const years = [...new Set(collected.map((m) => m.year).filter((y): y is string => Boolean(y)))].sort(
        (a, b) => Number(b) - Number(a)
      );

      return jsonResponse(
        {
          movies: paged,
          vjs: buildVjsFromCatalog([...homeMovies, ...collected], []),
          years,
          total: estimatedTotal,
          page,
          totalPages,
          syncing: false,
          requiresAuth: false,
        },
        200,
        60
      );
    });
  }

  // 6. Movie Detail & Playable Video Stream
  if (pathname.startsWith('/api/movie/')) {
    const slug = pathname.slice('/api/movie/'.length);
    if (!isValidSlug(slug)) {
      return jsonResponse({ error: 'Invalid movie identifier.' }, 400);
    }
    const parsedSlug = parseIzengadMovieSlug(slug);
    if (!parsedSlug) return jsonResponse({ error: 'Movie not found.' }, 404);

    return cachedJsonFetch(request, 90, async () => {
      const refresh = url.searchParams.get('refresh') === '1';
      const [detailRes, watchRes, homeRes] = await Promise.all([
        fetchUpstreamHtmlCached(parsedSlug.detailsPath, 300, IZENGAD_ORIGIN),
        fetchUpstreamHtmlCached(
          parsedSlug.watchPath,
          refresh ? 0 : 180,
          IZENGAD_ORIGIN,
          `${IZENGAD_ORIGIN}${parsedSlug.detailsPath}`
        ),
        fetchUpstreamHtmlCached('/movies?page=1', 120, IZENGAD_ORIGIN),
      ]);
  
      if (!detailRes.ok && !watchRes.ok) {
        return jsonResponse({ error: 'Movie not found.' }, 404);
      }
  
      const meta = detailRes.ok
        ? parseIzengadMovieDetailHtml(detailRes.text, IZENGAD_ORIGIN, parsedSlug.pathSlug)
        : { title: parsedSlug.pathSlug.replace(/-/g, ' '), vjName: 'M2A Featured VJ', category: '', year: '', synopsis: '', rawPoster: '', watchUrl: '' };
  
      const vjName = meta.vjName || 'M2A Featured VJ';
      const vjSlug = slugify(vjName) || 'featured-vj';
      const poster = meta.rawPoster ? registerMedia(meta.rawPoster) : `${PUBLIC_API_PREFIX}/poster/movie/${slug}`;
      const sources = watchRes.ok
        ? await extractPlayerSourcesCore(watchRes.text, registerVideo)
        : [];
  
      const movie: MovieItem = {
        slug,
        title: meta.title || parsedSlug.pathSlug.replace(/-/g, ' '),
        poster,
        vjName,
        vjSlug,
        year: meta.year || undefined,
        category: meta.category || undefined,
        synopsis:
          meta.synopsis ||
          `${meta.title || 'This film'} presented in Luganda narration by ${vjName} on M2A FIRIMU.`,
        sources,
      };
  
      const homeParsed = homeRes.ok
        ? parseIzengadListingHtml(homeRes.text, IZENGAD_ORIGIN, { registerMedia }).movies.map(toPublicMovie)
        : [];
      const others = homeParsed.filter((m) => m.slug !== slug);
      const moreByVj = others.filter((m) => m.vjSlug === vjSlug).slice(0, 6);
      const related = others.filter((m) => m.vjSlug !== vjSlug).slice(0, 6);
  
      if (sources[0]?.url.startsWith(`${PUBLIC_API_PREFIX}/video/`)) {
        const rawFirst = decodeOpaqueUrl(sources[0].url.slice(`${PUBLIC_API_PREFIX}/video/`.length), secret);
        if (rawFirst) {
          _ctx.waitUntil(resolveDirectVideoUrl(rawFirst).catch(() => undefined));
        }
      }
  
      return jsonResponse({ movie, moreByVj, related }, 200, sources.length > 0 ? 60 : 0);
    });
  }

  // 7. VJs Directory
  if (pathname === '/api/vjs') {
    return cachedJsonFetch(request, 180, async () => {
      const [homeRes, m1Res, m2Res, netowatchData] = await Promise.all([
        fetchUpstreamHtmlCached('/', 180, IZENGAD_ORIGIN),
        fetchUpstreamHtmlCached('/movies?page=1', 180, IZENGAD_ORIGIN),
        fetchUpstreamHtmlCached('/movies?page=2', 180, IZENGAD_ORIGIN),
        fetchNetoWatchSeriesMerged(registerMedia),
      ]);
      const movies: MovieItem[] = [];
      for (const r of [homeRes, m1Res, m2Res]) {
        if (!r.ok) continue;
        movies.push(
          ...parseIzengadListingHtml(r.text, IZENGAD_ORIGIN, { registerMedia }).movies.map(toPublicMovie)
        );
      }
      const vjs = buildVjsFromCatalog(movies, netowatchData.series);
      return jsonResponse({ vjs, requiresAuth: false }, 200, 180);
    });
  }

  // 8. VJ Detail Profile
  if (pathname.startsWith('/api/vj/')) {
    const slug = pathname.slice('/api/vj/'.length);
    if (!isValidSlug(slug)) {
      return jsonResponse({ error: 'Invalid VJ identifier.' }, 400);
    }

    return cachedJsonFetch(request, 120, async () => {
      const vjSearchTerm = slug.replace(/-/g, ' ');
      const [searchRes, homeRes, m1Res, netowatchData] = await Promise.all([
        fetchUpstreamHtmlCached(
          `/search_elastic?s=${encodeURIComponent(vjSearchTerm)}`,
          120,
          IZENGAD_ORIGIN
        ),
        fetchUpstreamHtmlCached('/', 120, IZENGAD_ORIGIN),
        fetchUpstreamHtmlCached('/movies?page=1', 120, IZENGAD_ORIGIN),
        fetchNetoWatchSeriesMerged(registerMedia),
      ]);

      const moviesMap = new Map<string, MovieItem>();
      const seriesMap = new Map<string, SeriesItem>();

      for (const r of [searchRes, homeRes, m1Res]) {
        if (!r.ok) continue;
        const parsed = parseIzengadListingHtml(r.text, IZENGAD_ORIGIN, { registerMedia });
        for (const m of parsed.movies) {
          if (m.vjSlug === slug && !moviesMap.has(m.slug)) moviesMap.set(m.slug, toPublicMovie(m));
        }
        for (const s of parsed.shows) {
          if (s.vjSlug === slug && !seriesMap.has(s.slug)) seriesMap.set(s.slug, toPublicSeries(s));
        }
      }

      for (const s of netowatchData.series) {
        if (s.vjSlug === slug && !seriesMap.has(s.slug)) seriesMap.set(s.slug, s);
      }

      const movies = [...moviesMap.values()];
      const series = [...seriesMap.values()];
      if (movies.length === 0 && series.length === 0) {
        return jsonResponse({ error: 'VJ profile not found.' }, 404);
      }

      const vjName = movies[0]?.vjName || series[0]?.vjName || normalizeVjName(vjSearchTerm);
      const vj: VjItem = {
        slug,
        name: vjName,
        avatar: movies[0]?.poster || series[0]?.poster || '',
        movieCount: movies.length,
        seriesCount: series.length,
      };

      return jsonResponse({ vj, movies, series, requiresAuth: false }, 200, 120);
    });
  }

  // 9. Paginated Series Catalog
  if (pathname === '/api/series') {
    return cachedJsonFetch(request, 120, async () => {
      const q = (url.searchParams.get('q') || '').trim().slice(0, 100);
      const vjSlug = (url.searchParams.get('vj') || '').trim();
      const genreSlug = (url.searchParams.get('genre') || '').trim();
      const sort = url.searchParams.get('sort') === 'az' ? 'az' : 'new';
      const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 36, 1), 72);
      const page = Math.max(Number(url.searchParams.get('page')) || 1, 1);

      const [netowatchData, vex1, gol1] = await Promise.all([
        fetchNetoWatchSeriesMerged(registerMedia),
        fetchUpstreamHtmlCached('/shows?page=1', 120, VEXVJ_ORIGIN),
        fetchUpstreamHtmlCached('/shows?page=1', 120, GOLOMU_ORIGIN),
      ]);

      const seriesMap = new Map<string, SeriesItem>();
      for (const s of netowatchData.series) seriesMap.set(s.slug, s);

      for (const [r, origin] of [
        [vex1, VEXVJ_ORIGIN],
        [gol1, GOLOMU_ORIGIN],
      ] as const) {
        if (!r.ok) continue;
        const parsed = parseIzengadListingHtml(r.text, origin, { registerMedia });
        for (const s of parsed.shows) {
          if (!seriesMap.has(s.slug)) seriesMap.set(s.slug, toPublicSeries(s));
        }
      }

      if (q) {
        const searchRes = await fetchUpstreamHtmlCached(
          `/search_elastic?s=${encodeURIComponent(q)}`,
          120,
          IZENGAD_ORIGIN
        );
        if (searchRes.ok) {
          const parsed = parseIzengadListingHtml(searchRes.text, IZENGAD_ORIGIN, { registerMedia });
          for (const s of parsed.shows) {
            if (!seriesMap.has(s.slug)) seriesMap.set(s.slug, toPublicSeries(s));
          }
        }
      }

      let items = [...seriesMap.values()];
      if (vjSlug) items = items.filter((s) => s.vjSlug === vjSlug);
      if (genreSlug) {
        const gLower = slugify(genreSlug);
        items = items.filter((s) =>
          (s.genre || '')
            .split(',')
            .some((part) => slugify(part) === gLower)
        );
      }
      if (q) {
        const ql = q.toLowerCase();
        items = items.filter(
          (s) =>
            s.title.toLowerCase().includes(ql) ||
            s.vjName.toLowerCase().includes(ql) ||
            (s.genre || '').toLowerCase().includes(ql)
        );
      }
      if (sort === 'az') items.sort((a, b) => a.title.localeCompare(b.title));

      const total = items.length;
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const safePage = Math.min(page, totalPages);
      const start = (safePage - 1) * limit;

      return jsonResponse(
        {
          series: items.slice(start, start + limit),
          vjs: buildVjsFromCatalog([], [...seriesMap.values()]),
          genres: netowatchData.genres,
          total,
          page: safePage,
          totalPages,
          syncing: false,
          requiresAuth: false,
        },
        200,
        120
      );
    });
  }

  // 10. Series Detail & Seasons/Episodes
  if (pathname.startsWith('/api/series/')) {
    const slug = pathname.slice('/api/series/'.length);
    if (!isValidSlug(slug)) {
      return jsonResponse({ error: 'Invalid series identifier.' }, 400);
    }

    const decoded = decodeShowSlug(slug);
    if (!decoded) return jsonResponse({ error: 'Series not found.' }, 404);

    return cachedJsonFetch(request, 300, async () => {
      const [detailRes, vex1] = await Promise.all([
        fetchUpstreamHtmlCached(decoded.path, 300, decoded.origin),
        fetchUpstreamHtmlCached('/shows?page=1', 120, VEXVJ_ORIGIN),
      ]);
      if (!detailRes.ok) return jsonResponse({ error: 'Series not found.' }, 404);

      const fallbackTitle =
        decoded.path.split('/').filter(Boolean).slice(-2, -1)[0]?.replace(/-/g, ' ') || 'Series';
      const parsed = parseShowDetailHtml(detailRes.text, decoded.origin, {
        seriesSlug: slug,
        fallbackTitle,
        fallbackVj: decoded.vjName,
        registerMedia,
      });

      const poster = parsed.rawPoster ? registerMedia(parsed.rawPoster) : `${PUBLIC_API_PREFIX}/poster/series/${slug}`;

      let seasons: SeasonGroup[] = [];
      if (parsed.seasonLinks.length > 0) {
        seasons = await Promise.all(
          parsed.seasonLinks.map(async (sl) => {
            const epRes = await fetchUpstreamHtmlCached(sl.path, 300, decoded.origin);
            const episodes = epRes.ok
              ? parseShowSeasonEpisodesHtml(epRes.text, decoded.origin, {
                  seriesSlug: slug,
                  seasonNumber: sl.seasonNumber,
                  seriesTitle: parsed.title,
                  vjName: parsed.vjName,
                  vjSlug: parsed.vjSlug,
                  fallbackThumbnail: poster,
                  registerMedia,
                })
              : [];
            return {
              seasonNumber: sl.seasonNumber,
              label: sl.label,
              episodes,
            };
          })
        );
      } else if (parsed.inlineEpisodes.length > 0) {
        seasons = [
          {
            seasonNumber: 1,
            label: 'Season 1',
            episodes: parsed.inlineEpisodes,
          },
        ];
      }

      seasons.sort((a, b) => a.seasonNumber - b.seasonNumber);
      const firstEpisodeSlug = seasons.flatMap((s) => s.episodes)[0]?.slug;

      const series: SeriesItem = {
        slug,
        title: parsed.title,
        poster,
        vjName: parsed.vjName,
        vjSlug: parsed.vjSlug,
        genre: parsed.genre || undefined,
        synopsis: parsed.synopsis || `${parsed.title} translated in Luganda by ${parsed.vjName}.`,
        seasons,
        firstEpisodeSlug,
      };

      const relatedSeries = vex1.ok
        ? parseIzengadListingHtml(vex1.text, VEXVJ_ORIGIN, { registerMedia })
            .shows.map(toPublicSeries)
            .filter((s) => s.slug !== slug)
            .slice(0, 6)
        : [];

      return jsonResponse({ series, relatedSeries }, 200, 300);
    });
  }

  // 11. Episode Detail & Playable Stream
  if (pathname.startsWith('/api/episode/')) {
    const slug = pathname.slice('/api/episode/'.length);
    if (!isValidSlug(slug)) {
      return jsonResponse({ error: 'Invalid episode identifier.' }, 400);
    }

    const parsedEp = parseShowEpisodeSlug(slug);
    if (!parsedEp) return jsonResponse({ error: 'Episode not found.' }, 404);
    const decodedSeries = decodeShowSlug(parsedEp.seriesSlug);
    if (!decodedSeries) return jsonResponse({ error: 'Episode not found.' }, 404);

    return cachedJsonFetch(request, 90, async () => {
      const refresh = url.searchParams.get('refresh') === '1';
      const [detailRes, epWatchRes] = await Promise.all([
        fetchUpstreamHtmlCached(decodedSeries.path, 300, decodedSeries.origin),
        fetchUpstreamHtmlCached(
          parsedEp.epPath,
          refresh ? 0 : 180,
          parsedEp.origin,
          `${parsedEp.origin}${decodedSeries.path}`
        ),
      ]);
  
      if (!detailRes.ok) return jsonResponse({ error: 'Episode not found.' }, 404);
  
      const fallbackTitle =
        decodedSeries.path.split('/').filter(Boolean).slice(-2, -1)[0]?.replace(/-/g, ' ') || 'Series';
      const parsedSeries = parseShowDetailHtml(detailRes.text, decodedSeries.origin, {
        seriesSlug: parsedEp.seriesSlug,
        fallbackTitle,
        fallbackVj: decodedSeries.vjName,
        registerMedia,
      });
  
      const poster = parsedSeries.rawPoster
        ? registerMedia(parsedSeries.rawPoster)
        : `${PUBLIC_API_PREFIX}/poster/series/${parsedEp.seriesSlug}`;
  
      let seasons: SeasonGroup[] = [];
      if (parsedSeries.seasonLinks.length > 0) {
        seasons = await Promise.all(
          parsedSeries.seasonLinks.map(async (sl) => {
            const epRes = await fetchUpstreamHtmlCached(sl.path, 300, decodedSeries.origin);
            const episodes = epRes.ok
              ? parseShowSeasonEpisodesHtml(epRes.text, decodedSeries.origin, {
                  seriesSlug: parsedEp.seriesSlug,
                  seasonNumber: sl.seasonNumber,
                  seriesTitle: parsedSeries.title,
                  vjName: parsedSeries.vjName,
                  vjSlug: parsedSeries.vjSlug,
                  fallbackThumbnail: poster,
                  registerMedia,
                })
              : [];
            return {
              seasonNumber: sl.seasonNumber,
              label: sl.label,
              episodes,
            };
          })
        );
      } else if (parsedSeries.inlineEpisodes.length > 0) {
        seasons = [
          {
            seasonNumber: 1,
            label: 'Season 1',
            episodes: parsedSeries.inlineEpisodes,
          },
        ];
      }
  
      seasons.sort((a, b) => a.seasonNumber - b.seasonNumber);
      const flatEpisodes = seasons.flatMap((s) => s.episodes);
      const idx = flatEpisodes.findIndex((item) => item.slug === slug);
      const episode =
        flatEpisodes[idx] || {
          id: parsedEp.epPath.split('/').pop() || '1',
          slug,
          title: `Episode ${parsedEp.episodeNumber}`,
          seasonNumber: parsedEp.seasonNumber,
          episodeNumber: parsedEp.episodeNumber,
          thumbnail: poster,
          seriesSlug: parsedEp.seriesSlug,
          seriesTitle: parsedSeries.title,
          vjName: parsedSeries.vjName,
          vjSlug: parsedSeries.vjSlug,
        };
  
      const prevEpisode = idx > 0 ? flatEpisodes[idx - 1] : null;
      const nextEpisode =
        idx >= 0 && idx < flatEpisodes.length - 1 ? flatEpisodes[idx + 1] : null;
  
      const sources = epWatchRes.ok
        ? await extractPlayerSourcesCore(epWatchRes.text, registerVideo)
        : [];
  
      const series: SeriesItem = {
        slug: parsedEp.seriesSlug,
        title: parsedSeries.title,
        poster,
        vjName: parsedSeries.vjName,
        vjSlug: parsedSeries.vjSlug,
        genre: parsedSeries.genre || undefined,
        synopsis:
          parsedSeries.synopsis ||
          `${parsedSeries.title} translated in Luganda by ${parsedSeries.vjName}.`,
        seasons,
        firstEpisodeSlug: flatEpisodes[0]?.slug,
      };
  
      if (sources[0]?.url.startsWith(`${PUBLIC_API_PREFIX}/video/`)) {
        const rawFirst = decodeOpaqueUrl(sources[0].url.slice(`${PUBLIC_API_PREFIX}/video/`.length), secret);
        if (rawFirst) {
          _ctx.waitUntil(resolveDirectVideoUrl(rawFirst).catch(() => undefined));
        }
      }
  
      return jsonResponse(
        {
          episode,
          series,
          streams: [],
          sources,
          prevEpisode,
          nextEpisode,
        },
        200,
        sources.length > 0 ? 60 : 0
      );
    });
  }

  // 12. Global Search
  if (pathname === '/api/search') {
    const q = (url.searchParams.get('q') || '').trim().slice(0, 100);
    if (!q) {
      return jsonResponse({ movies: [], series: [], vjs: [], requiresAuth: false }, 200, 0);
    }

    return cachedJsonFetch(request, 120, async () => {
      const [searchRes, netowatchData] = await Promise.all([
        fetchUpstreamHtml(`/search_elastic?s=${encodeURIComponent(q)}`, `${IZENGAD_ORIGIN}/`, IZENGAD_ORIGIN),
        fetchNetoWatchSeriesMerged(registerMedia),
      ]);

      const moviesMap = new Map<string, MovieItem>();
      const seriesMap = new Map<string, SeriesItem>();
      if (searchRes.ok) {
        const parsed = parseIzengadListingHtml(searchRes.text, IZENGAD_ORIGIN, { registerMedia });
        for (const m of parsed.movies) {
          if (!moviesMap.has(m.slug)) moviesMap.set(m.slug, toPublicMovie(m));
        }
        for (const s of parsed.shows) {
          if (!seriesMap.has(s.slug)) seriesMap.set(s.slug, toPublicSeries(s));
        }
      }

      const qLower = q.toLowerCase();
      for (const s of netowatchData.series) {
        if (
          !seriesMap.has(s.slug) &&
          (s.title.toLowerCase().includes(qLower) ||
            s.vjName.toLowerCase().includes(qLower) ||
            (s.genre || '').toLowerCase().includes(qLower))
        ) {
          seriesMap.set(s.slug, s);
        }
      }

      const allMovies = [...moviesMap.values()];
      const allSeries = [...seriesMap.values()];
      const vjs = buildVjsFromCatalog(allMovies, netowatchData.series).filter((v) =>
        v.name.toLowerCase().includes(qLower)
      );

      return jsonResponse(
        {
          movies: allMovies,
          series: allSeries,
          vjs,
          requiresAuth: false,
        },
        200,
        120
      );
    });
  }

  return jsonResponse({ error: 'API route not found.' }, 404);
}
