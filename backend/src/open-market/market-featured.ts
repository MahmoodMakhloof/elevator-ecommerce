/**
 * Growth item 8 — «ظهور مميز» (featured trader placement): the pure rules.
 *
 * A placement features one trader in one category of one country for a period.
 * While `market.featuredEnabled` is off nothing here has a public effect.
 *
 * Ranking rule (never hides a cheaper offer):
 *   1. the cheapest ACTIVE offer stays first, whoever sent it;
 *   2. then the offers of featured traders, in their previous relative order;
 *   3. then every other offer, in its previous relative order.
 * Every offer is still listed; only the order after the first place changes.
 */

/** Live = ACTIVE and inside [startsAt, endsAt). "Expired" is an ACTIVE row past its endsAt (never stored). */
export function isPlacementLive(p: { status: string; startsAt: Date | null; endsAt: Date | null }, now: Date): boolean {
  if (p.status !== 'ACTIVE' || !p.startsAt || !p.endsAt) return false;
  return p.startsAt.getTime() <= now.getTime() && p.endsAt.getTime() > now.getTime();
}

/**
 * A placement in category C applies to requests in C or in a sub-category of C
 * (the same rule traders are matched by): the request's category and its parent.
 */
export function placementCategoryKeys(categoryId: string | null | undefined, parentId: string | null | undefined): string[] {
  return [categoryId, parentId].filter((x): x is string => !!x);
}

/** May one more trader be featured here? `liveTraderIds` = other traders live (or booked ahead) in the same category + country. */
export function hasFeaturedCapacity(liveTraderIds: Iterable<string>, traderId: string, max: number): boolean {
  const booked = new Set(liveTraderIds);
  // A trader already featured here may extend: it does not take a second slot.
  if (booked.has(traderId)) return true;
  return booked.size < Math.max(1, max);
}

/**
 * Reorders offers by the rule above. `enabled` false, or no featured trader
 * among the offers: the list comes back unchanged (same array).
 */
export function rankFeatured<T extends { traderId: string }>(
  offers: T[],
  featured: Set<string>,
  enabled: boolean,
  priceOf: (o: T) => number,
  isActive: (o: T) => boolean,
): T[] {
  if (!enabled || !featured.size || !offers.some((o) => featured.has(o.traderId))) return offers;
  let cheapest = -1;
  let best = Number.POSITIVE_INFINITY;
  offers.forEach((o, i) => {
    const p = priceOf(o);
    if (isActive(o) && Number.isFinite(p) && p < best) {
      best = p;
      cheapest = i;
    }
  });
  const head = cheapest >= 0 ? [offers[cheapest]] : [];
  const rest = offers.filter((_, i) => i !== cheapest);
  return [...head, ...rest.filter((o) => featured.has(o.traderId)), ...rest.filter((o) => !featured.has(o.traderId))];
}
