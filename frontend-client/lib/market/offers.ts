/**
 * Pure helpers for the offers screens (T-Offers / T-Offer): the price an
 * offer stands at, PRO and distance (optional backend fields), sorting, the
 * high–low spread and the availability line.
 */
import type { PartOffer, TraderContact } from "./types";

export type OfferSort = "price" | "delivery" | "rating" | "distance";

/** The offer's comparable price: its total (sum of lines or the discounted total), else minPrice. */
export function offerPrice(o: Pick<PartOffer, "total" | "minPrice">): number {
  const n = Number(o.total ?? o.minPrice);
  return Number.isFinite(n) ? n : 0;
}

/** «سعر PRO»: offers[].proPrice (docs/API_V2.md §1); false on older APIs. */
export function offerIsPro(o: Pick<PartOffer, "proPrice" | "pro" | "isPro">): boolean {
  return !!(o.proPrice ?? o.pro ?? o.isPro);
}

/** The offer prices only some of the request's lines, so its total is not comparable with a full one. */
export function isPartial(o: Pick<PartOffer, "coverage">): boolean {
  return !!o.coverage && o.coverage.of > 1 && !o.coverage.full;
}

/** Active offers whose totals compare fairly: the full ones, or all of them when none is full. */
function comparable<T extends PartOffer>(offers: T[]): T[] {
  const active = offers.filter((o) => o.status === "ACTIVE");
  const full = active.filter((o) => !isPartial(o));
  return full.length ? full : active;
}

/** Distance in km when the backend sends it, else null. */
export function offerKm(o: Pick<PartOffer, "distanceKm">): number | null {
  const n = o.distanceKm;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : null;
}

/**
 * Active offers first, then by the chosen key. Ties fall back to price, then
 * to the order the API sent (stable sort). Offers with no distance (or no
 * delivery time) go last when sorting by it; by price, offers that leave some
 * of the request's lines out come after the full ones.
 */
export function sortOffers<T extends PartOffer>(offers: T[], by: OfferSort): T[] {
  const rank = (o: T) => (o.status === "ACTIVE" ? 0 : 1);
  return offers
    .map((o, i) => ({ o, i }))
    .sort((a, b) => {
      const s = rank(a.o) - rank(b.o);
      if (s) return s;
      if (by === "rating") {
        const r = (b.o.trader.rating || 0) - (a.o.trader.rating || 0);
        if (r) return r;
      } else if (by === "distance") {
        const da = offerKm(a.o);
        const db = offerKm(b.o);
        if (da !== db) {
          if (da === null) return 1;
          if (db === null) return -1;
          return da - db;
        }
      } else if (by === "delivery") {
        const da = a.o.deliveryDays ?? Infinity;
        const db = b.o.deliveryDays ?? Infinity;
        if (da !== db) return da - db;
      } else {
        const partial = Number(isPartial(a.o)) - Number(isPartial(b.o));
        if (partial) return partial;
      }
      const p = offerPrice(a.o) - offerPrice(b.o);
      return p || a.i - b.i;
    })
    .map((x) => x.o);
}

/** Highest − lowest comparable price, when there are at least two different prices. */
export function priceSpread(offers: PartOffer[]): number | null {
  const prices = comparable(offers).map(offerPrice).filter((n) => n > 0);
  if (prices.length < 2) return null;
  const d = Math.max(...prices) - Math.min(...prices);
  return d > 0 ? d : null;
}

/**
 * The cheapest active offer's id (the «best» border in T-Offers). An offer that
 * leaves lines out is the cheapest only when every offer does.
 */
export function bestOfferId(offers: PartOffer[]): string | null {
  const pool = comparable(offers);
  if (!pool.length) return null;
  return pool.reduce((best, o) => (offerPrice(o) < offerPrice(best) ? o : best)).id;
}

/** Availability: today (0 days) is «fast» (success colour), otherwise «within n days». */
export function eta(deliveryDays: number | null | undefined): { days: number; fast: boolean } | null {
  if (deliveryDays == null || !Number.isFinite(deliveryDays) || deliveryDays < 0) return null;
  return { days: deliveryDays, fast: deliveryDays === 0 };
}

/**
 * After how many hours «هل اشتريت؟» is asked: from dealAskDelayMs (reveal or
 * request payload), else from dealAskAt; null on older APIs.
 */
/** The contact sheet's data from a contact the request already carries (no new reveal). */
export function savedContact(o: PartOffer): TraderContact | null {
  const k = o.contact;
  if (!k) return null;
  return {
    trader: {
      id: o.trader.id,
      companyName: o.trader.companyName,
      logo: o.trader.logo,
      rating: o.trader.rating,
      ratingCount: o.trader.ratingCount,
      isVerified: o.trader.isVerified,
      isFoundingTrader: o.trader.isFoundingTrader,
      address: k.address,
      openingHours: k.openingHours,
      openingStatus: k.openingStatus,
    },
    phone: k.phone,
    whatsapp: k.whatsapp,
    whatsappUrl: k.whatsappUrl,
    ...(o.contactMasked ? {} : { note: o.note }),
  };
}

export function dealAskHours(p: { dealAskAt?: string | null; dealAskDelayMs?: number | null }, now = Date.now()): number | null {
  if (typeof p.dealAskDelayMs === "number" && p.dealAskDelayMs > 0) return Math.max(1, Math.round(p.dealAskDelayMs / 3_600_000));
  if (p.dealAskAt) {
    const h = (new Date(p.dealAskAt).getTime() - now) / 3_600_000;
    if (Number.isFinite(h) && h > 0) return Math.max(1, Math.round(h));
  }
  return null;
}

/** "21:00" → "9 م" / "9 PM"; "09:30" → "9:30 ص" (docs/API_V2.md §4: 12-hour, Latin digits). */
export function formatClock(hhmm: string, ar: boolean): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) return hhmm;
  const h24 = Number(m[1]) % 24;
  const min = m[2];
  const h = h24 % 12 || 12;
  const pm = h24 >= 12;
  const time = min === "00" ? String(h) : `${h}:${min}`;
  return ar ? `${time} ${pm ? "م" : "ص"}` : `${time} ${pm ? "PM" : "AM"}`;
}
