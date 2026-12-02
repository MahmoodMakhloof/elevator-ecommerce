/**
 * Paged list state for infinite-scroll FlatList screens backed by
 * `?page=&limit=` endpoints (market inbox, my requests, trader projects).
 * useApi handles one call; this adds "load more", a pull-to-refresh that
 * restarts from page 1, and a silent refresh for polling that merges page 1
 * into what is on screen so the list never jumps. Stale answers (tab switch,
 * refresh racing a load-more) are dropped.
 *
 * For lists searched, filtered and counted server-side (tabs with counts), use useServerPagedList.
 */

import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react';
import type { Paged } from '../api/types';
import { getT } from '../i18n';
import { errorMessage } from '../ui/errors';
import { toast } from '../ui/Toast';

export interface PagedList<T> {
  items: T[];
  total: number;
  loading: boolean;
  refreshing: boolean;
  loadingMore: boolean;
  error: unknown;
  /** Last "load more" failed (the list stays; offer a retry in the footer). */
  moreError: unknown;
  hasMore: boolean;
  reload: () => Promise<void>;
  refresh: () => Promise<void>;
  /** Re-fetch page 1 without spinners (polling, returning to the screen). */
  silentRefresh: () => Promise<void>;
  loadMore: () => Promise<void>;
  setItems: (updater: (prev: T[]) => T[]) => void;
}

export interface PagedListOptions {
  /** Skip loading until true (e.g. signed in). Default true. */
  enabled?: boolean;
}

export function usePagedList<T extends { id: string }>(
  fetchPage: (page: number, signal: AbortSignal) => Promise<Paged<T>>,
  deps: DependencyList,
  options: PagedListOptions = {},
): PagedList<T> {
  const enabled = options.enabled ?? true;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const [items, setItemsState] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [moreError, setMoreError] = useState<unknown>(null);
  const fetchRef = useRef(fetchPage);
  fetchRef.current = fetchPage;
  // Bumped whenever deps change (e.g. tab switch) so late answers for the old tab are dropped.
  const generation = useRef(0);
  const loadedRef = useRef(false);
  const controller = useRef<AbortController | null>(null);

  const busy = useRef(false);

  const loadFirst = useCallback(async (mode: 'load' | 'refresh' | 'silent') => {
    if (!enabledRef.current) return;
    // A background poll must never cancel a load the user is waiting for.
    if (mode === 'silent' && busy.current) return;
    busy.current = true;
    const gen = generation.current;
    controller.current?.abort();
    const ac = new AbortController();
    controller.current = ac;
    if (mode === 'load') setLoading(true);
    if (mode === 'refresh') setRefreshing(true);
    if (mode !== 'silent') setError(null);
    try {
      const res = await fetchRef.current(1, ac.signal);
      if (gen !== generation.current) return;
      setTotal(res.total);
      setLoaded(true);
      loadedRef.current = true;
      setError(null);
      if (mode === 'silent') {
        // Keep later pages; fresh page 1 wins for overlapping ids.
        setItemsState((prev) => {
          const fresh = new Set(res.items.map((i) => i.id));
          const tail = prev.slice(res.items.length).filter((i) => !fresh.has(i.id));
          return [...res.items, ...tail];
        });
      } else {
        setItemsState(res.items);
        setPage(1);
      }
    } catch (err) {
      if (gen === generation.current && !ac.signal.aborted && mode !== 'silent') {
        setError(err);
        // With a list already on screen, a failed pull-to-refresh only needs a toast.
        if (loadedRef.current) toast.error(errorMessage(err, getT()));
      }
    } finally {
      if (controller.current === ac) busy.current = false;
      if (gen === generation.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    generation.current += 1;
    setItemsState([]);
    setLoaded(false);
    loadedRef.current = false;
    setPage(1);
    setMoreError(null);
    if (!enabled) {
      setTotal(0);
      setLoading(false);
      return;
    }
    void loadFirst('load');
    return () => controller.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);

  const hasMore = items.length < total;

  const loadMore = useCallback(async () => {
    if (loadingMore || loading || !hasMore) return;
    const gen = generation.current;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const res = await fetchRef.current(page + 1, new AbortController().signal);
      if (gen !== generation.current) return;
      setTotal(res.total);
      setPage((p) => p + 1);
      setItemsState((prev) => {
        const seen = new Set(prev.map((i) => i.id));
        return [...prev, ...res.items.filter((i) => !seen.has(i.id))];
      });
    } catch (err) {
      // The list stays; the footer offers a retry on a flaky link.
      if (gen === generation.current) setMoreError(err);
    } finally {
      if (gen === generation.current) setLoadingMore(false);
    }
  }, [hasMore, loading, loadingMore, page]);

  const setItems = useCallback((updater: (prev: T[]) => T[]) => setItemsState(updater), []);

  return {
    items,
    total,
    loading: loading && !loaded,
    refreshing,
    loadingMore,
    error: loaded ? null : error,
    moreError,
    hasMore,
    reload: () => loadFirst('load'),
    refresh: () => loadFirst('refresh'),
    silentRefresh: () => loadFirst('silent'),
    loadMore,
    setItems,
  };
}
