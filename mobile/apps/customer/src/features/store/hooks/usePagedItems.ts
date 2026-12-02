/**
 * OWNER: agent "customer-store".
 * Infinite catalogue list over GET /client/items. Pages of 20 keep each
 * request cheap (every item is priced server-side) on weak networks; a query
 * change aborts the in-flight page so a slow old answer cannot land on top.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { storeApi } from '@montra/core';
import { usePriceScope } from './usePriceScope';

export const PAGE_SIZE = 20;

export type PagedQuery = Omit<storeApi.ItemsQuery, 'page' | 'limit'>;

export interface PagedItems {
  items: storeApi.StoreItem[];
  total: number;
  didYouMean?: string;
  loading: boolean;
  loadingMore: boolean;
  refreshing: boolean;
  error: unknown;
  /** Error while loading a further page (the list stays visible). */
  moreError: unknown;
  hasMore: boolean;
  loadMore: () => void;
  refresh: () => void;
  reload: () => void;
}

export function usePagedItems(query: PagedQuery, enabled = true): PagedItems {
  // The price scope is part of the key: a pro's prices are reloaded (not kept)
  // when the account signs in/out or gets verified.
  const scope = usePriceScope();
  const key = JSON.stringify(query);
  const [items, setItems] = useState<storeApi.StoreItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [didYouMean, setDidYouMean] = useState<string | undefined>();
  const [loading, setLoading] = useState(enabled);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [moreError, setMoreError] = useState<unknown>(null);
  const ctrl = useRef<AbortController | null>(null);
  const busy = useRef(false);

  const fetchPage = useCallback(
    async (nextPage: number, mode: 'load' | 'more' | 'refresh') => {
      ctrl.current?.abort();
      const ac = new AbortController();
      ctrl.current = ac;
      busy.current = true;
      if (mode === 'load') setLoading(true);
      if (mode === 'more') setLoadingMore(true);
      if (mode === 'refresh') setRefreshing(true);
      if (mode === 'more') setMoreError(null);
      else setError(null);
      try {
        const res = await storeApi.listItems({ ...(JSON.parse(key) as PagedQuery), page: nextPage, limit: PAGE_SIZE }, ac.signal);
        if (ac.signal.aborted) return;
        setItems((prev) => {
          if (nextPage === 1) return res.items;
          // De-duplicate: ranking can shift an item between pages.
          const seen = new Set(prev.map((i) => i.id));
          return [...prev, ...res.items.filter((i) => !seen.has(i.id))];
        });
        setTotal(res.total);
        setPage(nextPage);
        setDidYouMean(res.didYouMean);
      } catch (err) {
        if (ac.signal.aborted) return;
        if (mode === 'more') setMoreError(err);
        else setError(err);
      } finally {
        if (ctrl.current === ac) {
          busy.current = false;
          setLoading(false);
          setLoadingMore(false);
          setRefreshing(false);
        }
      }
    },
    [key, scope], // scope only forces a reload
  );

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    setItems([]);
    setPage(0);
    void fetchPage(1, 'load');
    return () => ctrl.current?.abort();
  }, [enabled, fetchPage]);

  const hasMore = page > 0 && items.length < total;
  const loadMore = useCallback(() => {
    if (busy.current || !hasMore || moreError) return;
    void fetchPage(page + 1, 'more');
  }, [fetchPage, hasMore, page, moreError]);

  const refresh = useCallback(() => void fetchPage(1, 'refresh'), [fetchPage]);
  const reload = useCallback(() => {
    setMoreError(null);
    if (items.length && page > 0) void fetchPage(page + 1, 'more');
    else void fetchPage(1, 'load');
  }, [fetchPage, items.length, page]);

  return { items, total, didYouMean, loading: loading && items.length === 0, loadingMore, refreshing, error, moreError, hasMore, loadMore, refresh, reload };
}
