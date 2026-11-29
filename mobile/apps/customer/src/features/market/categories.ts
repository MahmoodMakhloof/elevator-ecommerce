/**
 * Catalog categories for the request form (GET /categories, public:
 * backend/src/categories/categories.controller.ts → parents with active children).
 *
 * TEMPORARY HERE: core has no categories call this agent may use, and
 * customer-market owns no API file. CHANGE_REQUESTS.md asks for
 * `marketApi.categories()`; switch to it when it lands.
 */

import { http, type Locale } from '@montra/core';

export interface MarketCategory {
  id: string;
  name: string;
  nameAr: string | null;
  parentId: string | null;
  children?: MarketCategory[];
}

let cache: Promise<MarketCategory[]> | null = null;

/** Cached for the session: categories change rarely and the form opens often. */
export function getCategories(): Promise<MarketCategory[]> {
  if (!cache) {
    cache = http
      .get<MarketCategory[]>('/categories', undefined, { auth: false })
      .then((list) => (Array.isArray(list) ? list : []));
    cache.catch(() => {
      cache = null;
    });
  }
  return cache;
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
