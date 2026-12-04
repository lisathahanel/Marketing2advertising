import {
  crawlAllPagesInBackground,
  drainPendingTokenWrites,
  exportCatalogState,
  fetchVjCatalog,
  getEpisodeDetail,
  getHomeCatalog,
  getCatalogStatus,
  getMovieDetail,
  getMoviesCatalog,
  getSeriesCatalog,
  getSeriesDetail,
  getVjsCatalog,
  importCatalogState,
  isValidSlug,
  registerVideoToken,
  resolveMediaToken,
  resolvePosterRawUrl,
  resolveVideoToken,
  searchAll,
  syncLatestUpdates,
} from './src/server/catalog.ts';

interface CatalogCache {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

interface WorkerEnv {
  CATALOG_CACHE: CatalogCache;
}

interface ExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void;
}

const CACHE_KEY = 'catalog-state-v1';
const CACHE_TTL_SECONDS = 60 * 60 * 24 * 14;
const allowedOrigins = new Set([
  'https://marketing2advertising.com',
  'https://www.marketing2advertising.com',
  'http://localhost:5173',
]);

let catalogLoaded = false;
let catalogLoadPromise: Promise<void> | null = null;

function corsHeaders(request: Request): Headers {
  const headers = new Headers();
  const origin = request.headers.get('Origin');
  if (origin && allowedOrigins.has(origin)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Vary', 'Origin');
    headers.set('Access-Control-Allow-Methods', 'GET,HEAD,OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type,Range');
    headers.set('Access-Control-Expose-Headers', 'Accept-Ranges,Content-Length,Content-Range,Content-Type');
  }
  return headers;
}

function jsonResponse(request: Request, data: unknown, status = 200): Response {
  const headers = corsHeaders(request);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(data), { status, headers });
}

function textResponse(
  request: Request,
  body: string,
  status = 200,
  extraHeaders?: HeadersInit,
): Response {
  const headers = corsHeaders(request);
  new Headers(extraHeaders).forEach((value, key) => headers.set(key, value));
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'text/plain; charset=utf-8');
  return new Response(body, { status, headers });
}

function withCors(request: Request, response: Response): Response {
  const headers = new Headers(response.headers);
  corsHeaders(request).forEach((value, key) => headers.set(key, value));
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function isAllowedImageHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower === 'image.tmdb.org' ||
    lower === 'i.ibb.co' ||
    lower === 'movviez.com' ||
    lower.endsWith('.movviez.com') ||
    lower.endsWith('.b-cdn.net')
  );
}

function isAllowedVideoHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower === 'movviez.com' ||
    lower.endsWith('.movviez.com') ||
    lower.endsWith('.b-cdn.net') ||
    lower.endsWith('.r2.dev') ||
    lower.endsWith('.cloudfront.net')
  );
}

async function loadCatalog(cache: CatalogCache): Promise<void> {
  if (catalogLoaded) return;
  if (!catalogLoadPromise) {
    catalogLoadPromise = (async () => {
      const snapshot = await cache.get(CACHE_KEY);
      if (snapshot) {
        importCatalogState(snapshot);
      } else {
        await syncLatestUpdates();
        await cache.put(CACHE_KEY, exportCatalogState(), { expirationTtl: CACHE_TTL_SECONDS });
      }
      catalogLoaded = true;
    })();
  }
  try {
    await catalogLoadPromise;
  } catch (error) {
    catalogLoadPromise = null;
    throw error;
  }
}

async function flushPendingTokenWrites(
  cache: CatalogCache,
  context?: ExecutionContextLike,
): Promise<void> {
  const pending = drainPendingTokenWrites();
  if (!pending.length) return;
  const writes = Promise.all(
    pending.map(({ kind, token, rawUrl }) =>
      cache.put(`${kind}-token:${token}`, rawUrl, { expirationTtl: CACHE_TTL_SECONDS }),
    ),
  );
  if (context) context.waitUntil(writes);
  else await writes;
}

async function proxyImage(request: Request, rawUrl: string, referer?: string): Promise<Response> {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return textResponse(request, 'Invalid protocol', 400);
    }
    if (!isAllowedImageHost(parsed.hostname)) {
      return textResponse(request, 'Host not allowed', 403);
    }
    const headers = new Headers({ 'User-Agent': 'Mozilla/5.0' });
    if (referer) headers.set('Referer', referer);
    const upstream = await fetch(parsed.toString(), { headers, signal: request.signal });
    if (!upstream.ok) return textResponse(request, 'Not found', 404);
    const contentType = upstream.headers.get('content-type') || 'image/jpeg';
    if (!contentType.startsWith('image/')) return textResponse(request, 'Not an image', 400);
    const responseHeaders = corsHeaders(request);
    responseHeaders.set('Content-Type', contentType);
    responseHeaders.set('Cache-Control', 'public, max-age=86400');
    return new Response(upstream.body, { status: 200, headers: responseHeaders });
  } catch {
    return textResponse(request, 'Image unavailable', 502);
  }
}

async function proxyVideo(
  request: Request,
  token: string,
  cache: CatalogCache,
): Promise<Response> {
  const raw = resolveVideoToken(token) || await cache.get(`video-token:${token}`);
  if (!raw) return textResponse(request, 'Stream not found', 404);

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return textResponse(request, 'Invalid protocol', 400);
    }
    if (!isAllowedVideoHost(parsed.hostname)) {
      return textResponse(request, 'Stream host not allowed', 403);
    }

    const headers = new Headers({
      'User-Agent': 'Mozilla/5.0',
      Referer: 'https://movviez.com/',
    });
    const range = request.headers.get('Range');
    if (range) headers.set('Range', range);

    const upstream = await fetch(parsed.toString(), {
      signal: request.signal,
      headers,
    });
    if (!upstream.ok && upstream.status !== 206) {
      return textResponse(request, 'Stream unavailable', upstream.status === 404 ? 404 : 502);
    }

    const finalUrl = new URL(upstream.url || parsed.toString());
    if (!isAllowedVideoHost(finalUrl.hostname)) {
      return textResponse(request, 'Redirected stream host not allowed', 403);
    }

    const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
    const isHlsManifest =
      contentType.includes('mpegurl') || finalUrl.pathname.toLowerCase().endsWith('.m3u8');

    if (isHlsManifest) {
      const playlistText = await upstream.text();
      const rewriteTarget = (candidate: string): string => {
        try {
          const resolved = new URL(candidate.trim(), finalUrl.toString());
          if (
            (resolved.protocol === 'https:' || resolved.protocol === 'http:') &&
            isAllowedVideoHost(resolved.hostname)
          ) {
            return registerVideoToken(resolved.toString());
          }
        } catch {
          // Leave malformed URI untouched.
        }
        return candidate;
      };

      const rewritten = playlistText
        .split(/\r?\n/)
        .map((line) => {
          const trimmed = line.trim();
          if (!trimmed) return line;
          if (trimmed.startsWith('#')) {
            return line.replace(/URI="([^"]+)"/gi, (_match, uri: string) => {
              return `URI="${rewriteTarget(uri)}"`;
            });
          }
          return rewriteTarget(trimmed);
        })
        .join('\n');

      return textResponse(request, rewritten, 200, {
        'Content-Type': 'application/vnd.apple.mpegurl',
        'Cache-Control': 'no-store',
      });
    }

    const responseHeaders = new Headers(corsHeaders(request));
    for (const header of [
      'content-type',
      'content-length',
      'content-range',
      'accept-ranges',
      'etag',
      'last-modified',
    ]) {
      const value = upstream.headers.get(header);
      if (value) responseHeaders.set(header, value);
    }
    if (!responseHeaders.has('Accept-Ranges')) responseHeaders.set('Accept-Ranges', 'bytes');

    return new Response(upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch {
    return textResponse(request, 'Stream error', 502);
  }
}

async function handleRequest(request: Request, env: WorkerEnv): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return textResponse(request, 'Method not allowed', 405, { Allow: 'GET, HEAD, OPTIONS' });
  }

  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/m2afirimu(?=\/|$)/, '') || '/';

  if (path === '/api/healthz' || path === '/healthz') {
    return jsonResponse(request, { status: 'ok', service: 'm2afirimu' });
  }

  let match = path.match(/^\/api\/media\/([a-f0-9]{16})$/);
  if (match) {
    const raw = resolveMediaToken(match[1]) || await env.CATALOG_CACHE.get(`media-token:${match[1]}`);
    if (!raw) return textResponse(request, 'Not found', 404);
    return proxyImage(request, raw);
  }

  match = path.match(/^\/api\/poster\/(movie|series)\/([^/]+)$/);
  if (match) {
    const kind = match[1] as 'movie' | 'series';
    const slug = decodeURIComponent(match[2]);
    if (!isValidSlug(slug)) return textResponse(request, 'Invalid request', 400);
    try {
      const raw = await resolvePosterRawUrl(kind, slug);
      if (!raw) return textResponse(request, 'Poster not found', 404);
      return proxyImage(request, raw, 'https://movviez.com/');
    } catch {
      return textResponse(request, 'Poster unavailable', 404);
    }
  }

  match = path.match(/^\/api\/video\/([a-f0-9]{16})$/);
  if (match) return proxyVideo(request, match[1], env.CATALOG_CACHE);

  if (path === '/api/status' || path === '/api/catalog-status') {
    return jsonResponse(request, getCatalogStatus());
  }

  if (path === '/api/home') {
    try {
      return jsonResponse(request, await getHomeCatalog());
    } catch {
      return jsonResponse(request, { error: 'Unable to load catalog.' }, 500);
    }
  }

  if (path === '/api/movies') {
    try {
      return jsonResponse(request, await getMoviesCatalog({
        q: url.searchParams.get('q')?.slice(0, 100) || undefined,
        vj: url.searchParams.get('vj') || undefined,
        year: url.searchParams.get('year') || undefined,
        sort: url.searchParams.get('sort') || 'new',
        page: url.searchParams.has('page') ? Number(url.searchParams.get('page')) : 1,
        limit: url.searchParams.has('limit') ? Number(url.searchParams.get('limit')) : 36,
      }));
    } catch {
      return jsonResponse(request, { error: 'Unable to load movies.' }, 500);
    }
  }

  match = path.match(/^\/api\/movie\/([^/]+)$/);
  if (match) {
    const slug = decodeURIComponent(match[1]);
    if (!isValidSlug(slug)) return jsonResponse(request, { error: 'Invalid movie identifier.' }, 400);
    try {
      const data = await getMovieDetail(slug);
      return data
        ? jsonResponse(request, data)
        : jsonResponse(request, { error: 'Movie not found.' }, 404);
    } catch {
      return jsonResponse(request, { error: 'Unable to load movie details.' }, 500);
    }
  }

  if (path === '/api/vjs') {
    try {
      return jsonResponse(request, await getVjsCatalog());
    } catch {
      return jsonResponse(request, { error: 'Unable to load VJs.' }, 500);
    }
  }

  match = path.match(/^\/api\/vj\/([^/]+)$/);
  if (match) {
    const slug = decodeURIComponent(match[1]);
    if (!isValidSlug(slug)) return jsonResponse(request, { error: 'Invalid VJ identifier.' }, 400);
    try {
      const vj = await fetchVjCatalog(slug);
      if (!vj) {
        const vjsState = await getVjsCatalog();
        if (vjsState.requiresAuth) {
          return jsonResponse(request, { vj: null, movies: [], series: [], requiresAuth: true });
        }
        return jsonResponse(request, { error: 'VJ profile not found.' }, 404);
      }
      const [{ movies, requiresAuth }, { series }] = await Promise.all([
        getMoviesCatalog({ vj: slug, limit: 5000 }),
        getSeriesCatalog({ vj: slug, limit: 5000 }),
      ]);
      return jsonResponse(request, { vj, movies, series, requiresAuth });
    } catch {
      return jsonResponse(request, { error: 'Unable to load VJ profile.' }, 500);
    }
  }

  if (path === '/api/series') {
    try {
      return jsonResponse(request, await getSeriesCatalog({
        q: url.searchParams.get('q')?.slice(0, 100) || undefined,
        vj: url.searchParams.get('vj') || undefined,
        genre: url.searchParams.get('genre') || undefined,
        sort: url.searchParams.get('sort') || 'new',
        page: url.searchParams.has('page') ? Number(url.searchParams.get('page')) : 1,
        limit: url.searchParams.has('limit') ? Number(url.searchParams.get('limit')) : 36,
      }));
    } catch {
      return jsonResponse(request, { error: 'Unable to load series.' }, 500);
    }
  }

  match = path.match(/^\/api\/series\/([^/]+)$/);
  if (match) {
    const slug = decodeURIComponent(match[1]);
    if (!isValidSlug(slug)) return jsonResponse(request, { error: 'Invalid series identifier.' }, 400);
    try {
      const data = await getSeriesDetail(slug);
      return data
        ? jsonResponse(request, data)
        : jsonResponse(request, { error: 'Series not found.' }, 404);
    } catch {
      return jsonResponse(request, { error: 'Unable to load series details.' }, 500);
    }
  }

  match = path.match(/^\/api\/episode\/([^/]+)$/);
  if (match) {
    const slug = decodeURIComponent(match[1]);
    if (!isValidSlug(slug)) return jsonResponse(request, { error: 'Invalid episode identifier.' }, 400);
    try {
      const data = await getEpisodeDetail(slug);
      return data
        ? jsonResponse(request, data)
        : jsonResponse(request, { error: 'Episode not found.' }, 404);
    } catch {
      return jsonResponse(request, { error: 'Unable to load episode details.' }, 500);
    }
  }

  if (path === '/api/search') {
    const q = url.searchParams.get('q')?.slice(0, 100) || '';
    try {
      return jsonResponse(request, await searchAll(q));
    } catch {
      return jsonResponse(request, { error: 'Search unavailable.' }, 500);
    }
  }

  return jsonResponse(request, { error: 'Not found.' }, 404);
}

export default {
  async fetch(request: Request, env: WorkerEnv, context: ExecutionContextLike): Promise<Response> {
    try {
      await loadCatalog(env.CATALOG_CACHE);
      const response = await handleRequest(request, env);
      await flushPendingTokenWrites(env.CATALOG_CACHE, context);
      return response;
    } catch (error) {
      console.error('M2A FIRIMU Worker request failed', error);
      await flushPendingTokenWrites(env.CATALOG_CACHE, context);
      return jsonResponse(request, { error: 'Catalogue is temporarily unavailable.' }, 503);
    }
  },

  async scheduled(
    _controller: { cron: string; scheduledTime: number },
    env: WorkerEnv,
  ): Promise<void> {
    await loadCatalog(env.CATALOG_CACHE);
    await syncLatestUpdates();
    await crawlAllPagesInBackground(false);
    await env.CATALOG_CACHE.put(CACHE_KEY, exportCatalogState(), {
      expirationTtl: CACHE_TTL_SECONDS,
    });
    await flushPendingTokenWrites(env.CATALOG_CACHE);
  },
};
