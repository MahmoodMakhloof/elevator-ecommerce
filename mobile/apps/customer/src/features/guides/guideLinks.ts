/**
 * Helpers shared by the guides hub, the article and the entry points.
 * Content comes from ./content (GENERATED from packages/guides by
 * scripts/sync-shared.mjs — never edit it here).
 */

import type { IconName } from '@montra/core';
import type { GuideCategory, MaintenanceGuide } from './content/types';

/** Icon per guide category (Feather glyphs through the core icon map). */
export const CATEGORY_ICON: Record<GuideCategory, IconName> = {
  symptom: 'alert-circle-outline',
  electrical: 'flash-outline',
  mechanical: 'cog-outline',
  foundational: 'book-outline',
};

/** Route params for an article. Slugs are Arabic; expo-router encodes them. */
export function guideHref(slug: string) {
  return { pathname: '/guides/[slug]' as const, params: { slug } };
}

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

/** Same estimate as the web article: ~150 words a minute, at least 3 minutes. */
export function readMinutes(g: MaintenanceGuide): number {
  const words = JSON.stringify([g.summaryAr, g.steps, g.faq, g.safetyWarnings]).split(/\s+/).length;
  return Math.max(3, Math.ceil(words / 150));
}

/** Store search terms for «قطع ذات صلة» (the web tries the same list in order). */
export function partSearchTerms(g: MaintenanceGuide, max = 4): string[] {
  const list = g.relatedPartKeywords?.length ? g.relatedPartKeywords : g.keywords;
  // Arabic terms first: the catalogue is searched in Arabic.
  const arabic = list.filter((k) => /[؀-ۿ]/.test(k));
  return Array.from(new Set(arabic.length ? arabic : list)).slice(0, max);
}
