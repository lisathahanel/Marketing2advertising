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

    // The shared API handler uses /api/* internally; strip the public app prefix
    // while preserving the original query string and request headers.
    url.pathname = url.pathname.slice(APP_PREFIX.length) || '/';
    const apiRequest = new Request(url.toString(), request);
    const executionContext: EdgeExecutionContext = {
      waitUntil: (promise) => context.waitUntil(promise),
    };

    return handleEdgeApi(apiRequest, env, executionContext);
  },
};
