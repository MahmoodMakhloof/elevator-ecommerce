/**
 * Data loading for screens: one call, with loading / error / pull-to-refresh
 * states, cancellation on unmount, and stale responses ignored (a slow first
 * request must not overwrite a newer one on a flaky network).
 */

import { ApiError } from '../api/http';
import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react';

export interface UseApiOptions {
  /** Skip loading until true (e.g. waiting for an id or sign-in). Default true. */
  enabled?: boolean;
}

export interface UseApiResult<T> {
  data: T | undefined;
  error: unknown;
  /** First load (no data yet). Show <Loading/>. */
  loading: boolean;
  /** A request is in flight (also while previous data stays on screen, e.g. after deps changed). */
  fetching: boolean;
  /** Pull-to-refresh in progress (data stays visible). */
  refreshing: boolean;
  /** The last failure was a lost connection or timeout (show the offline state). */
  isOffline: boolean;
  /** Alias of `reload`, named for ErrorState's onRetry. */
  retry: () => Promise<void>;
  /** Re-runs and shows the full loading state if there is no data. */
  reload: () => Promise<void>;
  /** For RefreshControl: re-runs keeping the current data on screen. */
  refresh: () => Promise<void>;
  /** Optimistic local updates after a mutation. */
  setData: (updater: T | ((prev: T | undefined) => T | undefined)) => void;
}

export function useApi<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  deps: DependencyList,
  { enabled = true }: UseApiOptions = {},
): UseApiResult<T> {
  const [data, setDataState] = useState<T | undefined>(undefined);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState<boolean>(enabled);
  const [refreshing, setRefreshing] = useState(false);
  const runId = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const run = useCallback(async (mode: 'load' | 'refresh') => {
    const id = ++runId.current;
    controller.current?.abort();
    const ac = new AbortController();
    controller.current = ac;
    if (mode === 'refresh') setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const result = await fnRef.current(ac.signal);
      if (id === runId.current) setDataState(result);
    } catch (err) {
      if (id === runId.current && !ac.signal.aborted) setError(err);
    } finally {
      if (id === runId.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    void run('load');
    return () => controller.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, run, ...deps]);

  const reload = useCallback(() => run('load'), [run]);
  const refresh = useCallback(() => run('refresh'), [run]);
  const setData = useCallback((updater: T | ((prev: T | undefined) => T | undefined)) => {
    setDataState((prev) =>
      typeof updater === 'function' ? (updater as (p: T | undefined) => T | undefined)(prev) : updater,
    );
  }, []);

  const isOffline = error instanceof ApiError && (error.isNetworkError || error.isTimeout);
  return { data, error, isOffline, retry: reload, loading: loading && data === undefined, fetching: loading || refreshing, refreshing, reload, refresh, setData };
}
