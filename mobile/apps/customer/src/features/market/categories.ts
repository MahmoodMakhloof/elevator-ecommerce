/**
 * Catalog categories for the request form. Loading lives in core
 * (`marketApi.categories()`, GET /categories, cached per session); this file keeps
 * the display helpers specific to category rows.
 */

import { marketApi, type Locale, type MarketCategory } from '@montra/core';

export type { MarketCategory };

export function getCategories(): Promise<MarketCategory[]> {
  return marketApi.categories();
}

/** Category rows use name (English/default) + nameAr, not nameEn. */
export function categoryName(c: Pick<MarketCategory, 'name' | 'nameAr'> | null | undefined, locale: Locale): string {
  if (!c) return '';
  return locale === 'ar' ? c.nameAr || c.name : c.name || c.nameAr || '';
}

export function findCategory(list: MarketCategory[], id: string): MarketCategory | null {
  for (const c of list) {
    if (c.id === id) return c;
    const child = c.children?.find((x) => x.id === id);
    if (child) return child;
  }
  return null;
}
