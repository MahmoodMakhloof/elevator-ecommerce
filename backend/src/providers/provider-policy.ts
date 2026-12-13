/**
 * Services rules: monetization phases, the monthly free quota, matching a job
 * to providers and ranking the directory. Pure functions (no Nest/Prisma), so
 * they are unit-tested and easy to explain to a provider or an admin.
 *
 * Phases are switched by admin settings, no deploy:
 *  - OPEN (default): free for every provider.
 *  - SUBSCRIPTION: providers without an active subscription answer at most
 *    `freeJobsPerMonth` jobs per calendar month (UTC); subscribers have no
 *    limit and rank higher in the directory.
 *
 * Year-1 model (seller/ops audit): Montra never takes a booking or a fee on a
 * visit, so the old BOOKING phase and its booking commission were removed
 * from the settings. A stored `providers.phase = BOOKING` is read as OPEN
 * (the row is kept, never deleted); `providers.bookingCommissionPercent` stays
 * in the table but nothing reads or writes it.
 */

import { DEFAULT_INSTANT_SETTINGS, INSTANT_SETTING_KEYS, InstantSettings, parseInstantSettings } from '../service-jobs/instant/instant-policy';

export const PROVIDER_PHASES = ['OPEN', 'SUBSCRIPTION'] as const;
export type ProviderPhase = (typeof PROVIDER_PHASES)[number];

export type ProviderTierValue = 'FREE' | 'SUBSCRIBED' | 'EXEMPT';

// ── settings ────────────────────────────────────────────────────────────────

/** SystemSetting keys (category "providers"). */
export const PROVIDER_SETTING_KEYS = {
  phase: 'providers.phase',
  freeJobsPerMonth: 'providers.freeJobsPerMonth',
  subscriptionPrices: 'providers.subscriptionPrices',
  jobTtlDays: 'providers.jobTtlDays',
  contractBilling: 'providers.contractBilling',
  contractCommissionPercent: 'providers.contractCommissionPercent',
  // Switch 1 of the technicians channel (INSTANT dispatch), service-jobs/instant/instant-policy.ts.
  ...INSTANT_SETTING_KEYS,
} as const;

export interface ProviderSettings {
  phase: ProviderPhase;
  freeJobsPerMonth: number;
  /** Monthly subscription price per country, in that country's currency: { EG: 300, SA: 99 }. */
  subscriptionPrices: Record<string, number>;
  /** Days a job stays open for offers. */
  jobTtlDays: number;
  /**
   * Profit switch (default OFF): maintenance contracts billed in-app. The
   * model (docs/SERVICES.md, docs/MONEY.md §3): Montra never holds the contract
   * money. Customer and provider settle the monthly price directly; Montra
   * bills the PROVIDER `contractCommissionPercent` of the monthly price, one
   * PlatformCharge per started contract month (paid by wallet or receipt). ON
   * tags new contracts IN_APP and freezes the percent on each; OFF = nothing is
   * billed and only the agreed price is recorded.
   */
  contractBilling: boolean;
  contractCommissionPercent: number;
  /** INSTANT («فني فوري») dispatch: mode (default OFFERS = unchanged behaviour) and its knobs. */
  instant: InstantSettings;
}

export const DEFAULT_PROVIDER_SETTINGS: ProviderSettings = {
  phase: 'OPEN',
  freeJobsPerMonth: 5,
  subscriptionPrices: {},
  jobTtlDays: 7,
  contractBilling: false,
  contractCommissionPercent: 5,
  instant: DEFAULT_INSTANT_SETTINGS,
};

function num(v: string | undefined, def: number, min: number, max: number): number {
  const s = String(v ?? '').trim();
  if (!s) return def;
  const n = Number(s);
  return Number.isFinite(n) && n >= min && n <= max ? n : def;
}

/** Garbage in a stored value falls back to the default (never throws: a bad row must not break the market). */
export function parseProviderSettings(raw: Record<string, string | undefined>): ProviderSettings {
  const phaseRaw = String(raw[PROVIDER_SETTING_KEYS.phase] ?? '').trim().toUpperCase();
  const phase = (PROVIDER_PHASES as readonly string[]).includes(phaseRaw) ? (phaseRaw as ProviderPhase) : DEFAULT_PROVIDER_SETTINGS.phase;
  let prices: Record<string, number> = {};
  try {
    const parsed = JSON.parse(raw[PROVIDER_SETTING_KEYS.subscriptionPrices] || '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) prices = cleanPrices(parsed as Record<string, unknown>);
  } catch {
    prices = {};
  }
  return {
    phase,
    freeJobsPerMonth: Math.floor(num(raw[PROVIDER_SETTING_KEYS.freeJobsPerMonth], DEFAULT_PROVIDER_SETTINGS.freeJobsPerMonth, 0, 1000)),
    subscriptionPrices: prices,
    jobTtlDays: Math.floor(num(raw[PROVIDER_SETTING_KEYS.jobTtlDays], DEFAULT_PROVIDER_SETTINGS.jobTtlDays, 1, 60)),
    contractBilling: ['1', 'true', 'on'].includes(String(raw[PROVIDER_SETTING_KEYS.contractBilling] ?? '').trim().toLowerCase()),
    contractCommissionPercent: num(raw[PROVIDER_SETTING_KEYS.contractCommissionPercent], DEFAULT_PROVIDER_SETTINGS.contractCommissionPercent, 0, 100),
    instant: parseInstantSettings(raw),
  };
}

/** Keeps ISO2 keys with positive finite prices; upper-cases the codes. */
export function cleanPrices(input: Record<string, unknown>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(input)) {
    const code = k.trim().toUpperCase();
    const n = typeof v === 'string' ? Number(v) : (v as number);
    if (/^[A-Z]{2}$/.test(code) && typeof n === 'number' && Number.isFinite(n) && n > 0) out[code] = n;
  }
  return out;
}

/** Monthly price × months, or null when the country has no price (subscriptions not sold there). */
export function subscriptionAmount(s: Pick<ProviderSettings, 'subscriptionPrices'>, countryCode: string, months: number): number | null {
  const monthly = s.subscriptionPrices[countryCode.toUpperCase()];
  if (!monthly || !(months >= 1)) return null;
  return Math.round(monthly * months * 1000) / 1000;
}

// ── tiers and the monthly quota ─────────────────────────────────────────────

export interface TierInput {
  tier: ProviderTierValue;
  subscribedUntil: Date | null;
}

/** SUBSCRIBED only while subscribedUntil is ahead; a lapsed subscription is FREE (no cron needed). */
export function effectiveTier(p: TierInput, now: Date): ProviderTierValue {
  if (p.tier === 'EXEMPT') return 'EXEMPT';
  if (p.subscribedUntil && p.subscribedUntil > now) return 'SUBSCRIBED';
  return 'FREE';
}

export function isSubscriber(p: TierInput, now: Date): boolean {
  return effectiveTier(p, now) !== 'FREE';
}

/** First instant of the current calendar month (UTC): the quota window. */
export function monthStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** First instant of the next month (UTC): when the quota resets. */
export function nextMonthStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

export type OfferGate =
  | { allowed: true; countsAgainstQuota: boolean; remaining: number | null }
  | { allowed: false; reason: 'QUOTA_EXCEEDED'; remaining: 0; limit: number; resetsAt: Date };

/**
 * May this provider send a NEW offer (edits are always free)?
 * `usedThisMonth` = offers counted against the quota since monthStart(now).
 * `remaining` null = unlimited.
 */
export function offerGate(input: {
  phase: ProviderPhase;
  tier: ProviderTierValue;
  usedThisMonth: number;
  freeJobsPerMonth: number;
  now: Date;
}): OfferGate {
  if (input.phase === 'OPEN' || input.tier !== 'FREE') return { allowed: true, countsAgainstQuota: false, remaining: null };
  const left = input.freeJobsPerMonth - input.usedThisMonth;
  if (left <= 0) {
    return { allowed: false, reason: 'QUOTA_EXCEEDED', remaining: 0, limit: input.freeJobsPerMonth, resetsAt: nextMonthStart(input.now) };
  }
  return { allowed: true, countsAgainstQuota: true, remaining: left - 1 };
}

/** What the provider dashboard shows about its plan. */
export function quotaView(input: { phase: ProviderPhase; tier: ProviderTierValue; usedThisMonth: number; freeJobsPerMonth: number; now: Date }) {
  const limited = input.phase !== 'OPEN' && input.tier === 'FREE';
  return {
    phase: input.phase,
    tier: input.tier,
    limited,
    used: input.usedThisMonth,
    limit: limited ? input.freeJobsPerMonth : null,
    remaining: limited ? Math.max(0, input.freeJobsPerMonth - input.usedThisMonth) : null,
    resetsAt: limited ? nextMonthStart(input.now) : null,
  };
}

/** Adds whole months (UTC, clamped to the month's last day: Jan 31 + 1 → Feb 28/29). */
export function addMonths(d: Date, months: number): Date {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + months;
  const target = new Date(Date.UTC(y, m, 1, d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds()));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d.getUTCDate(), lastDay));
  return target;
}

/** A paid period starts now, or where the current one ends (renewing early loses nothing). */
export function subscriptionPeriod(currentUntil: Date | null, now: Date, months: number): { startsAt: Date; endsAt: Date } {
  const startsAt = currentUntil && currentUntil > now ? currentUntil : now;
  return { startsAt, endsAt: addMonths(startsAt, months) };
}

/** Montra's share of a booked visit fee, rounded to the currency's minor units. */
export function bookingCommission(visitFee: number, percent: number, decimals = 2): number {
  const f = 10 ** Math.max(0, Math.min(3, decimals));
  return Math.round(visitFee * (percent / 100) * f) / f;
}

// ── moderation ──────────────────────────────────────────────────────────────

export interface ModerationInput {
  mutedAt: Date | null;
  mutedUntil: Date | null;
  hiddenAt: Date | null;
}

export function isMuted(p: Pick<ModerationInput, 'mutedAt' | 'mutedUntil'>, now: Date): boolean {
  return !!p.mutedAt && (!p.mutedUntil || p.mutedUntil > now);
}

// ── matching ────────────────────────────────────────────────────────────────

export interface MatchProvider extends ModerationInput {
  id: string;
  userId: string;
  countryCode: string;
  coversWholeCountry: boolean;
  /** ServiceCategory ids the provider offers. */
  categoryIds: string[];
  regionIds: string[];
  acceptingJobs: boolean;
  /** User active and still verified (proVerifiedAt). */
  verified: boolean;
}

export interface MatchJob {
  userId: string;
  categoryId: string;
  countryCode: string;
  regionId: string | null;
}

/**
 * A job reaches a provider that offers its category in its country and covers
 * its region (whole country, or the region listed). A job without a region
 * reaches every provider of the category in the country. Never the customer's
 * own profile, and never a muted, hidden, paused or no-longer-verified one.
 */
export function matchesJob(p: MatchProvider, job: MatchJob, now: Date): boolean {
  if (!p.verified || !p.acceptingJobs || p.hiddenAt || isMuted(p, now)) return false;
  if (p.userId === job.userId) return false;
  if (p.countryCode !== job.countryCode) return false;
  if (!p.categoryIds.includes(job.categoryId)) return false;
  if (!job.regionId || p.coversWholeCountry) return true;
  return p.regionIds.includes(job.regionId);
}

// ── ranking ─────────────────────────────────────────────────────────────────

export interface RankInput extends TierInput {
  id: string;
  rating: number;
  ratingCount: number;
  responseRate: number | null;
  createdAt: Date;
}

/** Prior used to shrink ratings with few reviews toward the middle (Bayesian average). */
const PRIOR_MEAN = 3.5;
const PRIOR_WEIGHT = 3;

/** Rating that a single 5★ cannot beat twenty 4.8★: (C·m + Σ) / (C + n). */
export function weightedRating(rating: number, count: number): number {
  const n = Math.max(0, count);
  if (!n) return PRIOR_MEAN;
  return (PRIOR_WEIGHT * PRIOR_MEAN + rating * n) / (PRIOR_WEIGHT + n);
}

/**
 * Directory order. In SUBSCRIPTION, subscribers (and EXEMPT) come
 * first; within a group: weighted rating, then response rate, then more
 * reviews, then the older profile (stable). In OPEN, no paid boost.
 */
export function rankProviders<T extends RankInput>(list: T[], phase: ProviderPhase, now: Date): T[] {
  const boost = phase !== 'OPEN';
  const keyed = list.map((p) => ({
    p,
    paid: boost && isSubscriber(p, now) ? 1 : 0,
    w: weightedRating(p.rating, p.ratingCount),
    rr: p.responseRate ?? -1,
  }));
  keyed.sort(
    (a, b) =>
      b.paid - a.paid ||
      b.w - a.w ||
      b.rr - a.rr ||
      b.p.ratingCount - a.p.ratingCount ||
      a.p.createdAt.getTime() - b.p.createdAt.getTime() ||
      a.p.id.localeCompare(b.p.id),
  );
  return keyed.map((k) => k.p);
}

// ── response stats ──────────────────────────────────────────────────────────

/** Median of positive numbers (minutes), or null. */
export function median(values: number[]): number | null {
  const v = values.filter((x) => Number.isFinite(x) && x >= 0).sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : Math.round((v[mid - 1] + v[mid]) / 2);
}

/** Response stats from the last 90 days of dispatches (each with the time of my offer, if any). */
export function responseStats(rows: Array<{ dispatchedAt: Date; offeredAt: Date | null }>): {
  received: number;
  offered: number;
  responseRate: number | null;
  responseMinutes: number | null;
} {
  const received = rows.length;
  const answered = rows.filter((r) => r.offeredAt);
  const minutes = answered.map((r) => Math.max(0, Math.round((r.offeredAt!.getTime() - r.dispatchedAt.getTime()) / 60_000)));
  return {
    received,
    offered: answered.length,
    responseRate: received ? Math.round((answered.length / received) * 100) : null,
    responseMinutes: median(minutes),
  };
}

// ── brands ──────────────────────────────────────────────────────────────────

/** Trimmed, single-spaced, unique (case-insensitive), at most `max`. */
export function cleanBrands(brands: string[] | undefined, max = 30): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const b of brands ?? []) {
    const v = String(b ?? '').replace(/\s+/g, ' ').trim().slice(0, 100);
    if (!v) continue;
    const k = v.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(v);
    if (out.length >= max) break;
  }
  return out;
}
