/**
 * Where a quote request stands on the open-market floors (FloorIndicator:
 * الطلب · العروض · التواصل · الصفقة · التقييم). Pure; derived only from fields
 * the API already sends.
 *   0 request — waiting for offers
 *   1 offers  — offers to compare, no contact yet
 *   2 contact — a trader's contact was revealed, no deal answer yet
 *   3 deal    — «اشتريت» answered (or not yet), rating not given
 *   5 done    — rated (all floors done)
 */

import type { PartOffer, PartRequestDetail, PartRequestSummary } from '@montra/core';

export const FLOOR = { request: 0, offers: 1, contact: 2, deal: 3, rating: 4, done: 5 } as const;

export function summaryFloor(r: Pick<PartRequestSummary, 'offersCount'>): number {
  return r.offersCount > 0 ? FLOOR.offers : FLOOR.request;
}

export function detailFloor(r: Pick<PartRequestDetail, 'offers' | 'deal'>): number {
  const contacted = r.offers.some((o) => o.contacted);
  if (r.offers.some((o) => o.myReview)) return FLOOR.done;
  if (r.deal && r.deal.outcome === 'BOUGHT') return FLOOR.rating;
  if (contacted) return r.deal ? FLOOR.deal : FLOOR.contact;
  return r.offers.some((o) => o.status === 'ACTIVE') ? FLOOR.offers : FLOOR.request;
}

/** The floor for one offer's own screens (T-Offer / T-Contact). */
export function offerFloor(o: Pick<PartOffer, 'contacted' | 'myReview'>, deal?: PartRequestDetail['deal']): number {
  if (o.myReview) return FLOOR.done;
  if (deal?.outcome === 'BOUGHT') return FLOOR.rating;
  return o.contacted ? FLOOR.contact : FLOOR.offers;
}
