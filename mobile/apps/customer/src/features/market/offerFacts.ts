/**
 * How one offer reads, in one place for the list, the comparison table and the offer's own
 * screen: its price, when it arrives, its warranty, what kind of part it is, and the sorts.
 */

import type { PartOffer, TFunction } from '@montra/core';

/** The offer's comparable price: its total (sum of lines, or less with a discount), else the lowest option. */
export function offerPrice(o: Pick<PartOffer, 'total' | 'minPrice'>): number {
  const n = Number(o.total ?? o.minPrice);
  return Number.isFinite(n) ? n : 0;
}

/** «متوفر اليوم» / «خلال يومين». */
export function availabilityText(o: Pick<PartOffer, 'deliveryDays'>, t: TFunction): string | null {
  if (o.deliveryDays === null || o.deliveryDays === undefined) return null;
  if (o.deliveryDays === 0) return t('journey.offers.today');
  return t('journey.offers.within', { count: o.deliveryDays });
}

/** «ضمان 12 شهرًا». */
export function warrantyText(o: Pick<PartOffer, 'warrantyMonths'>, t: TFunction): string | null {
  return o.warrantyMonths ? t('market.offer.warranty', { count: o.warrantyMonths }) : null;
}

/** «من وكيل الماركة», else the origin the trader wrote; nothing when neither is known. */
export function partText(o: Pick<PartOffer, 'isAgent' | 'origin'>, t: TFunction): string | null {
  if (o.isAgent) return t('journey.offers.fromAgent');
  return o.origin ? t('market.offer.origin', { origin: o.origin }) : null;
}

/** The offer prices only some of the request's lines, so its total is not comparable with a full one. */
export function isPartial(o: Pick<PartOffer, 'coverage'>): boolean {
  return !!o.coverage && o.coverage.of > 1 && !o.coverage.full;
}

/**
 * The cheapest active offer, or null when there is nothing to compare (fewer than two).
 * An offer that leaves lines out is the cheapest only when every offer does.
 */
export function cheapestOffer(offers: PartOffer[]): PartOffer | null {
  const active = offers.filter((o) => o.status === 'ACTIVE');
  if (active.length < 2) return null;
  const full = active.filter((o) => !isPartial(o));
  return (full.length ? full : active).reduce((best, o) => (offerPrice(o) < offerPrice(best) ? o : best));
}

/**
 * Every sort (price too) really sorts; ties keep the server order. Inactive offers go last, and
 * by price the offers that leave lines out come after the full ones.
 */
export type OfferSort = 'price' | 'delivery' | 'rating' | 'distance';

export function sortOffersBy(offers: PartOffer[], sort: OfferSort): PartOffer[] {
  const active = (o: PartOffer) => (o.status === 'ACTIVE' ? 0 : 1);
  const key = (o: PartOffer): number => {
    switch (sort) {
      case 'rating':
        return -(o.trader.rating ?? 0);
      case 'distance':
        return o.distanceKm ?? Number.MAX_SAFE_INTEGER;
      case 'delivery':
        return o.deliveryDays ?? Number.MAX_SAFE_INTEGER;
      default: {
        const p = o.total ?? Number(o.minPrice);
        return Number.isFinite(p) ? p : Number.MAX_SAFE_INTEGER;
      }
    }
  };
  return offers
    .map((o, i) => ({ o, i }))
    .sort((a, b) => active(a.o) - active(b.o) || (sort === 'price' ? Number(isPartial(a.o)) - Number(isPartial(b.o)) : 0) || key(a.o) - key(b.o) || a.i - b.i)
    .map((x) => x.o);
}
