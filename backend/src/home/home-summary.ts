/**
 * Pure pieces of the role home summaries (docs/API_V2.md «Role home summaries»).
 * No Nest/Prisma here, so the rules are unit-tested in home-summary.spec.ts.
 */
import { storedOfferLines } from '../open-market/market-lines';

export const DAY_MS = 24 * 3_600_000;
/** An offer counts as «جديد» for this long after it arrived. */
export const NEW_OFFER_WINDOW_MS = DAY_MS;
/** How many rows each home list carries (the full lists have their own endpoints). */
export const HOME_LIST_LIMIT = 5;
export const NEARBY_JOBS_LIMIT = 10;

export interface OfferLite {
  createdAt: Date;
  minPrice: unknown;
  currency: string;
  lineItems?: unknown;
  /** The requester revealed this trader's contact. */
  contacted: boolean;
}

/** Counts and best price over a request's visible active offers. */
export function offerStats(offers: OfferLite[], now: Date) {
  let best: number | null = null;
  let currency: string | null = null;
  let latest: Date | null = null;
  let fresh = 0;
  let contacted = 0;
  for (const o of offers) {
    const p = Number(o.minPrice);
    if (Number.isFinite(p) && (best === null || p < best)) {
      best = p;
      currency = o.currency;
    }
    if (!latest || o.createdAt > latest) latest = o.createdAt;
    if (now.getTime() - o.createdAt.getTime() < NEW_OFFER_WINDOW_MS) fresh++;
    if (o.contacted) contacted++;
  }
  return { offersCount: offers.length, newOffersCount: fresh, contactedCount: contacted, bestPrice: best, currency, latestOfferAt: latest };
}

/**
 * «ينتظرك»: an open request with at least one offer and no contact yet — the
 * customer's move (compare and reveal).
 */
export function waitingForRequester(offers: OfferLite[]): boolean {
  return offers.length > 0 && offers.every((o) => !o.contacted);
}

/**
 * Progress of a multi-line request («برج النخيل — 12 بندًا · 60%»): lines priced
 * by at least one offer ÷ all lines. An options offer (single-line request)
 * prices its one line.
 */
export function linesProgress(lineCount: number, offers: Array<{ lineItems?: unknown }>) {
  const of = Math.max(1, lineCount || 1);
  const priced = new Set<number>();
  for (const o of offers) {
    const items = storedOfferLines(o.lineItems);
    if (items) items.forEach((i) => i.line >= 1 && i.line <= of && priced.add(i.line));
    else if (of === 1) priced.add(1);
  }
  return { pricedLines: priced.size, lineCount: of, progressPct: Math.round((priced.size / of) * 100) };
}

/** Lines one offer prices (an options offer prices the single line of a one-line request only, as in linesProgress). */
function linesPricedBy(lineCount: number, o: { lineItems?: unknown }): number {
  const items = storedOfferLines(o.lineItems);
  if (items) return new Set(items.filter((i) => i.line >= 1 && i.line <= lineCount).map((i) => i.line)).size;
  return lineCount === 1 ? 1 : 0;
}

/**
 * Company home, per multi-line request:
 *  - bestTotal: the cheapest offer that prices EVERY line (a partial offer's
 *    total is not comparable), null when no offer covers the whole request;
 *  - bestCoverage: the most lines a single offer prices (how close the best
 *    offer is to a full quote), null without offers.
 */
export function bestFullOffer(lineCount: number, offers: Array<{ minPrice: unknown; currency: string; lineItems?: unknown }>) {
  const of = Math.max(1, lineCount || 1);
  let bestTotal: number | null = null;
  let currency: string | null = null;
  let most = -1;
  for (const o of offers) {
    const priced = linesPricedBy(of, o);
    if (priced > most) most = priced;
    const p = Number(o.minPrice);
    if (priced === of && Number.isFinite(p) && (bestTotal === null || p < bestTotal)) {
      bestTotal = p;
      currency = o.currency;
    }
  }
  return {
    bestTotal,
    bestTotalCurrency: currency,
    bestCoverage: most < 0 ? null : { pricedLines: most, lineCount: of, coveragePct: Math.round((most / of) * 100) },
  };
}

/**
 * Where «قريب منك» is measured from for a provider: the user's default address
 * region, else the one region the provider covers (when it covers exactly one
 * and not the whole country), else unknown (distances null).
 */
export function providerOrigin(input: {
  defaultAddressRegionId: string | null | undefined;
  coversWholeCountry: boolean;
  providerRegionIds: string[];
}): string | null {
  if (input.defaultAddressRegionId) return input.defaultAddressRegionId;
  if (!input.coversWholeCountry && input.providerRegionIds.length === 1) return input.providerRegionIds[0];
  return null;
}

export type InboxKindKey = 'PART_REQUEST' | 'PART_ORDER' | 'CABIN_ORDER' | 'TENDER';
export type BucketCounts = { NEW: number; ACTIVE: number; DONE: number; CLOSED: number };

/**
 * The trader inbox chips («الكل · 12», «ينتظر سعرك · 5», «طلبات المتجر · 4»,
 * «مناقصات · 1», and cabins for a manufacturer): open work only (NEW + ACTIVE).
 * A kind the business has no capability for is null (hide the chip).
 */
export function traderFilters(byKind: Partial<Record<InboxKindKey, BucketCounts>>) {
  const open = (k: InboxKindKey) => {
    const c = byKind[k];
    return c ? c.NEW + c.ACTIVE : null;
  };
  const awaitingPrice = byKind.PART_REQUEST ? byKind.PART_REQUEST.NEW : null;
  const storeOrders = open('PART_ORDER');
  const tenders = open('TENDER');
  const cabinOrders = open('CABIN_ORDER');
  const partRequests = open('PART_REQUEST');
  const all = [partRequests, storeOrders, tenders, cabinOrders].reduce<number>((s, n) => s + (n ?? 0), 0);
  return { all, awaitingPrice, partRequests, storeOrders, tenders, cabinOrders };
}
