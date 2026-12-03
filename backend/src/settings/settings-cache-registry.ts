/**
 * In-process settings caches (market 30 s, services 30 s, quiet hours 30 s) are
 * registered here so any successful settings write, whichever endpoint made
 * it, can drop them. Without this a saved change keeps serving the old value
 * for up to 30 s on the instance that handled the write.
 */
const resets = new Set<() => void>();

/** Register a cache-drop function (idempotent per function). */
export function registerSettingsCacheReset(fn: () => void): void {
  resets.add(fn);
}

/** Drop every registered settings cache. */
export function resetSettingsCaches(): void {
  for (const fn of resets) fn();
}
