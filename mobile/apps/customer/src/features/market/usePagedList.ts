/**
 * Page-by-page list loading (`?page=&limit=`) with pull-to-refresh and
 * "load more" on scroll. Small pages keep the first paint fast on 3G.
 * Stale responses (a refresh racing a load-more) are dropped.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Paged } from '@montra/core';

export function usePagedList<T>(fetchPage: (page: number, limit: number) => Promise<Paged<T>>, enabled: boolean, limit = 15) {
  const [items, setItems] = useState<T[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(enabled);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [moreError, setMoreError] = useState<unknown>(null);
  const gen = useRef(0);
  const fetchRef = useRef(fetchPage);
  fetchRef.current = fetchPage;

  const loadFirst = useCallback(
    async (mode: 'load' | 'refresh') => {
      const g = ++gen.current;
      if (mode === 'refresh') setRefreshing(true);
      else setLoading(true);
      setError(null);
      setMoreError(null);
      try {
        const res = await fetchRef.current(1, limit);
        if (g !== gen.current) return;
        setItems(res.items);
        setTotal(res.total);
        setPage(1);
      } catch (err) {
        if (g === gen.current) setError(err);
      } finally {
        if (g === gen.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [limit],
  );

  useEffect(() => {
    if (enabled) void loadFirst('load');
    else setLoading(false);
  }, [enabled, loadFirst]);

  const hasMore = page > 0 && items.length < total;

  const loadMore = useCallback(async () => {
    if (!hasMore || loadingMore || loading || refreshing) return;
    const g = gen.current;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const res = await fetchRef.current(page + 1, limit);
      if (g !== gen.current) return;
      setItems((prev) => {
        // A new item at the top shifts pages; skip duplicates.
        const seen = new Set(prev.map((x) => (x as { id?: string }).id));
        return [...prev, ...res.items.filter((x) => !seen.has((x as { id?: string }).id))];
      });
      setTotal(res.total);
      setPage(page + 1);
    } catch (err) {
      if (g === gen.current) setMoreError(err);
    } finally {
      setLoadingMore(false);
    }
  }, [hasMore, loadingMore, loading, refreshing, page, limit]);

  return {
    items,
    loading: loading && items.length === 0,
    refreshing,
    loadingMore,
    error,
    moreError,
    hasMore,
    refresh: () => loadFirst('refresh'),
    reload: () => loadFirst('load'),
    loadMore,
  };
}
