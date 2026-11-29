/** Listing helpers shared by the products tab, quick edit and the edit screen. */

import type { TFunction, traderApi } from '@montra/core';
import { matchesQuery } from '../shared/format';

/** "Low" in the portal = 5 pieces or fewer (listings page stat). */
export const LOW_STOCK = 5;

export type ListingFilter = 'all' | traderApi.ListingStatus | 'lowStock';
export const LISTING_FILTERS: ListingFilter[] = ['all', 'ACTIVE', 'INACTIVE', 'PENDING_REVIEW', 'lowStock'];

export function filterListings(list: traderApi.Listing[], filter: ListingFilter, query: string): traderApi.Listing[] {
  return list.filter((l) => {
    if (filter === 'lowStock' ? l.stock > LOW_STOCK : filter !== 'all' && l.status !== filter) return false;
    const cat = l.item?.category;
    return matchesQuery(query, l.item?.name, l.item?.nameAr, l.item?.brand, cat?.name, cat?.nameAr);
  });
}

export function countFilters(list: traderApi.Listing[]): Record<ListingFilter, number> {
  const c: Record<ListingFilter, number> = { all: list.length, ACTIVE: 0, INACTIVE: 0, PENDING_REVIEW: 0, lowStock: 0 };
  for (const l of list) {
    c[l.status] += 1;
    if (l.stock <= LOW_STOCK) c.lowStock += 1;
  }
  return c;
}

/**
 * Toast text after a create/update, from the price-guard verdict:
 * REVIEW → held for admin review; WARN → saved but far from the market.
 */
export function priceGuardToast(guard: traderApi.PriceGuardResult | undefined, t: TFunction, success: string): { type: 'success' | 'info'; text: string } {
  if (guard?.verdict === 'REVIEW') return { type: 'info', text: t('trader.products.priceGuardReview') };
  if (guard?.verdict === 'WARN') {
    const pct = guard.deviationPct;
    if (pct === null || !Number.isFinite(pct) || Math.round(pct) === 0) return { type: 'info', text: t('trader.products.priceGuardWarn') };
    return {
      type: 'info',
      text: t(pct > 0 ? 'trader.products.priceGuardWarnAbove' : 'trader.products.priceGuardWarnBelow', { pct: Math.abs(Math.round(pct)) }),
    };
  }
  return { type: 'success', text: success };
}
