/** Listing helpers shared by the products tab, quick edit and the edit screen. */

import type { TFunction, traderApi } from '@montra/core';

/** "Low" in the portal = 5 pieces or fewer (listings page stat; the server's `lowStock` filter uses the same bound). */
export const LOW_STOCK = 5;

export type ListingFilter = 'all' | traderApi.ListingStatus | 'lowStock';
export const LISTING_FILTERS: ListingFilter[] = ['all', 'ACTIVE', 'INACTIVE', 'PENDING_REVIEW', 'lowStock'];

/** Server query for a filter chip: a status, low stock, or nothing (all). */
export function filterQuery(filter: ListingFilter): { status?: traderApi.ListingStatus; lowStock?: boolean } {
  if (filter === 'all') return {};
  if (filter === 'lowStock') return { lowStock: true };
  return { status: filter };
}

/** Chip totals from the server's counts (null until the first answer). */
export function filterCounts(counts: Record<string, number> | null): Record<ListingFilter, number> | null {
  if (!counts) return null;
  const out = {} as Record<ListingFilter, number>;
  for (const f of LISTING_FILTERS) out[f] = counts[f] ?? 0;
  return out;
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
