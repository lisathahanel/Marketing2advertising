import {
  handleEdgeApi,
  type EdgeEnv,
  type EdgeExecutionContext,
} from '../../src/edge/edgeCatalog';

interface PagesFunctionContext {
  request: Request;
  env: EdgeEnv;
  params: Record<string, string | string[]>;
  waitUntil: (promise: Promise<unknown>) => void;
  next: () => Promise<Response>;
}

export async function onRequest(context: PagesFunctionContext): Promise<Response> {
  const execCtx: EdgeExecutionContext = {
    waitUntil: (promise) => context.waitUntil(promise),
  };
  return handleEdgeApi(context.request, context.env || {}, execCtx);
}
