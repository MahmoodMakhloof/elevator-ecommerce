/**
 * Infinite scroll over a list that the SERVER searches, filters and counts
 * (trader orders, listings, returns: `?page=&limit=&search=&status=` answering
 * `{ items, total, page, limit, counts }`). Only the pages scrolled to are in
 * memory, so it scales to thousands of rows.
 *
 * - `search` is the raw input; it is applied after `debounceMs` (350) of quiet
 *   (clearing applies at once) and restarts from page 1.
 * - `setFilter` (status tab) restarts from page 1. `counts` (per status, for
 *   the tabs) stay on screen until the new answer replaces them.
 * - Every query change and pull-to-refresh starts a new generation: answers
 *   for an older query are dropped and its requests aborted.
 * - A failed "load more" keeps the list and sets `moreError`; `loadMore()`
 *   retries. A failed first page sets `error` (render it below the search bar
 *   so the trader can still change the query).
 * - `landing(counts, filter)` may pick the initial tab from the first answer's
 *   counts (e.g. "to ship" when there is work there, else "all"); it runs once,
 *   only while the user has not picked a tab, and the list keeps loading
 *   through the switch so the wrong tab never flashes.
 *
 * Use usePagedList for plain paged lists without search or counts.
 */

import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react';
import type { Paged } from '../api/types';
import { getT } from '../i18n';
import { errorMessage } from '../ui/errors';
import { toast } from '../ui/Toast';

export type ListCounts = Record<string, number>;

/** A page as the hook expects it; `counts` null/absent when the server sends none. */
export interface ServerPage<T> extends Paged<T> {
  counts?: ListCounts | null;
}

export interface ServerPageQuery<F> {
  page: number;
  limit: number;
  /** Applied (debounced, trimmed) search; '' when none. */
  search: string;
  filter: F;
}

export interface ServerPagedListOptions<F> {
  initialFilter: F;
  /** Page size (default 20, server max 100). */
  limit?: number;
  /** Search debounce in ms (default 350). */
  debounceMs?: number;
  /** Skip loading until true. Default true. */
  enabled?: boolean;
  /** Extra values that restart the list when they change. */
  deps?: DependencyList;
  /** Initial tab from the first answer's counts; return undefined to stay. */
  landing?: (counts: ListCounts, filter: F) => F | undefined;
}

export interface ServerPagedList<T, F> {
  items: T[];
  /** Rows matching the current search + filter. */
  total: number;
  /** Per-status counts for the current search (ignoring the filter); null until known. */
  counts: ListCounts | null;
  /** Raw search input (bind to the text field). */
  search: string;
  setSearch: (value: string) => void;
  /** Search the list is currently showing results for. */
  appliedSearch: string;
  filter: F;
  setFilter: (filter: F) => void;
  /** First page of the current query in flight with nothing to show yet. */
  loading: boolean;
  refreshing: boolean;
  loadingMore: boolean;
  /** First page of the current query failed. */
  error: unknown;
  /** Last "load more" failed (list stays; offer `loadMore` as retry). */
  moreError: unknown;
  hasMore: boolean;
  /** Re-run the current query from page 1 with the loading state. */
  reload: () => Promise<void>;
  /** Pull-to-refresh: page 1 again, the list stays until it arrives. */
  refresh: () => Promise<void>;
  /** Re-fetch page 1 without spinners (back from a detail screen, polling); later pages are kept. */
  silentRefresh: () => Promise<void>;
  loadMore: () => Promise<void>;
  /** Optimistic local patch of loaded rows. */
  setItems: (updater: (prev: T[]) => T[]) => void;
}

const normalizeSearch = (s: string) => s.trim().replace(/\s+/g, ' ');

export function useServerPagedList<T extends { id: string }, F extends string = string>(
  fetchPage: (q: ServerPageQuery<F>, signal: AbortSignal) => Promise<ServerPage<T>>,
  options: ServerPagedListOptions<F>,
): ServerPagedList<T, F> {
  const limit = options.limit ?? 20;
  const debounceMs = options.debounceMs ?? 350;
  const enabled = options.enabled ?? true;
  const deps = options.deps ?? [];

  const [search, setSearchState] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [filter, setFilterState] = useState<F>(options.initialFilter);
  const [items, setItemsState] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<ListCounts | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [moreError, setMoreError] = useState<unknown>(null);

  const fetchRef = useRef(fetchPage);
  fetchRef.current = fetchPage;
  const landingRef = useRef(options.landing);
  landingRef.current = options.landing;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  // Current query, readable from callbacks without re-creating them.
  const queryRef = useRef({ search: appliedSearch, filter });
  queryRef.current = { search: appliedSearch, filter };

  /** Bumped on every query change / refresh; answers from an older generation are dropped. */
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const moreController = useRef<AbortController | null>(null);
  const loadingMoreRef = useRef(false);
  const pageRef = useRef(1);
  const busy = useRef(false);
  const hasItems = useRef(false);
  /** Landing decided (or the user picked a tab): never auto-switch again. */
  const landed = useRef(!options.landing);

  const startGeneration = () => {
    generation.current += 1;
    controller.current?.abort();
    moreController.current?.abort();
    loadingMoreRef.current = false;
    setLoadingMore(false);
    setMoreError(null);
    return generation.current;
  };

  const loadFirst = useCallback(async (mode: 'load' | 'refresh' | 'silent') => {
    if (!enabledRef.current) return;
    // A background refresh must never cancel a load the user is waiting for.
    if (mode === 'silent' && busy.current) return;
    busy.current = true;
    const gen = mode === 'silent' ? generation.current : startGeneration();
    controller.current?.abort();
    const ac = new AbortController();
    controller.current = ac;
    if (mode === 'load') setLoading(true);
    if (mode === 'refresh') setRefreshing(true);
    if (mode !== 'silent') setError(null);
    const q = queryRef.current;
    let switching = false;
    try {
      const res = await fetchRef.current({ page: 1, limit, search: q.search, filter: q.filter }, ac.signal);
      if (gen !== generation.current) return;
      if (res.counts) setCounts(res.counts);
      if (!landed.current) {
        landed.current = true;
        const next = res.counts ? landingRef.current?.(res.counts, q.filter) : undefined;
        if (next !== undefined && next !== q.filter) {
          // The filter effect loads the landing tab; keep the spinner up meanwhile.
          switching = true;
          setFilterState(next);
          return;
        }
      }
      setTotal(res.total);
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
        pageRef.current = 1;
      }
      hasItems.current = true;
    } catch (err) {
      if (gen === generation.current && !ac.signal.aborted && mode !== 'silent') {
        // With rows on screen a failed pull-to-refresh only needs a toast.
        if (mode === 'refresh' && hasItems.current) toast.error(errorMessage(err, getT()));
        else setError(err);
      }
    } finally {
      if (controller.current === ac) busy.current = false;
      if (gen === generation.current && !switching) {
        setLoading(false);
        setRefreshing(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [limit]);

  // Debounce the search input; clearing it applies at once.
  useEffect(() => {
    const next = normalizeSearch(search);
    if (next === appliedSearch) return;
    if (!next) {
      setAppliedSearch('');
      return;
    }
    const timer = setTimeout(() => setAppliedSearch(next), debounceMs);
    return () => clearTimeout(timer);
  }, [search, appliedSearch, debounceMs]);

  // New query (search, tab, deps, enabled): drop what is shown and load page 1.
  useEffect(() => {
    setItemsState([]);
    hasItems.current = false;
    pageRef.current = 1;
    setTotal(0);
    if (!enabled) {
      startGeneration();
      setLoading(false);
      return;
    }
    void loadFirst('load');
    return () => {
      controller.current?.abort();
      moreController.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, appliedSearch, filter, loadFirst, ...deps]);

  const hasMore = items.length < total;

  const loadMore = useCallback(async () => {
    if (loadingMoreRef.current || loading || refreshing || error || items.length >= total) return;
    const gen = generation.current;
    loadingMoreRef.current = true;
    const ac = new AbortController();
    moreController.current = ac;
    setLoadingMore(true);
    setMoreError(null);
    const q = queryRef.current;
    const nextPage = pageRef.current + 1;
    try {
      const res = await fetchRef.current({ page: nextPage, limit, search: q.search, filter: q.filter }, ac.signal);
      if (gen !== generation.current) return;
      if (res.counts) setCounts(res.counts);
      setTotal(res.total);
      pageRef.current = nextPage;
      setItemsState((prev) => {
        const seen = new Set(prev.map((i) => i.id));
        return [...prev, ...res.items.filter((i) => !seen.has(i.id))];
      });
      // An empty page means the total shrank meanwhile: stop asking.
      if (!res.items.length) setTotal((t) => Math.min(t, items.length));
    } catch (err) {
      if (gen === generation.current && !ac.signal.aborted) setMoreError(err);
    } finally {
      if (gen === generation.current) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [error, items.length, limit, loading, refreshing, total]);

  const setSearch = useCallback((value: string) => setSearchState(value), []);
  const setFilter = useCallback((next: F) => {
    landed.current = true;
    setFilterState(next);
  }, []);
  const setItems = useCallback((updater: (prev: T[]) => T[]) => setItemsState(updater), []);
  const reload = useCallback(() => loadFirst('load'), [loadFirst]);
  const refresh = useCallback(() => loadFirst('refresh'), [loadFirst]);
  const silentRefresh = useCallback(() => loadFirst('silent'), [loadFirst]);

  return {
    items,
    total,
    counts,
    search,
    setSearch,
    appliedSearch,
    filter,
    setFilter,
    loading: loading && items.length === 0,
    refreshing,
    loadingMore,
    error: items.length ? null : error,
    moreError,
    hasMore,
    reload,
    refresh,
    silentRefresh,
    loadMore,
    setItems,
  };
}
