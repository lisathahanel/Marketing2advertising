import { useCallback, useEffect, useState } from 'react';

export interface WatchlistEntry {
  kind: 'movie' | 'series';
  slug: string;
  title: string;
  poster: string;
  vjName: string;
  vjSlug: string;
  addedAt: number;
}

const STORAGE_KEY = 'm2a_firimu_watchlist_v1';

function readWatchlist(): WatchlistEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function useWatchlist() {
  const [items, setItems] = useState<WatchlistEntry[]>(() => readWatchlist());

  useEffect(() => {
    const onStorage = () => setItems(readWatchlist());
    window.addEventListener('m2a-watchlist-updated', onStorage);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('m2a-watchlist-updated', onStorage);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const isSaved = useCallback(
    (kind: 'movie' | 'series', slug: string) =>
      items.some((entry) => entry.kind === kind && entry.slug === slug),
    [items]
  );

  const toggleSave = useCallback((entry: Omit<WatchlistEntry, 'addedAt'>) => {
    const current = readWatchlist();
    const exists = current.some(
      (item) => item.kind === entry.kind && item.slug === entry.slug
    );
    const updated = exists
      ? current.filter((item) => !(item.kind === entry.kind && item.slug === entry.slug))
      : [{ ...entry, addedAt: Date.now() }, ...current];
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage quota issues
    }
    setItems(updated);
    window.dispatchEvent(new Event('m2a-watchlist-updated'));
  }, []);

  return { items, isSaved, toggleSave };
}
