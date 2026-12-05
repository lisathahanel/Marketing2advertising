import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { once } from 'events';
import { fileURLToPath } from 'url';
import { gzip } from 'node:zlib';
import { promisify } from 'node:util';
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
  startCatalogSyncLoop,
} from './src/server/catalog.ts';
import {
  INITIAL_CHUNK_BYTES,
  READAHEAD_SEGMENT_BYTES,
  STREAM_CHUNK_BYTES,
  collectCachedRange,
  getStreamMeta,
  invalidateVideoWarmCache,
  parseContentRangeTotal,
  preloadMovieAhead,
  resolveTargetVideoUrl,
  scheduleReadAhead,
  setStreamSegment,
} from './src/server/streamWarmCache.ts';
import {
  NETO_APP_USER_AGENT,
  clampRangeHeader,
  isAllowedImageHost,
  isAllowedVideoHost,
  isSupportedShowHost,
  rewriteHlsManifestCore,
} from './src/shared/catalogCore.ts';

const gzipAsync = promisify(gzip);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function pipeReadableStream(
  body: ReadableStream<Uint8Array>,
  res: Response,
  signal?: AbortSignal
): Promise<void> {
  const reader = body.getReader();
  try {
    while (!signal?.aborted) {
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
}

async function sendCompressedJson(
  req: Request,
  res: Response,
  payload: unknown,
  cacheSeconds = 30
): Promise<void> {
  const jsonText = JSON.stringify(payload);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader(
    'Cache-Control',
    cacheSeconds > 0
      ? `public, max-age=${cacheSeconds}, stale-while-revalidate=300`
      : 'no-store'
  );

  const acceptEncoding = String(req.headers['accept-encoding'] || '').toLowerCase();
  if (jsonText.length >= 1024 && acceptEncoding.includes('gzip')) {
    try {
      const compressed = await gzipAsync(Buffer.from(jsonText));
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.send(compressed);
      return;
    } catch {
      // Fallback to uncompressed JSON below
    }
  }
  res.send(jsonText);
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.disable('x-powered-by');
  app.use(express.json());

  // Opaque media proxy with strict host allowlist + streaming transfer + immutable caching
  app.get('/api/media/:token', async (req, res) => {
    const raw = resolveMediaToken(req.params.token);
    if (!raw) {
      res.status(404).send('Not found');
      return;
    }
    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });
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
      const imgHeaders: Record<string, string> = isSupportedShowHost(parsed.hostname)
        ? { 'User-Agent': NETO_APP_USER_AGENT, Referer: `${parsed.origin}/` }
        : { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36' };
      const upstream = await fetch(parsed.toString(), {
        headers: imgHeaders,
        signal: controller.signal,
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
      res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
      const len = upstream.headers.get('content-length');
      if (len) res.setHeader('Content-Length', len);
      res.flushHeaders?.();
      if (!upstream.body) {
        res.end();
        return;
      }
      await pipeReadableStream(upstream.body, res, controller.signal);
    } catch {
      if (!res.headersSent) res.status(400).send('Invalid URL');
      else if (!res.writableEnded) res.end();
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
    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });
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
      const posterHeaders: Record<string, string> = isSupportedShowHost(parsed.hostname)
        ? { 'User-Agent': NETO_APP_USER_AGENT, Referer: `${parsed.origin}/` }
        : { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36' };
      const upstream = await fetch(parsed.toString(), {
        headers: posterHeaders,
        signal: controller.signal,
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
      const len = upstream.headers.get('content-length');
      if (len) res.setHeader('Content-Length', len);
      res.flushHeaders?.();
      if (!upstream.body) {
        res.end();
        return;
      }
      await pipeReadableStream(upstream.body, res, controller.signal);
    } catch {
      if (!res.headersSent) res.status(404).send('Poster unavailable');
      else if (!res.writableEnded) res.end();
    }
  });

  // Explicit movie/episode read-ahead preloader so playback stays smooth on slower links
  app.get('/api/preload/:token', async (req, res) => {
    const raw = resolveVideoToken(req.params.token);
    if (!raw) {
      res.status(404).json({ ok: false });
      return;
    }
    const fromByte = Math.max(0, Number(req.query.offset) || 0);
    try {
      const result = await preloadMovieAhead(raw, fromByte, 4);
      res.setHeader('Cache-Control', 'no-store');
      res.json(result);
    } catch {
      res.status(500).json({ ok: false });
    }
  });

  const host429Until = new Map<string, number>();

  // Opaque HTTP byte-range video & HLS proxy with rolling read-ahead RAM cache + 1MiB start / 16MiB steady chunks
  app.get('/api/video/:token', async (req, res) => {
    const raw = resolveVideoToken(req.params.token);
    if (!raw) {
      res.status(404).send('Stream not found');
      return;
    }
    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        controller.abort();
      }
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

      const isLikelyHls = parsed.pathname.toLowerCase().endsWith('.m3u8');
      const rawRange = typeof req.headers.range === 'string' ? req.headers.range : null;
      const isInitialOpenZero = Boolean(rawRange && /^bytes=0-\s*$/i.test(rawRange.trim()));
      const maxChunk = isInitialOpenZero ? INITIAL_CHUNK_BYTES : STREAM_CHUNK_BYTES;

      // Fast path 1: Serve HEAD metadata or contiguous cached segments directly from RAM (<2ms)
      if (!isLikelyHls) {
        if (req.method === 'HEAD') {
          const meta = getStreamMeta(raw);
          if (meta && meta.totalSize !== null) {
            res.status(200);
            res.setHeader('Content-Type', meta.contentType);
            res.setHeader('Content-Length', String(meta.totalSize));
            res.setHeader('Accept-Ranges', meta.acceptRanges);
            if (meta.etag) res.setHeader('ETag', meta.etag);
            if (meta.lastModified) res.setHeader('Last-Modified', meta.lastModified);
            res.setHeader('Content-Disposition', 'inline');
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.setHeader('Cache-Control', 'private, max-age=600');
            res.end();
            return;
          }
        }

        if (req.method === 'GET') {
          const hit = collectCachedRange(raw, rawRange, maxChunk);
          if (hit) {
            res.status(hit.status);
            res.setHeader('Content-Type', hit.meta.contentType);
            res.setHeader('Content-Length', String(hit.buffer.byteLength));
            if (hit.contentRange) res.setHeader('Content-Range', hit.contentRange);
            res.setHeader('Accept-Ranges', hit.meta.acceptRanges);
            if (hit.meta.etag) res.setHeader('ETag', hit.meta.etag);
            if (hit.meta.lastModified) res.setHeader('Last-Modified', hit.meta.lastModified);
            res.setHeader('Content-Disposition', 'inline');
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.setHeader('Cache-Control', 'private, max-age=600');
            res.send(Buffer.from(hit.buffer));

            // Keep preloading 12 MiB ahead of current byte cursor in background
            scheduleReadAhead(raw, hit.nextByte, hit.meta.totalSize);
            return;
          }
        }
      }

      const cooledUntil = host429Until.get(parsed.hostname) || 0;
      if (!isLikelyHls && cooledUntil > Date.now()) {
        res.setHeader('Referrer-Policy', 'no-referrer');
        res.setHeader('Cache-Control', 'no-store');
        res.redirect(302, parsed.toString());
        return;
      }

      let { targetUrl, usedCachedRedirect } = await resolveTargetVideoUrl(raw);
      const clampedRange = clampRangeHeader(rawRange, maxChunk);

      const buildHeaders = (uStr: string): Record<string, string> => {
        const uHost = new URL(uStr).hostname;
        const isShow = isSupportedShowHost(uHost);
        const h: Record<string, string> = {
          'User-Agent': isShow
            ? NETO_APP_USER_AGENT
            : 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        };
        if (isShow) h.Referer = `${new URL(uStr).origin}/`;
        if (clampedRange) h.Range = clampedRange;
        return h;
      };

      const fetchMethod = req.method === 'HEAD' ? 'HEAD' : 'GET';
      let upstream = await fetch(targetUrl, {
        method: fetchMethod,
        signal: controller.signal,
        headers: buildHeaders(targetUrl),
      });

      if (
        usedCachedRedirect &&
        (upstream.status === 403 || upstream.status === 404 || upstream.status === 410)
      ) {
        invalidateVideoWarmCache(raw);
        const refreshed = await resolveTargetVideoUrl(raw, true);
        targetUrl = refreshed.targetUrl;
        upstream = await fetch(targetUrl, {
          method: fetchMethod,
          signal: controller.signal,
          headers: buildHeaders(targetUrl),
        });
      }

      if (!upstream.ok && upstream.status !== 206) {
        if (upstream.status === 429 && !isLikelyHls) {
          host429Until.set(parsed.hostname, Date.now() + 2 * 60 * 1000);
          res.setHeader('Referrer-Policy', 'no-referrer');
          res.setHeader('Cache-Control', 'no-store');
          res.redirect(302, targetUrl);
          return;
        }
        const status =
          upstream.status === 404 ? 404 : upstream.status === 429 ? 429 : 502;
        res
          .status(status)
          .send(status === 429 ? 'Daily stream limit reached' : 'Stream unavailable');
        return;
      }

      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
      const isHlsManifest = contentType.includes('mpegurl') || isLikelyHls;

      if (isHlsManifest) {
        const playlistText = await upstream.text();
        const rewritten = rewriteHlsManifestCore(
          playlistText,
          targetUrl,
          registerVideoToken
        );

        res.status(200);
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
        res.setHeader('Content-Disposition', 'inline');
        res.setHeader('X-Content-Type-Options', 'nosniff');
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
      res.setHeader('Content-Disposition', 'inline');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=600');
      res.flushHeaders?.();

      if (req.method === 'HEAD') {
        res.end();
        return;
      }

      if (!upstream.body) {
        res.end();
        return;
      }

      const rangeStartMatch = clampedRange?.match(/^bytes=(\d+)-/i);
      const streamStartByte = rangeStartMatch ? Number(rangeStartMatch[1]) : 0;
      const totalSize = parseContentRangeTotal(upstream.headers.get('content-range'));

      // Proactively kick off read-ahead right after the upcoming chunk boundary
      const captureCap = isInitialOpenZero ? INITIAL_CHUNK_BYTES : READAHEAD_SEGMENT_BYTES;
      const capturedParts: Uint8Array[] = [];
      let capturedBytes = 0;
      let streamedBytes = 0;

      const reader = upstream.body.getReader();
      try {
        while (!controller.signal.aborted) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength > 0) {
            streamedBytes += value.byteLength;
            if (!isLikelyHls && capturedBytes + value.byteLength <= captureCap) {
              capturedParts.push(value);
              capturedBytes += value.byteLength;
            }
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

      if (!isLikelyHls && !controller.signal.aborted) {
        if (capturedBytes > 0 && capturedBytes <= captureCap) {
          const joined = new Uint8Array(capturedBytes);
          let offset = 0;
          for (const part of capturedParts) {
            joined.set(part, offset);
            offset += part.byteLength;
          }
          setStreamSegment(raw, streamStartByte, {
            buffer: joined,
            totalSize: totalSize ?? (upstream.status === 200 && streamStartByte === 0 ? capturedBytes : null),
            contentType: contentType || 'video/mp4',
            etag: upstream.headers.get('etag') || undefined,
            lastModified: upstream.headers.get('last-modified') || undefined,
            acceptRanges: upstream.headers.get('accept-ranges') || 'bytes',
          });
        }
        if (streamedBytes > 0) {
          scheduleReadAhead(raw, streamStartByte + streamedBytes, totalSize);
        }
      }
    } catch {
      if (!res.headersSent) res.status(500).send('Stream error');
      else if (!res.writableEnded) res.end();
    }
  });

  app.get('/api/home', async (req, res) => {
    try {
      const data = await getHomeCatalog();
      await sendCompressedJson(req, res, data, 30);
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
      await sendCompressedJson(req, res, data, 30);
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
      const refresh = req.query.refresh === '1';
      const data = await getMovieDetail(slug, refresh);
      if (!data) {
        res.status(404).json({ error: 'Movie not found.' });
        return;
      }
      await sendCompressedJson(req, res, data, refresh ? 0 : 20);
    } catch {
      res.status(500).json({ error: 'Unable to load movie details.' });
    }
  });

  app.get('/api/vjs', async (req, res) => {
    try {
      const data = await getVjsCatalog();
      await sendCompressedJson(req, res, data, 60);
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
          await sendCompressedJson(req, res, { vj: null, movies: [], series: [], requiresAuth: true }, 15);
          return;
        }
        res.status(404).json({ error: 'VJ profile not found.' });
        return;
      }
      const [{ movies, requiresAuth }, { series }] = await Promise.all([
        getMoviesCatalog({ vj: slug, limit: 100 }),
        getSeriesCatalog({ vj: slug, limit: 100 }),
      ]);
      await sendCompressedJson(req, res, { vj, movies, series, requiresAuth }, 30);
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
      await sendCompressedJson(req, res, data, 30);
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
      await sendCompressedJson(req, res, data, 60);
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
      const refresh = req.query.refresh === '1';
      const data = await getEpisodeDetail(slug, refresh);
      if (!data) {
        res.status(404).json({ error: 'Episode not found.' });
        return;
      }
      await sendCompressedJson(req, res, data, refresh ? 0 : 20);
    } catch {
      res.status(500).json({ error: 'Unable to load episode details.' });
    }
  });

  app.get('/api/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 100) : '';
    try {
      const results = await searchAll(q);
      await sendCompressedJson(req, res, results, 30);
    } catch {
      res.status(500).json({ error: 'Search unavailable.' });
    }
  });

  // Start background full catalog index crawl & 60-second live-update polling
  startCatalogSyncLoop();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        maxAge: '7d',
        setHeaders: (res, filePath) => {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('App not built');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`M2A FIRIMU server listening on http://localhost:${PORT}`);
  });
}

startServer();
