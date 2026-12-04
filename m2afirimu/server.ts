import express, { type RequestHandler } from 'express';
import { once } from 'events';
import { Buffer } from 'node:buffer';
import {
  fetchVjCatalog,
  getEpisodeDetail,
  getHomeCatalog,
  getMovieDetail,
  getMoviesCatalog,
  getSeriesCatalog,
  getSeriesDetail,
  getVjsCatalog,
  isValidSlug,
  registerVideoToken,
  resolveMediaToken,
  resolvePosterRawUrl,
  resolveVideoToken,
  searchAll,
} from './src/server/catalog.ts';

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

export function createApp(beforeRoutes?: RequestHandler) {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json());

  const allowedOrigins = new Set([
    'https://marketing2advertising.com',
    'https://www.marketing2advertising.com',
    'http://localhost:5173',
  ]);
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,HEAD,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Range');
      res.setHeader('Access-Control-Expose-Headers', 'Accept-Ranges,Content-Length,Content-Range,Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // The public API lives below /m2afirimu/api while Express routes stay mounted at /api.
  app.use((req, _res, next) => {
    if (req.url?.startsWith('/m2afirimu/')) req.url = req.url.slice('/m2afirimu'.length);
    else if (req.url === '/m2afirimu') req.url = '/';
    next();
  });
  if (beforeRoutes) app.use(beforeRoutes);

  app.get('/healthz', (_req, res) => res.status(200).json({ status: 'ok', service: 'm2afirimu' }));

  // Opaque media proxy with strict host allowlist (zero upstream names exposed in URLs)
  app.get('/api/media/:token', async (req, res) => {
    const raw = resolveMediaToken(req.params.token);
    if (!raw) {
      res.status(404).send('Not found');
      return;
    }
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        res.status(400).send('Invalid protocol');
        return;
      }
      if (!isAllowedImageHost(parsed.hostname)) {
        res.status(403).send('Host not allowed');
        return;
      }
      const upstream = await fetch(parsed.toString(), {
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });
      if (!upstream.ok) {
        res.status(404).send('Not found');
        return;
      }
      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      if (!contentType.startsWith('image/')) {
        res.status(400).send('Not an image');
        return;
      }
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.send(buf);
    } catch {
      res.status(400).send('Invalid URL');
    }
  });

  // Lazy on-demand poster resolver & proxy for full catalog pages
  app.get('/api/poster/:kind/:slug', async (req, res) => {
    const kind = req.params.kind;
    const slug = req.params.slug;
    if ((kind !== 'movie' && kind !== 'series') || !isValidSlug(slug)) {
      res.status(400).send('Invalid request');
      return;
    }
    try {
      const raw = await resolvePosterRawUrl(kind, slug);
      if (!raw) {
        res.status(404).send('Poster not found');
        return;
      }
      const parsed = new URL(raw);
      if (!isAllowedImageHost(parsed.hostname)) {
        res.status(403).send('Host not allowed');
        return;
      }
      const upstream = await fetch(parsed.toString(), {
        headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://movviez.com/' },
      });
      if (!upstream.ok) {
        res.status(404).send('Not found');
        return;
      }
      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      if (!contentType.startsWith('image/')) {
        res.status(400).send('Not an image');
        return;
      }
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(Buffer.from(await upstream.arrayBuffer()));
    } catch {
      res.status(404).send('Poster unavailable');
    }
  });

  // Opaque HTTP byte-range video & HLS playlist proxy with clean abort handling
  app.get('/api/video/:token', async (req, res) => {
    const raw = resolveVideoToken(req.params.token);
    if (!raw) {
      res.status(404).send('Stream not found');
      return;
    }
    const controller = new AbortController();
    req.on('aborted', () => controller.abort());
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        res.status(400).send('Invalid protocol');
        return;
      }
      if (!isAllowedVideoHost(parsed.hostname)) {
        res.status(403).send('Stream host not allowed');
        return;
      }

      const reqHeaders: Record<string, string> = {
        'User-Agent': 'Mozilla/5.0',
        Referer: 'https://movviez.com/',
      };
      if (typeof req.headers.range === 'string') {
        reqHeaders.Range = req.headers.range;
      }

      const upstream = await fetch(parsed.toString(), {
        signal: controller.signal,
        headers: reqHeaders,
      });
      if (!upstream.ok && upstream.status !== 206) {
        res.status(upstream.status === 404 ? 404 : 502).send('Stream unavailable');
        return;
      }

      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
      const isHlsManifest =
        contentType.includes('mpegurl') || parsed.pathname.toLowerCase().endsWith('.m3u8');

      if (isHlsManifest) {
        const playlistText = await upstream.text();
        const rewriteTarget = (candidate: string): string => {
          try {
            const resolved = new URL(candidate.trim(), parsed.toString());
            if (
              (resolved.protocol === 'https:' || resolved.protocol === 'http:') &&
              isAllowedVideoHost(resolved.hostname)
            ) {
              return registerVideoToken(resolved.toString());
            }
          } catch {
            // Leave malformed URI untouched
          }
          return candidate;
        };

        const rewritten = playlistText
          .split(/\r?\n/)
          .map((line) => {
            const trimmed = line.trim();
            if (!trimmed) return line;
            if (trimmed.startsWith('#')) {
              return line.replace(/URI="([^"]+)"/gi, (_m, uri: string) => {
                return `URI="${rewriteTarget(uri)}"`;
              });
            }
            return rewriteTarget(trimmed);
          })
          .join('\n');

        res.status(200);
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
        res.setHeader('Cache-Control', 'no-store');
        res.send(rewritten);
        return;
      }

      res.status(upstream.status);
      for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified']) {
        const val = upstream.headers.get(h);
        if (val) res.setHeader(h, val);
      }
      if (!upstream.headers.get('accept-ranges')) {
        res.setHeader('Accept-Ranges', 'bytes');
      }

      if (!upstream.body) {
        res.end();
        return;
      }

      const reader = upstream.body.getReader();
      try {
        while (!controller.signal.aborted) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength > 0) {
            const canContinue = res.write(Buffer.from(value));
            if (!canContinue && !res.writableEnded) {
              await once(res, 'drain');
            }
          }
        }
      } finally {
        await reader.cancel().catch(() => undefined);
        reader.releaseLock();
      }
      if (!res.writableEnded) res.end();
    } catch {
      if (!res.headersSent) res.status(500).send('Stream error');
      else if (!res.writableEnded) res.end();
    }
  });

  app.get('/api/home', async (_req, res) => {
    try {
      const data = await getHomeCatalog();
      res.json(data);
    } catch {
      res.status(500).json({ error: 'Unable to load catalog.' });
    }
  });

  app.get('/api/movies', async (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 100) : undefined;
      const vj = typeof req.query.vj === 'string' ? req.query.vj : undefined;
      const year = typeof req.query.year === 'string' ? req.query.year : undefined;
      const sort = typeof req.query.sort === 'string' ? req.query.sort : 'new';
      const page = typeof req.query.page === 'string' ? Number(req.query.page) : 1;
      const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 36;
      const data = await getMoviesCatalog({ q, vj, year, sort, page, limit });
      res.json(data);
    } catch {
      res.status(500).json({ error: 'Unable to load movies.' });
    }
  });

  app.get('/api/movie/:slug', async (req, res) => {
    const slug = req.params.slug;
    if (!isValidSlug(slug)) {
      res.status(400).json({ error: 'Invalid movie identifier.' });
      return;
    }
    try {
      const data = await getMovieDetail(slug);
      if (!data) {
        res.status(404).json({ error: 'Movie not found.' });
        return;
      }
      res.json(data);
    } catch {
      res.status(500).json({ error: 'Unable to load movie details.' });
    }
  });

  app.get('/api/vjs', async (_req, res) => {
    try {
      const data = await getVjsCatalog();
      res.json(data);
    } catch {
      res.status(500).json({ error: 'Unable to load VJs.' });
    }
  });

  app.get('/api/vj/:slug', async (req, res) => {
    const slug = req.params.slug;
    if (!isValidSlug(slug)) {
      res.status(400).json({ error: 'Invalid VJ identifier.' });
      return;
    }
    try {
      const vj = await fetchVjCatalog(slug);
      if (!vj) {
        const vjsState = await getVjsCatalog();
        if (vjsState.requiresAuth) {
          res.json({ vj: null, movies: [], series: [], requiresAuth: true });
          return;
        }
        res.status(404).json({ error: 'VJ profile not found.' });
        return;
      }
      const [{ movies, requiresAuth }, { series }] = await Promise.all([
        getMoviesCatalog({ vj: slug, limit: 100 }),
        getSeriesCatalog({ vj: slug, limit: 100 }),
      ]);
      res.json({ vj, movies, series, requiresAuth });
    } catch {
      res.status(500).json({ error: 'Unable to load VJ profile.' });
    }
  });

  app.get('/api/series', async (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 100) : undefined;
      const vj = typeof req.query.vj === 'string' ? req.query.vj : undefined;
      const genre = typeof req.query.genre === 'string' ? req.query.genre : undefined;
      const sort = typeof req.query.sort === 'string' ? req.query.sort : 'new';
      const page = typeof req.query.page === 'string' ? Number(req.query.page) : 1;
      const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 36;
      const data = await getSeriesCatalog({ q, vj, genre, sort, page, limit });
      res.json(data);
    } catch {
      res.status(500).json({ error: 'Unable to load series.' });
    }
  });

  app.get('/api/series/:slug', async (req, res) => {
    const slug = req.params.slug;
    if (!isValidSlug(slug)) {
      res.status(400).json({ error: 'Invalid series identifier.' });
      return;
    }
    try {
      const data = await getSeriesDetail(slug);
      if (!data) {
        res.status(404).json({ error: 'Series not found.' });
        return;
      }
      res.json(data);
    } catch {
      res.status(500).json({ error: 'Unable to load series details.' });
    }
  });

  app.get('/api/episode/:slug', async (req, res) => {
    const slug = req.params.slug;
    if (!isValidSlug(slug)) {
      res.status(400).json({ error: 'Invalid episode identifier.' });
      return;
    }
    try {
      const data = await getEpisodeDetail(slug);
      if (!data) {
        res.status(404).json({ error: 'Episode not found.' });
        return;
      }
      res.json(data);
    } catch {
      res.status(500).json({ error: 'Unable to load episode details.' });
    }
  });

  app.get('/api/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 100) : '';
    try {
      const results = await searchAll(q);
      res.json(results);
    } catch {
      res.status(500).json({ error: 'Search unavailable.' });
    }
  });

  return app;
}
