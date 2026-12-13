/**
 * Open-market rules that protect the market from spam and fake ratings. Pure
 * functions (no DB), so they are easy to test and to explain. Limits come from
 * the environment (see backend/.env.example) with the defaults below.
 */
import { parsePhone } from '../common/phone/international-phone';

const int = (v: string | undefined, def: number, min = 0) => {
  const n = parseInt(String(v ?? ''), 10);
  return Number.isFinite(n) && n >= min ? n : def;
};

export interface MarketLimits {
  /** Requests a customer may post in 24 h (rolling). */
  requestsPerDay: number;
  /** Same, for verified technicians and companies. */
  requestsPerDayPro: number;
  /** New offers a trader may send in 24 h (edits do not count). */
  offersPerDay: number;
  /** Same, for verified traders. */
  offersPerDayVerified: number;
  /** A request without a category reaches at most this many traders. */
  uncategorizedFanout: number;
  /** A rating is accepted this long after the contact reveal, not before. */
  ratingMinDelayMs: number;
  /** Ratings from accounts younger than this (at rating time) are kept but not counted, unless verified pro. */
  ratingMinAccountAgeMs: number;
  /** Open requests sent to a trader when it enables a category/country. */
  backfillMax: number;
  /** Price-change notices for one offer at most this often. */
  priceNoticeMinGapMs: number;
}

export function marketLimits(env: NodeJS.ProcessEnv = process.env): MarketLimits {
  return {
    requestsPerDay: int(env.MARKET_REQUESTS_PER_DAY, 10, 1),
    requestsPerDayPro: int(env.MARKET_REQUESTS_PER_DAY_PRO, 30, 1),
    offersPerDay: int(env.MARKET_OFFERS_PER_DAY, 60, 1),
    offersPerDayVerified: int(env.MARKET_OFFERS_PER_DAY_VERIFIED, 200, 1),
    uncategorizedFanout: int(env.MARKET_UNCATEGORIZED_FANOUT, 25, 1),
    ratingMinDelayMs: int(env.MARKET_RATING_MIN_DELAY_HOURS, 24) * 3_600_000,
    ratingMinAccountAgeMs: int(env.MARKET_RATING_MIN_ACCOUNT_DAYS, 14) * 86_400_000,
    backfillMax: int(env.MARKET_BACKFILL_MAX, 30, 1),
    priceNoticeMinGapMs: int(env.MARKET_PRICE_NOTICE_MIN_GAP_MINUTES, 10) * 60_000,
  };
}

export const DAY_MS = 86_400_000;

export function requestCap(l: MarketLimits, isVerifiedPro: boolean): number {
  return isVerifiedPro ? l.requestsPerDayPro : l.requestsPerDay;
}

export function offerCap(l: MarketLimits, isVerifiedTrader: boolean): number {
  return isVerifiedTrader ? l.offersPerDayVerified : l.offersPerDay;
}

/** Whether one more item fits under `cap` given `used` in the last 24 h. */
export function underCap(used: number, cap: number): boolean {
  return used < cap;
}

// ── ratings ─────────────────────────────────────────────────────────────────

export type RatingBlock = 'TOO_SOON' | 'OWN_TRADER' | 'SAME_PHONE';
/** Stored on Review.excludedReason: the review is kept and shown to its author, not counted. */
export type RatingExclusion = 'NEW_ACCOUNT';

export interface RatingContext {
  now: Date;
  revealedAt: Date;
  rater: { id: string; createdAt: Date; proVerifiedAt: Date | null; phones: Array<string | null | undefined> };
  trader: { userId: string; phones: Array<string | null | undefined> };
}

export type RatingDecision =
  | { allowed: false; reason: RatingBlock; retryAt?: Date }
  | { allowed: true; excludedReason: RatingExclusion | null };

function e164s(phones: Array<string | null | undefined>): Set<string> {
  const out = new Set<string>();
  for (const p of phones) {
    const parsed = p ? parsePhone(p, 'EG') : null;
    if (parsed) out.add(parsed.e164);
  }
  return out;
}

/**
 * Who may rate, and whether the rating counts:
 *  1. never your own trader account, nor a trader that uses one of your phone numbers;
 *  2. not before `ratingMinDelayMs` after the reveal (a competitor cannot post,
 *     reveal and 1-star in minutes);
 *  3. accounts younger than `ratingMinAccountAgeMs` when they rate are stored
 *     with excludedReason NEW_ACCOUNT (not in the average), unless the account is a
 *     verified technician/company.
 * One rating per (customer, offer) is enforced by the DB unique key.
 */
export function ratingDecision(ctx: RatingContext, l: MarketLimits): RatingDecision {
  if (ctx.rater.id === ctx.trader.userId) return { allowed: false, reason: 'OWN_TRADER' };
  const mine = e164s(ctx.rater.phones);
  for (const p of e164s(ctx.trader.phones)) if (mine.has(p)) return { allowed: false, reason: 'SAME_PHONE' };
  const openAt = ctx.revealedAt.getTime() + l.ratingMinDelayMs;
  if (ctx.now.getTime() < openAt) return { allowed: false, reason: 'TOO_SOON', retryAt: new Date(openAt) };
  const age = ctx.now.getTime() - ctx.rater.createdAt.getTime();
  if (age < l.ratingMinAccountAgeMs && !ctx.rater.proVerifiedAt) return { allowed: true, excludedReason: 'NEW_ACCOUNT' };
  return { allowed: true, excludedReason: null };
}

/** When the customer may rate an offer they contacted. */
export function rateableAt(revealedAt: Date, l: MarketLimits): Date {
  return new Date(revealedAt.getTime() + l.ratingMinDelayMs);
}

export interface RatingRow {
  userId: string;
  rating: number;
  createdAt: Date;
  isPublic: boolean;
  excludedReason: string | null;
}

/**
 * The trader's public rating: hidden (isPublic=false) and excluded reviews are
 * left out, and each customer counts once (their latest review), so one account
 * posting ten requests cannot move the average ten times.
 */
export function aggregateRatings(rows: RatingRow[]): { average: number; count: number } {
  const latest = new Map<string, RatingRow>();
  for (const r of rows) {
    if (!r.isPublic || r.excludedReason) continue;
    if (!(r.rating >= 1 && r.rating <= 5)) continue;
    const prev = latest.get(r.userId);
    if (!prev || prev.createdAt < r.createdAt) latest.set(r.userId, r);
  }
  const counted = [...latest.values()];
  if (!counted.length) return { average: 0, count: 0 };
  const sum = counted.reduce((s, r) => s + r.rating, 0);
  return { average: Math.round((sum / counted.length) * 100) / 100, count: counted.length };
}

// ── offer price history ─────────────────────────────────────────────────────

export interface PriceSnapshot {
  at: string;
  minPrice: number;
  options: Array<{ label: string; price: number }>;
  /** Managed offers: the trader's own price at that time (the snapshot above is the customer's). Never sent to the customer. */
  cost?: { minPrice: number; options: Array<{ label: string; price: number }> };
}

export const PRICE_HISTORY_MAX = 10;

/** Same prices (labels and amounts, in order)? */
export function samePrices(a: Array<{ label?: string; price: number }> | null | undefined, b: Array<{ label?: string; price: number }>): boolean {
  if (!Array.isArray(a) || a.length !== b.length) return false;
  return a.every((o, i) => Number(o.price) === Number(b[i].price) && String(o.label ?? '') === String(b[i].label ?? ''));
}

/** Appends the previous prices, newest last, keeping the last PRICE_HISTORY_MAX. */
export function appendPriceHistory(history: unknown, snap: PriceSnapshot): PriceSnapshot[] {
  const list = Array.isArray(history) ? (history as PriceSnapshot[]).filter((h) => h && typeof h.minPrice === 'number') : [];
  return [...list, snap].slice(-PRICE_HISTORY_MAX);
}

/** The lowest price before the last change, for "updated — was X" on the offer card. */
export function previousMinPrice(history: unknown): number | null {
  if (!Array.isArray(history) || !history.length) return null;
  const last = history[history.length - 1] as PriceSnapshot;
  return typeof last?.minPrice === 'number' ? last.minPrice : null;
}

// ── trader stats ────────────────────────────────────────────────────────────

/** Share as a whole percent, or null when nothing to divide by. */
export function percent(part: number, whole: number): number | null {
  if (!whole) return null;
  return Math.round((Math.min(part, whole) / whole) * 100);
}
