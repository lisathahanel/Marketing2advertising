import { syncMovviezCatalog } from './src/edge/movviezCatalog';
import {
  handleEdgeApi,
  type EdgeEnv,
  type EdgeExecutionContext,
} from './src/edge/edgeCatalog';

interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

const APP_PREFIX = '/m2afirimu';

export default {
  async scheduled(
    _controller: { cron: string; scheduledTime: number },
    env: EdgeEnv,
    context: WorkerExecutionContext,
  ): Promise<void> {
    context.waitUntil(syncMovviezCatalog(env));
  },

  async fetch(
    request: Request,
    env: EdgeEnv,
    context: WorkerExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url);
    const apiPrefix = `${APP_PREFIX}/api`;

    // This Worker owns only FIRIMU's API path. Static app files remain on GitHub Pages.
    if (url.pathname !== apiPrefix && !url.pathname.startsWith(`${apiPrefix}/`)) {
      return new Response('Not found', { status: 404 });
    }

    // The API handler normalizes /m2afirimu/api/* internally. Keep the original
    // URL intact so edge-cache keys remain isolated from the main M2A API.
    const executionContext: EdgeExecutionContext = {
      waitUntil: (promise) => context.waitUntil(promise),
    };

    return handleEdgeApi(request, env, executionContext);
  },
};
