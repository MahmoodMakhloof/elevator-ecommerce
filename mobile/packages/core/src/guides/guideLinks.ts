/**
 * Helpers of the guide's screens and its entry points.
 * Content comes from ./content (GENERATED from packages/guides by
 * scripts/sync-shared.mjs — never edit it here).
 */

import type { MaintenanceGuide } from './content/types';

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

/** Store search terms for «قطع ذات صلة» (the web tries the same list in order). */
export function partSearchTerms(g: MaintenanceGuide, max = 4): string[] {
  const list = g.relatedPartKeywords?.length ? g.relatedPartKeywords : g.keywords;
  // Arabic terms first: the catalogue is searched in Arabic.
  const arabic = list.filter((k) => /[؀-ۿ]/.test(k));
  return Array.from(new Set(arabic.length ? arabic : list)).slice(0, max);
}
