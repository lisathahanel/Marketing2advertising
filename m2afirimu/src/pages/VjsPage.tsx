import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { VjItem } from '../types/catalog';
import { fetchJsonCached, getCachedJson } from '../lib/apiCache';
import { VjCard } from '../components/MediaCard';
import {
  CatalogEmpty,
  CatalogError,
  SourceAuthNotice,
} from '../components/CatalogStates';

interface VjsResponse {
  vjs: VjItem[];
  requiresAuth?: boolean;
}

export function VjsPage() {
  const initialCached = getCachedJson<VjsResponse>('/api/vjs');
  const [vjs, setVjs] = useState<VjItem[]>(initialCached?.vjs ?? []);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(!initialCached);
  const [error, setError] = useState('');
  const [requiresAuth, setRequiresAuth] = useState(Boolean(initialCached?.requiresAuth));

  const loadVjs = useCallback(async () => {
    const cached = getCachedJson<VjsResponse>('/api/vjs');
    if (cached) {
      setVjs(cached.vjs);
      setRequiresAuth(Boolean(cached.requiresAuth));
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await fetchJsonCached<VjsResponse>('/api/vjs', {
        ttlMs: 120_000,
        errorMessage: 'Unable to load VJs.',
      });
      setVjs(data.vjs);
      setRequiresAuth(Boolean(data.requiresAuth));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load VJs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadVjs();
  }, [loadVjs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return vjs;
    return vjs.filter((v) => v.name.toLowerCase().includes(q));
  }, [vjs, query]);

  return (
    <div className="mx-auto max-w-[1380px] px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-white/[0.08] pb-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#F4F4F6] sm:text-4xl">
              Video Jockeys
            </h1>
            <p className="mt-1.5 text-sm text-zinc-400">
              Select a narrator to open their complete catalog of Luganda-translated movies and series.
            </p>
          </div>
          <p className="font-mono text-xs text-zinc-400 tabular-nums">
            {filtered.length} {filtered.length === 1 ? 'VJ' : 'VJs'}
          </p>
        </div>

        <div className="mt-6 max-w-md">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find a VJ (e.g. VJ Junior, VJ Emmy)..."
              aria-label="Search Video Jockeys"
              className="h-10 w-full rounded-lg border border-white/10 bg-[#11131A] pl-10 pr-4 text-sm text-[#F4F4F6] placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none"
            />
          </div>
        </div>
      </div>

      <div className="mt-8">
        {loading && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 12 }).map((_, i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-xl border border-white/[0.06] bg-[#11131A]"
              />
            ))}
          </div>
        )}

        {!loading && error && <CatalogError message={error} onRetry={loadVjs} />}

        {!loading && !error && requiresAuth && filtered.length === 0 && (
          <SourceAuthNotice onRetry={loadVjs} />
        )}

        {!loading && !error && !requiresAuth && filtered.length === 0 && (
          <CatalogEmpty
            title="No VJs matched your search"
            description="Try searching with a different VJ name."
          />
        )}

        {!loading && !error && filtered.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((vj) => (
              <VjCard key={vj.slug} vj={vj} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
