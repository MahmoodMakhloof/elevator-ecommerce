/**
 * Open-market profit switch for traders (admin settings, no deploy):
 *  - OPEN (default): free and unlimited for every trader.
 *  - QUOTA: traders without a subscription send at most `freeOffersPerMonth` NEW
 *    offers per calendar month (UTC; edits stay free), then get an upsell.
 *  - SUBSCRIPTION: the same quota, and subscribers are also ranked first in the
 *    customer's offer list (badge «مشترك»).
 * Subscriptions reuse the provider subscription pattern (wallet or bank receipt,
 * admin approval) and its pure rules (providers/provider-policy.ts).
 */
import { cleanPrices, effectiveTier, monthStart, nextMonthStart, offerGate, quotaView } from '../providers/provider-policy';
import type { ProviderTierValue } from '../providers/provider-policy';

export { effectiveTier, monthStart, nextMonthStart };

export const MARKET_PHASES = ['OPEN', 'QUOTA', 'SUBSCRIPTION'] as const;
export type MarketPhase = (typeof MARKET_PHASES)[number];
export type MarketTier = ProviderTierValue;

/** SystemSetting keys (category "market"). */
export const MARKET_SETTING_KEYS = {
  phase: 'market.phase',
  freeOffersPerMonth: 'market.freeOffersPerMonth',
  subscriptionPrices: 'market.subscriptionPrices',
  rescueHours: 'market.rescueHours',
} as const;

export interface MarketSettings {
  phase: MarketPhase;
  freeOffersPerMonth: number;
  /** Monthly trader subscription price per country, in its currency: { EG: 500 }. */
  subscriptionPrices: Record<string, number>;
  /** No-response rescue after this many awake hours (08–22 in the request country) without an offer. */
  rescueHours: number;
}

export const DEFAULT_MARKET_SETTINGS: MarketSettings = {
  phase: 'OPEN',
  freeOffersPerMonth: 20,
  subscriptionPrices: {},
  rescueHours: 6,
};

function num(v: string | undefined, def: number, min: number, max: number): number {
  const s = String(v ?? '').trim();
  if (!s) return def;
  const n = Number(s);
  return Number.isFinite(n) && n >= min && n <= max ? n : def;
}

/** Garbage in a stored value falls back to the default (a bad row must never break the market). */
export function parseMarketSettings(raw: Record<string, string | undefined>): MarketSettings {
  const p = String(raw[MARKET_SETTING_KEYS.phase] ?? '').trim().toUpperCase();
  const phase = (MARKET_PHASES as readonly string[]).includes(p) ? (p as MarketPhase) : DEFAULT_MARKET_SETTINGS.phase;
  let prices: Record<string, number> = {};
  try {
    const parsed = JSON.parse(raw[MARKET_SETTING_KEYS.subscriptionPrices] || '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) prices = cleanPrices(parsed as Record<string, unknown>);
  } catch {
    prices = {};
  }
  return {
    phase,
    freeOffersPerMonth: Math.floor(num(raw[MARKET_SETTING_KEYS.freeOffersPerMonth], DEFAULT_MARKET_SETTINGS.freeOffersPerMonth, 0, 10_000)),
    subscriptionPrices: prices,
    rescueHours: num(raw[MARKET_SETTING_KEYS.rescueHours], DEFAULT_MARKET_SETTINGS.rescueHours, 1, 72),
  };
}

/** The provider rules speak OPEN | SUBSCRIPTION: QUOTA and SUBSCRIPTION both limit the FREE tier. */
const asProviderPhase = (p: MarketPhase) => (p === 'OPEN' ? 'OPEN' : 'SUBSCRIPTION') as 'OPEN' | 'SUBSCRIPTION';

/** May this trader send a NEW offer now? `usedThisMonth` = new offers since monthStart(now). */
export function marketOfferGate(i: { phase: MarketPhase; tier: MarketTier; usedThisMonth: number; freeOffersPerMonth: number; now: Date }) {
  return offerGate({ phase: asProviderPhase(i.phase), tier: i.tier, usedThisMonth: i.usedThisMonth, freeJobsPerMonth: i.freeOffersPerMonth, now: i.now });
}

/** The trader's usage meter («استخدمت ٧ من ٢٠ عرض هذا الشهر»): shown only when `phase !== 'OPEN'`. */
export function marketUsage(i: { phase: MarketPhase; tier: MarketTier; usedThisMonth: number; freeOffersPerMonth: number; now: Date }) {
  const v = quotaView({ phase: asProviderPhase(i.phase), tier: i.tier, usedThisMonth: i.usedThisMonth, freeJobsPerMonth: i.freeOffersPerMonth, now: i.now });
  return { ...v, phase: i.phase, show: i.phase !== 'OPEN' };
}

/** Monthly price × months, or null when the country has no price. */
export function marketSubscriptionAmount(s: Pick<MarketSettings, 'subscriptionPrices'>, countryCode: string, months: number): number | null {
  const monthly = s.subscriptionPrices[countryCode.toUpperCase()];
  if (!monthly || !(months >= 1)) return null;
  return Math.round(monthly * months * 1000) / 1000;
}

/**
 * The customer's offer order. Always cheapest total first (the caller's order);
 * in SUBSCRIPTION, offers of subscribed traders move ahead (stable).
 */
export function rankOffers<T extends { traderId: string }>(offers: T[], phase: MarketPhase, subscriberIds: Set<string>): T[] {
  if (phase !== 'SUBSCRIPTION' || !subscriberIds.size) return offers;
  return offers
    .map((o, i) => ({ o, i, s: subscriberIds.has(o.traderId) ? 0 : 1 }))
    .sort((a, b) => a.s - b.s || a.i - b.i)
    .map((x) => x.o);
}
