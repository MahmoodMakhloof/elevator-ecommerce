/**
 * HTTP cache headers for the public catalogue reads that take an optional JWT
 * (list, detail). A signed-in verified pro gets their pro price in these
 * responses (pricing-engine/pro-discount.ts), so a shared cache (CDN, proxy)
 * must never hand one account's prices to anyone else, nor an anonymous
 * response to a pro:
 * - always `Vary: Authorization, Cookie` (the token rides in either);
 * - a signed-in caller's response is `private, no-store`.
 * Anonymous responses are left cacheable as before (they are identical for
 * every guest). The storefront's server-side (ISR) reads are anonymous, so
 * the pages they bake only ever hold regular prices.
 */
export function catalogCacheHeaders(userId?: string | null): Record<string, string> {
  const headers: Record<string, string> = { Vary: 'Authorization, Cookie' };
  if (userId) headers['Cache-Control'] = 'private, no-store';
  return headers;
}

/** `ids` query param: comma-separated, de-duplicated, at most 50, sane length. */
export function parseIdsParam(raw?: string | string[]): string[] | undefined {
  if (raw === undefined) return undefined;
  const parts = (Array.isArray(raw) ? raw.join(',') : raw)
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s.length <= 64);
  const ids = Array.from(new Set(parts)).slice(0, 50);
  return ids.length ? ids : undefined;
}
