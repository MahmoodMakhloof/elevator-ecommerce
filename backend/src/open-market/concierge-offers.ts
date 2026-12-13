/**
 * Concierge offers (item 3, docs/OPEN_MARKET.md «الكونسيرج اليدوي»): an admin enters the price a
 * trader gave on WhatsApp. Pure rules (spec: concierge-offers.spec.ts); the service does the I/O.
 *
 * Two shapes:
 *  - shown under the TRADER's name: the trader's own price, no margin;
 *  - shown as «مونترا»: the trader's price is the COST, the customer pays the SELL price, the
 *    difference is Montra's margin. Cost and margin are admin-only: never in a customer or trader payload.
 */
import type { MarketSettings } from './market-phase';

/** The id a customer sees for the trader of a Montra-branded offer (never the real trader's id). */
export const MONTRA_TRADER_ID = 'montra';
export const MONTRA_NAME_AR = 'مونترا';
export const MONTRA_NAME_EN = 'Montra';

export type OfferDisplay = 'TRADER' | 'MONTRA';

export const FULFILMENT_STATUSES = ['PENDING_PICKUP', 'PICKED_UP', 'DELIVERED', 'CANCELLED'] as const;
export type FulfilmentStatus = (typeof FULFILMENT_STATUSES)[number];

/** Admin-only offer columns: removed from every customer and trader payload. */
export const OFFER_INTERNAL_KEYS = ['source', 'createdByAdminId', 'montraBranded', 'costAmount', 'sellAmount', 'marginAmount'] as const;

export function conciergeEnabled(s: Pick<MarketSettings, 'conciergeEnabled'>, countryCode: string): boolean {
  return s.conciergeEnabled[countryCode.toUpperCase()] === true;
}

export function defaultMarginPercent(s: Pick<MarketSettings, 'conciergeMarginPercent'>, countryCode: string): number | null {
  const p = s.conciergeMarginPercent[countryCode.toUpperCase()];
  return typeof p === 'number' ? p : null;
}

export function roundMoney(n: number, decimals: number): number {
  const f = 10 ** Math.max(0, Math.min(3, decimals));
  return Math.round(n * f) / f;
}

export type ConciergePricingError = 'NO_PRICE' | 'MARGIN_REQUIRED' | 'SELL_BELOW_COST' | 'BAD_MARGIN';

export interface ConciergePricing {
  ok: true;
  /** What the offer shows the customer (`minPrice`). */
  price: number;
  /** Montra-branded only. */
  cost: number | null;
  sell: number | null;
  margin: number | null;
}

/**
 * `price` = what the trader quoted. TRADER display: shown as is. MONTRA display: the sell price is
 * given explicitly, else cost × (1 + percent) with `marginPercent` (the admin's) or the country default.
 */
export function priceConciergeOffer(i: {
  display: OfferDisplay;
  price: number;
  sellPrice?: number | null;
  marginPercent?: number | null;
  defaultPercent: number | null;
  decimals: number;
}): ConciergePricing | { ok: false; code: ConciergePricingError } {
  const cost = roundMoney(Number(i.price), i.decimals);
  if (!Number.isFinite(cost) || cost <= 0) return { ok: false, code: 'NO_PRICE' };
  if (i.display === 'TRADER') return { ok: true, price: cost, cost: null, sell: null, margin: null };
  let sell: number;
  if (i.sellPrice != null) {
    sell = roundMoney(Number(i.sellPrice), i.decimals);
    if (!Number.isFinite(sell) || sell <= 0) return { ok: false, code: 'NO_PRICE' };
  } else {
    const pct = i.marginPercent ?? i.defaultPercent;
    if (pct == null) return { ok: false, code: 'MARGIN_REQUIRED' };
    if (!Number.isFinite(pct) || pct < 0 || pct > 1000) return { ok: false, code: 'BAD_MARGIN' };
    sell = roundMoney(cost * (1 + pct / 100), i.decimals);
  }
  if (sell < cost) return { ok: false, code: 'SELL_BELOW_COST' };
  return { ok: true, price: sell, cost, sell, margin: roundMoney(sell - cost, i.decimals) };
}

/** PENDING_PICKUP → PICKED_UP → DELIVERED; CANCELLED from any step before DELIVERED; DELIVERED and CANCELLED are final. */
export function canMoveFulfilment(from: string | null, to: FulfilmentStatus): boolean {
  if (from === 'DELIVERED' || from === 'CANCELLED') return false;
  if (to === 'CANCELLED') return from === 'PENDING_PICKUP' || from === 'PICKED_UP';
  if (from === 'PENDING_PICKUP') return to === 'PICKED_UP';
  if (from === 'PICKED_UP') return to === 'DELIVERED';
  return false;
}

/** The number a customer reaches Montra on in this country, or null (the app then says Montra will call). */
export function montraContact(s: Pick<MarketSettings, 'conciergeContactPhone'>, countryCode: string): { phone: string; whatsappUrl: string } | null {
  const phone = s.conciergeContactPhone[countryCode.toUpperCase()];
  return phone ? { phone, whatsappUrl: `https://wa.me/${phone.replace(/^\+/, '')}` } : null;
}

/** The contact block of a Montra-branded offer (same shape as a trader's): only Montra's own number, no address or hours. */
export function montraContactCard(c: { phone: string; whatsappUrl: string } | null) {
  return {
    phone: c?.phone ?? null,
    whatsapp: c?.phone ?? null,
    whatsappUrl: c?.whatsappUrl ?? null,
    address: null as string | null,
    openingHours: null as unknown,
    openingStatus: null as unknown,
  };
}

type WithInternals = { [K in (typeof OFFER_INTERNAL_KEYS)[number]]?: unknown };

/** The offer row without the admin-only columns. */
export function withoutInternals<T extends WithInternals>(o: T): Omit<T, (typeof OFFER_INTERNAL_KEYS)[number]> {
  const out = { ...o } as Record<string, unknown>;
  for (const k of OFFER_INTERNAL_KEYS) delete out[k];
  return out as Omit<T, (typeof OFFER_INTERNAL_KEYS)[number]>;
}

/**
 * What the trader sees of their own offer: never the sell price or the margin; a Montra-branded offer
 * shows the price the trader quoted (the cost), so nothing reveals the mark-up.
 */
export function traderOwnOffer<T extends WithInternals & { minPrice?: unknown; options?: unknown }>(o: T) {
  const branded = o.montraBranded === true && o.costAmount != null;
  const rest = withoutInternals(o) as Record<string, unknown>;
  if (!branded) return rest;
  rest.minPrice = o.costAmount;
  if ('options' in rest) rest.options = [{ label: '', price: Number(o.costAmount) }];
  // A managed offer the trader edited keeps the customer's earlier prices in its history: the trader reads their own.
  if ('priceHistory' in rest) rest.priceHistory = costPriceHistory(rest.priceHistory);
  return rest;
}

/**
 * Price history of a managed offer as the TRADER may read it: each snapshot keeps the customer's price
 * (`minPrice`, `options`) and the trader's own under `cost`; the trader sees only `cost`. A snapshot without
 * `cost` is dropped (it would show the customer's price).
 */
export function costPriceHistory(history: unknown): Array<{ at: string; minPrice: number; options: Array<{ label: string; price: number }> }> {
  if (!Array.isArray(history)) return [];
  const out: Array<{ at: string; minPrice: number; options: Array<{ label: string; price: number }> }> = [];
  for (const h of history as Array<{ at?: string; cost?: { minPrice?: number; options?: Array<{ label: string; price: number }> } }>) {
    if (h?.cost && typeof h.cost.minPrice === 'number' && h.at) out.push({ at: h.at, minPrice: h.cost.minPrice, options: h.cost.options ?? [] });
  }
  return out;
}

/** A trader reference for the customer: the real trader's, or «مونترا» (no real id, logo, rating or contact). */
export function montraTraderCard(countryCode: string, locale: string) {
  return {
    id: MONTRA_TRADER_ID,
    companyName: locale === 'en' ? MONTRA_NAME_EN : MONTRA_NAME_AR,
    logo: null,
    rating: 0,
    ratingCount: 0,
    isVerified: true,
    isFoundingTrader: false,
    countryCode,
    governorate: null,
    city: null,
    regionId: null,
    confirmedDeals: 0,
  };
}

/** ISO date (YYYY-MM-DD) of the Monday of `d`'s week, UTC. */
export function weekStart(d: Date): string {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = (x.getUTCDay() + 6) % 7; // Monday = 0
  x.setUTCDate(x.getUTCDate() - day);
  return x.toISOString().slice(0, 10);
}

export interface WeeklyShare {
  week: string;
  offers: number;
  concierge: number;
  montra: number;
  /** concierge / offers, whole percent (0 when no offers). */
  sharePercent: number;
}

/** The last `weeks` weeks (oldest first, empty weeks included): how much of the offers came from manual work. */
export function weeklyShare(rows: Array<{ createdAt: Date; source: string; montraBranded: boolean }>, now: Date, weeks: number): WeeklyShare[] {
  const n = Math.max(1, Math.min(52, Math.floor(weeks) || 12));
  const buckets = new Map<string, WeeklyShare>();
  const cur = new Date(`${weekStart(now)}T00:00:00Z`);
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(cur);
    d.setUTCDate(d.getUTCDate() - i * 7);
    const week = d.toISOString().slice(0, 10);
    buckets.set(week, { week, offers: 0, concierge: 0, montra: 0, sharePercent: 0 });
  }
  for (const r of rows) {
    const b = buckets.get(weekStart(r.createdAt));
    if (!b) continue;
    b.offers += 1;
    if (r.source === 'CONCIERGE') {
      b.concierge += 1;
      if (r.montraBranded) b.montra += 1;
    }
  }
  for (const b of buckets.values()) b.sharePercent = b.offers ? Math.round((b.concierge / b.offers) * 100) : 0;
  return [...buckets.values()];
}

/** Boundary of the report window: the Monday `weeks` weeks back from now's week. */
export function weeklyWindowStart(now: Date, weeks: number): Date {
  const n = Math.max(1, Math.min(52, Math.floor(weeks) || 12));
  const d = new Date(`${weekStart(now)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - (n - 1) * 7);
  return d;
}

/**
 * Prisma filter: leaves out the Montra deals Montra cancelled (fulfilmentStatus CANCELLED). A NULL
 * status (every ordinary deal) stays in: `NOT { fulfilmentStatus: 'CANCELLED' }` would drop NULLs in SQL.
 */
export const NOT_CANCELLED_DEAL = {
  AND: [{ OR: [{ fulfilmentStatus: null }, { fulfilmentStatus: { not: 'CANCELLED' } }] }],
};

/**
 * The deal amount a TRADER may see: for a Montra deal the price they quoted (the cost), never the
 * customer's sell price (that would reveal the margin); otherwise the customer's own amount.
 */
export function traderDealAmount(d: { source?: string | null; amount: unknown; costAmount?: unknown }): number | null {
  const v = d.source === 'CONCIERGE' ? d.costAmount ?? null : d.amount;
  return v === null || v === undefined ? null : Number(v);
}

/** A Montra deal past PENDING_PICKUP (picked up or delivered): another Montra choice must not overwrite it. */
export function montraDealLocked(deal: { source?: string | null; fulfilmentStatus?: string | null } | null | undefined): boolean {
  return deal?.source === 'CONCIERGE' && (deal.fulfilmentStatus === 'PICKED_UP' || deal.fulfilmentStatus === 'DELIVERED');
}
