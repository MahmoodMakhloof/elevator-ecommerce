/**
 * Pure decisions behind useAsync (lib/use-async.ts), kept apart so they can be
 * unit-tested without a React renderer.
 *
 *   mount  — the first load of the page
 *   deps   — a filter / search / page / tab changed and the list is re-fetched
 *   manual — reload() after an action (delete, approve…) or a retry button
 */
export type LoadTrigger = "mount" | "deps" | "manual";

export type LoadOutcome<T> = { ok: true; value: T } | { ok: false };

/**
 * What `data` should hold once a load settles.
 * While a deps load is in flight the previous rows stay on screen (dimmed via
 * `refreshing`) so filter controls inside the data branch don't unmount. If
 * that load FAILS, those rows belong to another filter — drop them so the page
 * shows ErrorState instead of the wrong list. A failed manual reload keeps the
 * rows: they are still the right filter, only possibly a little stale.
 */
export function dataAfterLoad<T>(prev: T | undefined, trigger: LoadTrigger, outcome: LoadOutcome<T>): T | undefined {
  if (outcome.ok) return outcome.value;
  return trigger === "deps" ? undefined : prev;
}

/** Loading with rows already on screen: dim the list and pause row actions. */
export function isRefreshing(loading: boolean, data: unknown): boolean {
  return loading && data !== undefined;
}
