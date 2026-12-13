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

/** OPEN: traders are visible and the customer contacts them directly. MANAGED: traders stay anonymous and talk to the customer in the in-app chat. */
export const MARKET_MODES = ['OPEN', 'MANAGED'] as const;
export type MarketMode = (typeof MARKET_MODES)[number];

export const MARKET_PHASES = ['OPEN', 'QUOTA', 'SUBSCRIPTION'] as const;
export type MarketPhase = (typeof MARKET_PHASES)[number];
export type MarketTier = ProviderTierValue;

/** SystemSetting keys (category "market"). */
export const MARKET_SETTING_KEYS = {
  phase: 'market.phase',
  freeOffersPerMonth: 'market.freeOffersPerMonth',
  subscriptionPrices: 'market.subscriptionPrices',
  rescueHours: 'market.rescueHours',
  whatsappFallbackMinutes: 'market.whatsappFallbackMinutes',
  traderReminderHours: 'market.traderReminderHours',
  customerWhatsappBatchMinutes: 'market.customerWhatsappBatchMinutes',
  staleAlertHours: 'market.staleAlertHours',
  requestTtlHours: 'market.requestTtlHours',
  reviewRequestDelayHours: 'market.reviewRequestDelayHours',
  traderDealAskHours: 'market.traderDealAskHours',
  widenEnabled: 'market.widenEnabled',
  widenAfterMinutes: 'market.widenAfterMinutes',
  widenMinOffers: 'market.widenMinOffers',
  widenMaxExtraTraders: 'market.widenMaxExtraTraders',
  widenMaxSteps: 'market.widenMaxSteps',
  foundingMaxPerCountry: 'market.foundingMaxPerCountry',
  foundingFreeMonths: 'market.foundingFreeMonths',
  planExpiryNoticeDays: 'market.planExpiryNoticeDays',
  priorityEnabled: 'market.priorityEnabled',
  priorityWindowMinutes: 'market.priorityWindowMinutes',
  priorityMinFounding: 'market.priorityMinFounding',
  featuredEnabled: 'market.featuredEnabled',
  featuredMaxPerCategory: 'market.featuredMaxPerCategory',
  featuredPrices: 'market.featuredPrices',
  traderLinkTtlHours: 'market.traderLinkTtlHours',
  traderLinkMaxReplies: 'market.traderLinkMaxReplies',
  traderLinkEditWindowMinutes: 'market.traderLinkEditWindowMinutes',
  traderLinkAppUrl: 'market.traderLinkAppUrl',
  trackLinkTtlHours: 'market.trackLinkTtlHours',
  conciergeRequestsPerHour: 'market.conciergeRequestsPerHour',
  conciergeEnabled: 'market.concierge.enabled',
  conciergeMarginPercent: 'market.concierge.marginPercent',
  conciergeContactPhone: 'market.concierge.contactPhone',
  mode: 'market.mode',
  chatEnabled: 'market.chat.enabled',
  chatMaskFlagThreshold: 'market.chat.maskFlagThreshold',
  chatMessagesPerMinute: 'market.chat.messagesPerMinute',
  paymentEnabled: 'market.managed.payment.enabled',
  autoReceiptDays: 'market.managed.autoReceiptDays',
  holdHours: 'market.managed.holdHours',
  commissionPercent: 'market.managed.commissionPercent',
  closeCommissionPercent: 'market.managed.closeCommissionPercent',
  unmetWindowDays: 'market.unmetWindowDays',
  supplierTaskBackfillMax: 'market.supplierTaskBackfillMax',
} as const;

export interface MarketSettings {
  phase: MarketPhase;
  freeOffersPerMonth: number;
  /** Monthly trader subscription price per country, in its currency: { EG: 500 }. */
  subscriptionPrices: Record<string, number>;
  /** No-response rescue after this many awake hours (08–22 in the request country) without an offer. */
  rescueHours: number;
  /** A trader who did not open the pushed request gets it on WhatsApp after this many minutes. */
  whatsappFallbackMinutes: number;
  /** One reminder for a trader who opened a request but neither offered nor declined, after this many hours. */
  traderReminderHours: number;
  /** A customer without the app hears about new offers on WhatsApp at most this often (minutes). */
  customerWhatsappBatchMinutes: number;
  /** The admin is told about a request still without offers after this many hours (never earlier than rescueHours). */
  staleAlertHours: number;
  /** How long a request accepts offers (hours). */
  requestTtlHours: number;
  /** «Rate the trader» request, hours after the contact was revealed. */
  reviewRequestDelayHours: number;
  /** The trader may report the deal, and is asked, this many hours after the contact was revealed. */
  traderDealAskHours: number;
  /** Auto-widening of requests that stay without enough offers (same country only). */
  widenEnabled: boolean;
  widenAfterMinutes: number;
  widenMinOffers: number;
  widenMaxExtraTraders: number;
  widenMaxSteps: number;
  /** Founding traders allowed per country (admin-set flag, enforced server-side). */
  foundingMaxPerCountry: number;
  /** Free subscription granted to a founding trader, in months. */
  foundingFreeMonths: number;
  /** The "your plan ends soon" notice goes out this many days before the end. */
  planExpiryNoticeDays: number;
  /** Founding traders hear about a new request first (the switch). */
  priorityEnabled: boolean;
  /** …and everyone else this many minutes later (or sooner, see priorityMinFounding). */
  priorityWindowMinutes: number;
  /** Fewer founding matches than this and the request goes to everyone at once. */
  priorityMinFounding: number;
  /** «ظهور مميز»: the whole feature (purchase, badge, ranking). Off by default. */
  featuredEnabled: boolean;
  /** Traders featured at once in one category of one country. */
  featuredMaxPerCategory: number;
  /** Monthly featured price per country, optionally per category: { EG: { "*": 300, "<categoryId>": 500 } }. */
  featuredPrices: FeaturedPrices;
  /** Signed reply link (/r/<token>) lifetime, hours (also capped by the request's own expiry). */
  traderLinkTtlHours: number;
  /** Replies one link accepts: the first offer (or «not available») plus edits; 1 = send once. */
  traderLinkMaxReplies: number;
  /** After the first offer the link still edits it for this many minutes (0 = no edits). */
  traderLinkEditWindowMinutes: number;
  /** «نزّل التطبيق» button at the end of the link page (https only; empty = the site's /download). */
  traderLinkAppUrl: string;
  /** Customer tracking link (/t/<token>, sent when an admin opens a request for them): lifetime, hours. */
  trackLinkTtlHours: number;
  /** Requests one admin may open for customers per hour (concierge; a runaway-script / mistake guard). */
  conciergeRequestsPerHour: number;
  /** Manual concierge per country: { EG: true }. A country not listed (or false) = off. Admins may add offers on a trader's behalf only where it is on. */
  conciergeEnabled: Record<string, boolean>;
  /** Default Montra margin on a concierge offer, percent of the trader's price, per country: { EG: 10 }. Editable per offer. */
  conciergeMarginPercent: Record<string, number>;
  /** The number a customer reaches Montra on for a Montra-branded offer, per country (E.164): { EG: "+201000000000" }. */
  conciergeContactPhone: Record<string, string>;
  /** Market mode per country (docs/OPEN_MARKET.md «وضع السوق»): { EG: "MANAGED" }. A country not listed = OPEN. */
  mode: Record<string, MarketMode>;
  /** The in-app chat of the managed market (docs/OPEN_MARKET.md). Off = managed requests show offers without a chat. */
  chatEnabled: boolean;
  /** Masked contact attempts (phone, link, e-mail…) after which a user is flagged in the admin view. */
  chatMaskFlagThreshold: number;
  /** Chat messages one user may send per minute. */
  chatMessagesPerMinute: number;
  /** Managed market PR 2: the invoice + pay-through-Montra flow in the chat (docs/OPEN_MARKET.md). Off = chat only, no invoices. */
  paymentEnabled: boolean;
  /** Days after «shipped» before the customer's receipt is assumed (the money is then released). */
  autoReceiptDays: number;
  /** Hours Montra keeps the money after the receipt before crediting the trader (0 = at once). */
  holdHours: number;
  /** Profit switch (default 0): Montra's cut, percent added ONCE on the customer's goods price (computePlatformDues). */
  commissionPercent: number;
  /** The percent the «السوق المُدار» channel button applies when closed (read only by the preset). */
  closeCommissionPercent: number;
  /** «الطلب اللي ما اتلبّاش»: how far back (days) the unmet-demand list looks. */
  unmetWindowDays: number;
  /** Open requests a trader added from a supplier task is sent at once (newest first). */
  supplierTaskBackfillMax: number;
}

/** country → category id (or "*" for every category) → monthly price in the country currency. */
export type FeaturedPrices = Record<string, Record<string, number>>;

export const DEFAULT_MARKET_SETTINGS: MarketSettings = {
  phase: 'OPEN',
  freeOffersPerMonth: 20,
  subscriptionPrices: {},
  rescueHours: 6,
  whatsappFallbackMinutes: 20,
  traderReminderHours: 3,
  customerWhatsappBatchMinutes: 30,
  staleAlertHours: 2,
  requestTtlHours: 72,
  reviewRequestDelayHours: 72,
  traderDealAskHours: 48,
  widenEnabled: true,
  widenAfterMinutes: 60,
  widenMinOffers: 2,
  widenMaxExtraTraders: 15,
  widenMaxSteps: 2,
  foundingMaxPerCountry: 50,
  foundingFreeMonths: 12,
  planExpiryNoticeDays: 30,
  priorityEnabled: true,
  priorityWindowMinutes: 10,
  priorityMinFounding: 3,
  featuredEnabled: false,
  featuredMaxPerCategory: 3,
  featuredPrices: {},
  traderLinkTtlHours: 72,
  traderLinkMaxReplies: 3,
  traderLinkEditWindowMinutes: 60,
  traderLinkAppUrl: '',
  trackLinkTtlHours: 168,
  conciergeRequestsPerHour: 40,
  conciergeEnabled: {},
  conciergeMarginPercent: {},
  conciergeContactPhone: {},
  mode: {},
  chatEnabled: true,
  chatMaskFlagThreshold: 3,
  chatMessagesPerMinute: 20,
  paymentEnabled: true,
  autoReceiptDays: 3,
  holdHours: 0,
  commissionPercent: 0,
  closeCommissionPercent: 0,
  unmetWindowDays: 30,
  supplierTaskBackfillMax: 10,
};

/** [key, min, max] of the numeric market knobs added after the profit switch (parse + validate + write share it). */
export const MARKET_NUMERIC_KNOBS = [
  ['whatsappFallbackMinutes', 1, 1440],
  ['traderReminderHours', 1, 72],
  ['customerWhatsappBatchMinutes', 5, 1440],
  ['staleAlertHours', 1, 72],
  ['requestTtlHours', 6, 720],
  ['reviewRequestDelayHours', 1, 720],
  ['traderDealAskHours', 1, 720],
  ['widenAfterMinutes', 5, 1440],
  ['widenMinOffers', 1, 20],
  ['widenMaxExtraTraders', 1, 100],
  ['widenMaxSteps', 1, 5],
  ['foundingMaxPerCountry', 1, 1000],
  ['foundingFreeMonths', 1, 60],
  ['planExpiryNoticeDays', 1, 90],
  ['priorityWindowMinutes', 1, 120],
  ['priorityMinFounding', 1, 50],
  ['featuredMaxPerCategory', 1, 50],
  ['traderLinkTtlHours', 1, 720],
  ['traderLinkMaxReplies', 1, 20],
  ['traderLinkEditWindowMinutes', 0, 1440],
  ['trackLinkTtlHours', 1, 2160],
  ['conciergeRequestsPerHour', 1, 500],
  ['chatMaskFlagThreshold', 1, 100],
  ['chatMessagesPerMinute', 1, 120],
  ['autoReceiptDays', 1, 30],
  ['holdHours', 0, 720],
  ['unmetWindowDays', 1, 365],
  ['supplierTaskBackfillMax', 1, 50],
] as const satisfies ReadonlyArray<readonly [keyof MarketSettings, number, number]>;

const HOUR_MS = 3_600_000;
const MIN_MS = 60_000;

/** The timings as milliseconds, for the dispatcher/scheduler/service. */
export function marketTimings(s: MarketSettings) {
  return {
    whatsappFallbackMs: s.whatsappFallbackMinutes * MIN_MS,
    traderReminderMs: s.traderReminderHours * HOUR_MS,
    customerWhatsappBatchMs: s.customerWhatsappBatchMinutes * MIN_MS,
    staleAlertMs: s.staleAlertHours * HOUR_MS,
    requestTtlMs: s.requestTtlHours * HOUR_MS,
    reviewRequestDelayMs: s.reviewRequestDelayHours * HOUR_MS,
    traderDealAskMs: s.traderDealAskHours * HOUR_MS,
    widenAfterMs: s.widenAfterMinutes * MIN_MS,
    priorityWindowMs: s.priorityWindowMinutes * MIN_MS,
  };
}

/** An https URL (or the App Store / Play deep forms) or ''. Anything else is dropped so the button can never point at javascript: or http. */
export function cleanHttpsUrl(v: string | undefined): string {
  const s = String(v ?? '').trim().slice(0, 300);
  if (!s) return '';
  try {
    const u = new URL(s);
    return u.protocol === 'https:' ? u.toString() : '';
  } catch {
    return '';
  }
}

/** Montra's cut on a managed invoice never exceeds this (a typo like 100 must not eat the trader's price). */
export const MAX_MANAGED_COMMISSION_PERCENT = 30;

function num(v: string | undefined, def: number, min: number, max: number): number {
  const s = String(v ?? '').trim();
  if (!s) return def;
  const n = Number(s);
  return Number.isFinite(n) && n >= min && n <= max ? n : def;
}

function parseJsonObject(v: string | undefined): Record<string, unknown> {
  try {
    const parsed = JSON.parse(v || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** `{ "eg": true, "SA": "1", "KW": false }` → { EG: true, SA: true }: upper-cased codes, only the countries that are on. Garbage → {}. */
export function parseCountryFlags(v: unknown): Record<string, boolean> {
  const obj = typeof v === 'string' || v === undefined || v === null ? parseJsonObject(v as string | undefined) : (v as Record<string, unknown>);
  const out: Record<string, boolean> = {};
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return out;
  for (const [k, val] of Object.entries(obj)) {
    const code = k.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) continue;
    if (val === true || val === 1 || val === '1' || val === 'true') out[code] = true;
  }
  return out;
}

/** `{ "eg": "managed", "SA": "OPEN", "KW": "x" }` → { EG: "MANAGED", SA: "OPEN" }: upper-cased codes, only valid modes. Garbage → {}. */
export function parseCountryModes(v: unknown): Record<string, MarketMode> {
  const obj = typeof v === 'string' || v === undefined || v === null ? parseJsonObject(v as string | undefined) : (v as Record<string, unknown>);
  const out: Record<string, MarketMode> = {};
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return out;
  for (const [k, val] of Object.entries(obj)) {
    const code = k.trim().toUpperCase();
    const mode = String(val ?? '').trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(code) && (MARKET_MODES as readonly string[]).includes(mode)) out[code] = mode as MarketMode;
  }
  return out;
}

/** `{ "eg": 10 }` → { EG: 10 }: percent 0..100 (two decimals); anything else is dropped. Garbage → {}. */
export function parseCountryPercents(v: unknown): Record<string, number> {
  const obj = typeof v === 'string' || v === undefined || v === null ? parseJsonObject(v as string | undefined) : (v as Record<string, unknown>);
  const out: Record<string, number> = {};
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return out;
  for (const [k, val] of Object.entries(obj)) {
    const code = k.trim().toUpperCase();
    const n = typeof val === 'number' ? val : typeof val === 'string' && val.trim() ? Number(val) : NaN;
    if (/^[A-Z]{2}$/.test(code) && Number.isFinite(n) && n >= 0 && n <= 100) out[code] = Math.round(n * 100) / 100;
  }
  return out;
}

/** `{ "eg": "+20 100 000 0000" }` → { EG: "+201000000000" }: digits with an optional leading +, 7–15 digits; anything else is dropped. Garbage → {}. */
export function parseCountryPhones(v: unknown): Record<string, string> {
  const obj = typeof v === 'string' || v === undefined || v === null ? parseJsonObject(v as string | undefined) : (v as Record<string, unknown>);
  const out: Record<string, string> = {};
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return out;
  for (const [k, val] of Object.entries(obj)) {
    const code = k.trim().toUpperCase();
    const digits = typeof val === 'string' ? val.replace(/[\s\-()]/g, '') : '';
    if (/^[A-Z]{2}$/.test(code) && /^\+?[1-9]\d{6,14}$/.test(digits)) out[code] = digits.startsWith('+') ? digits : `+${digits}`;
  }
  return out;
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
  const knobs = Object.fromEntries(
    MARKET_NUMERIC_KNOBS.map(([k, min, max]) => [k, Math.floor(num(raw[MARKET_SETTING_KEYS[k]], DEFAULT_MARKET_SETTINGS[k] as number, min, max))]),
  ) as Pick<MarketSettings, (typeof MARKET_NUMERIC_KNOBS)[number][0]>;
  const widen = String(raw[MARKET_SETTING_KEYS.widenEnabled] ?? '').trim();
  const priority = String(raw[MARKET_SETTING_KEYS.priorityEnabled] ?? '').trim();
  const featured = String(raw[MARKET_SETTING_KEYS.featuredEnabled] ?? '').trim();
  return {
    ...knobs,
    conciergeEnabled: parseCountryFlags(raw[MARKET_SETTING_KEYS.conciergeEnabled]),
    conciergeMarginPercent: parseCountryPercents(raw[MARKET_SETTING_KEYS.conciergeMarginPercent]),
    conciergeContactPhone: parseCountryPhones(raw[MARKET_SETTING_KEYS.conciergeContactPhone]),
    mode: parseCountryModes(raw[MARKET_SETTING_KEYS.mode]),
    chatEnabled: String(raw[MARKET_SETTING_KEYS.chatEnabled] ?? '').trim() === '' ? DEFAULT_MARKET_SETTINGS.chatEnabled : String(raw[MARKET_SETTING_KEYS.chatEnabled]).trim() === '1',
    paymentEnabled: String(raw[MARKET_SETTING_KEYS.paymentEnabled] ?? '').trim() === '' ? DEFAULT_MARKET_SETTINGS.paymentEnabled : String(raw[MARKET_SETTING_KEYS.paymentEnabled]).trim() === '1',
    commissionPercent: num(raw[MARKET_SETTING_KEYS.commissionPercent], 0, 0, MAX_MANAGED_COMMISSION_PERCENT),
    closeCommissionPercent: num(raw[MARKET_SETTING_KEYS.closeCommissionPercent], 0, 0, MAX_MANAGED_COMMISSION_PERCENT),
    featuredEnabled: featured === '' ? DEFAULT_MARKET_SETTINGS.featuredEnabled : featured === '1',
    featuredPrices: parseFeaturedPrices(raw[MARKET_SETTING_KEYS.featuredPrices]),
    traderLinkAppUrl: cleanHttpsUrl(raw[MARKET_SETTING_KEYS.traderLinkAppUrl]),
    widenEnabled: widen === '' ? DEFAULT_MARKET_SETTINGS.widenEnabled : widen === '1',
    priorityEnabled: priority === '' ? DEFAULT_MARKET_SETTINGS.priorityEnabled : priority === '1',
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

/**
 * `market.featuredPrices`: { "EG": 300 } (every category) or
 * { "EG": { "*": 300, "<categoryId>": 500 } }. Country codes are upper-cased;
 * non-positive or non-numeric prices are dropped; garbage → {}.
 */
export function parseFeaturedPrices(raw: unknown): FeaturedPrices {
  let v: unknown = raw;
  if (typeof raw === 'string') {
    try {
      v = JSON.parse(raw || '{}');
    } catch {
      return {};
    }
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: FeaturedPrices = {};
  const price = (x: unknown) => {
    const n = Number(x);
    return Number.isFinite(n) && n > 0 && n < 1e9 ? Math.round(n * 1000) / 1000 : null;
  };
  for (const [country, val] of Object.entries(v as Record<string, unknown>)) {
    const code = country.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) continue;
    const byCat: Record<string, number> = {};
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      for (const [cat, p] of Object.entries(val as Record<string, unknown>)) {
        const key = cat.trim();
        const n = price(p);
        if (key && key.length <= 64 && n != null) byCat[key] = n;
      }
    } else {
      const n = price(val);
      if (n != null) byCat['*'] = n;
    }
    if (Object.keys(byCat).length) out[code] = byCat;
  }
  return out;
}

/** Monthly price for this category (its own price, else the country's "*") × months, or null. */
export function featuredAmount(s: Pick<MarketSettings, 'featuredPrices'>, countryCode: string, categoryId: string, months: number): number | null {
  const byCat = s.featuredPrices[countryCode.toUpperCase()];
  const monthly = byCat?.[categoryId] ?? byCat?.['*'];
  if (!monthly || !(months >= 1)) return null;
  return Math.round(monthly * months * 1000) / 1000;
}
