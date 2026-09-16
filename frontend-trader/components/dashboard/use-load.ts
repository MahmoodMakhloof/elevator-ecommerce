"use client";

import { useCallback, useEffect, useState } from "react";

export interface LoadState<T> {
  data: T | undefined;
  error: unknown;
  loading: boolean;
  /** Re-run the request (shows loading again). */
  reload: () => void;
}

/**
 * One independent request for a dashboard panel. Each panel loads, fails and
 * retries on its own, so a failing profile call can no longer keep the rest
 * of the page from loading. `loader` must be stable (module-level or memoised).
 */
export function useLoad<T>(loader: () => Promise<T>): LoadState<T> {
  const [state, setState] = useState<{ data: T | undefined; error: unknown; loading: boolean }>({
    data: undefined,
    error: undefined,
    loading: true,
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loader().then(
      (data) => {
        if (!cancelled) setState({ data, error: undefined, loading: false });
      },
      (error: unknown) => {
        if (!cancelled) setState({ data: undefined, error: error ?? new Error("load failed"), loading: false });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [loader, attempt]);

  const reload = useCallback(() => {
    setState((prev) => ({ ...prev, error: undefined, loading: true }));
    setAttempt((n) => n + 1);
  }, []);

  return { ...state, reload };
}
