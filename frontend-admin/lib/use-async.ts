"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { dataAfterLoad, isRefreshing, type LoadTrigger } from "@/lib/async/load-state";

/**
 * One fetch → loading / error / data shape for every page.
 * Stale responses from an earlier deps value are dropped.
 *   const { data, error, loading, refreshing, reload } = useAsync(() => apiClient.getOrders(), []);
 *
 * When deps change, the previous rows stay (refreshing === true) until the new
 * ones arrive; if that load fails they are cleared so the page shows ErrorState
 * rather than another filter's rows. A failed reload() keeps the rows.
 * Wrap lists in `aria-busy={refreshing}` + dim them, and disable row actions.
 */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  const mounted = useRef(false);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const run = useCallback(async (trigger: LoadTrigger) => {
    const mine = ++seq.current;
    setLoading(true);
    setError(null);
    try {
      const result = await fnRef.current();
      if (mine === seq.current) setData((prev) => dataAfterLoad(prev, trigger, { ok: true, value: result }));
    } catch (e) {
      if (mine === seq.current) {
        setData((prev) => dataAfterLoad(prev, trigger, { ok: false }));
        setError(e);
      }
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, []);

  const reload = useCallback(() => run("manual"), [run]);

  useEffect(() => {
    const trigger: LoadTrigger = mounted.current ? "deps" : "mount";
    mounted.current = true;
    void run(trigger);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, error, loading, refreshing: isRefreshing(loading, data), reload, setData };
}
