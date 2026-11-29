/**
 * Loads a `?page=&limit=` list page by page and keeps the WHOLE list in memory:
 * page 1 renders as soon as it arrives (fast first paint on weak networks),
 * the following pages are fetched one after another in the background.
 *
 * For screens that count, bucket and search locally over everything (trader
 * orders, listings, returns) — infinite scroll would break those counts.
 * Same result shape as useApi, plus `complete` (all pages loaded).
 * An endpoint answering a plain array (older backend) is one complete page.
 */

import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react';
import type { Paged } from '../api/types';

export interface ProgressiveListOptions {
  /** Page size (default 50). */
  limit?: number;
  /** Safety stop (default 40 pages). */
  maxPages?: number;
}

export interface ProgressiveListResult<T> {
  data: T[] | undefined;
  error: unknown;
  /** First page not loaded yet. */
  loading: boolean;
  refreshing: boolean;
  /** Any page in flight (first or background). */
  fetching: boolean;
  /** Every page is loaded (counts and searches are final). */
  complete: boolean;
  reload: () => Promise<void>;
  refresh: () => Promise<void>;
  setData: (updater: (prev: T[] | undefined) => T[] | undefined) => void;
}

export function useProgressiveList<T extends { id: string }>(
  fetchPage: (q: { page: number; limit: number }, signal: AbortSignal) => Promise<Paged<T>>,
  deps: DependencyList,
  options: ProgressiveListOptions = {},
): ProgressiveListResult<T> {
  const limit = options.limit ?? 50;
  const maxPages = options.maxPages ?? 40;
  const [data, setDataState] = useState<T[] | undefined>(undefined);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [complete, setComplete] = useState(false);
  const runId = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const fetchRef = useRef(fetchPage);
  fetchRef.current = fetchPage;

  const run = useCallback(
    async (mode: 'load' | 'refresh') => {
      const id = ++runId.current;
      controller.current?.abort();
      const ac = new AbortController();
      controller.current = ac;
      if (mode === 'refresh') setRefreshing(true);
      else setLoading(true);
      setFetching(true);
      setError(null);
      let gotFirst = false;
      try {
        const first = await fetchRef.current({ page: 1, limit }, ac.signal);
        if (id !== runId.current) return;
        gotFirst = true;
        let items = first.items;
        setDataState(items);
        setLoading(false);
        setRefreshing(false);
        let page = 1;
        // An array answer arrives as one page holding everything (total === items.length).
        while (items.length < first.total && page < maxPages) {
          page += 1;
          const next = await fetchRef.current({ page, limit }, ac.signal);
          if (id !== runId.current) return;
          if (!next.items.length) break;
          const seen = new Set(items.map((x) => x.id));
          items = [...items, ...next.items.filter((x) => !seen.has(x.id))];
          setDataState(items);
        }
        setComplete(true);
      } catch (err) {
        // A failed background page keeps what is on screen; only a failed first page is an error.
        if (id === runId.current && !ac.signal.aborted && !gotFirst) setError(err);
      } finally {
        if (id === runId.current) {
          setLoading(false);
          setRefreshing(false);
          setFetching(false);
        }
      }
    },
    [limit, maxPages],
  );

  useEffect(() => {
    setComplete(false);
    void run('load');
    return () => controller.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, ...deps]);

  const reload = useCallback(() => {
    setComplete(false);
    return run('load');
  }, [run]);
  const refresh = useCallback(() => {
    setComplete(false);
    return run('refresh');
  }, [run]);
  const setData = useCallback((updater: (prev: T[] | undefined) => T[] | undefined) => setDataState(updater), []);

  return { data, error, loading: loading && data === undefined, refreshing, fetching, complete, reload, refresh, setData };
}
