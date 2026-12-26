/**
 * Helpers of the guide's screens and its entry points.
 * Content comes from ./content (GENERATED from packages/guides by
 * scripts/sync-shared.mjs — never edit it here).
 */

/** A slug from the route: tolerate a still-encoded segment (web links, push). */
export function slugFromParam(raw: string | string[] | undefined): string {
  const v = Array.isArray(raw) ? raw[0] : raw;
  if (!v) return '';
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}
