interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const DEFAULT_API_BASE = import.meta.env.DEV ? '' : '/m2afirimu';
const API_BASE = (import.meta.env.VITE_API_BASE || DEFAULT_API_BASE).replace(/\/$/, '');

function resolveApiUrl(url: string): string {
  return url.startsWith('/api/') ? `${API_BASE}${url}` : url;
}

const DEFAULT_TTL_MS = 45 * 1000;
const MAX_CACHE_ENTRIES = 120;

const responseCache = new Map<string, CacheEntry<unknown>>();
const inflightRequests = new Map<string, Promise<unknown>>();

function setCacheEntry<T>(url: string, data: T, ttlMs: number): void {
  if (responseCache.has(url)) {
    responseCache.delete(url);
  } else if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey) responseCache.delete(oldestKey);
  }
  responseCache.set(url, { data, expiresAt: Date.now() + ttlMs });
}

export function getCachedJson<T>(url: string): T | null {
  const entry = responseCache.get(url);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    responseCache.delete(url);
    return null;
  }
  return entry.data as T;
}

export async function fetchJsonCached<T>(
  url: string,
  options?: { ttlMs?: number; bypassCache?: boolean; errorMessage?: string }
): Promise<T> {
  const ttlMs = options?.ttlMs ?? DEFAULT_TTL_MS;
  if (!options?.bypassCache) {
    const cached = getCachedJson<T>(url);
    if (cached !== null) return cached;

    const existing = inflightRequests.get(url);
    if (existing) return existing as Promise<T>;
  }

  const reqPromise = (async () => {
    const res = await fetch(resolveApiUrl(url));
    if (!res.ok) {
      throw new Error(options?.errorMessage || 'Failed to load data.');
    }
    const json = (await res.json()) as T;
    setCacheEntry(url, json, ttlMs);
    return json;
  })().finally(() => {
    inflightRequests.delete(url);
  });

  inflightRequests.set(url, reqPromise);
  return reqPromise;
}

export function prefetchJson(url: string, ttlMs = DEFAULT_TTL_MS): void {
  if (getCachedJson(url) !== null || inflightRequests.has(url)) return;
  fetchJsonCached(url, { ttlMs }).catch(() => undefined);
}
