import { httpServerHandler } from 'cloudflare:node';
import { env } from 'cloudflare:workers';
import { createApp } from './server.ts';
import {
  crawlAllPagesInBackground,
  exportCatalogState,
  importCatalogState,
  syncLatestUpdates,
} from './src/server/catalog.ts';

interface CatalogCache {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

interface WorkerEnv {
  CATALOG_CACHE: CatalogCache;
}

const CACHE_KEY = 'catalog-state-v1';
let catalogLoaded = false;
let catalogLoadPromise: Promise<void> | null = null;

async function loadCatalog(cache: CatalogCache): Promise<void> {
  if (catalogLoaded) return;
  if (!catalogLoadPromise) {
    catalogLoadPromise = (async () => {
      const snapshot = await cache.get(CACHE_KEY);
      if (snapshot) {
        importCatalogState(snapshot);
      } else {
        // Populate the first page set immediately; the scheduled crawler fills the full index.
        await syncLatestUpdates();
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

const workerEnv = env as WorkerEnv;
const app = createApp(async (_request, response, next) => {
  try {
    await loadCatalog(workerEnv.CATALOG_CACHE);
    next();
  } catch (error) {
    console.error('M2A FIRIMU catalogue initialization failed', error);
    response.status(503).json({ error: 'Catalogue is temporarily unavailable.' });
  }
});

const PORT = 8787;
app.listen(PORT);
const httpHandler = httpServerHandler({ port: PORT });

export default {
  fetch: httpHandler.fetch,
  async scheduled(_controller: { cron: string; scheduledTime: number }, runtimeEnv: WorkerEnv) {
    await loadCatalog(runtimeEnv.CATALOG_CACHE);
    await syncLatestUpdates();
    await crawlAllPagesInBackground(false);
    await runtimeEnv.CATALOG_CACHE.put(CACHE_KEY, exportCatalogState(), {
      expirationTtl: 60 * 60 * 24 * 14,
    });
  },
};
