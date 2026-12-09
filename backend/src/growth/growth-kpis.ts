/**
 * Growth KPI math (growth item 7). Pure functions, no Nest/Prisma: the service
 * fetches bounded fact rows, these turn them into the numbers on the admin page.
 *
 * Conventions (documented in docs/ANALYTICS.md):
 *  - Time is UTC. A week is Monday 00:00 UTC to the next Monday (ISO week), like
 *    the whole-UTC-day windows of the open-market KPIs.
 *  - The headline KPI counts a request once it is "settled": it already reached the
 *    target (N offers within M minutes of posting) or it is older than M minutes.
 *    A request younger than M minutes that has not reached the target yet is
 *    "pending" and kept out of the percentage, so a fresh request cannot drag it down.
 *  - Percentiles use the nearest-rank method over the (bounded) rows read.
 */

export const DAY_MS = 86_400_000;
export const MINUTE_MS = 60_000;

/** Most request rows read per report; `truncated` is reported when it is hit. */
export const GROWTH_ROW_CAP = 20_000;

/** The attribution channels (see growth/attribution.ts), plus the order the admin page lists them in. */
export const SOURCE_CHANNELS = ['ADS', 'QR', 'REFERRAL', 'SEO', 'WHATSAPP', 'PHONE', 'DIRECT', 'OTHER'] as const;
export type SourceChannel = (typeof SOURCE_CHANNELS)[number];

export function isSourceChannel(v: unknown): v is SourceChannel {
  return typeof v === 'string' && (SOURCE_CHANNELS as readonly string[]).includes(v);
}

/** part / whole as a percentage with one decimal; null when there is nothing to divide. */
export function pct(part: number, whole: number): number | null {
  if (!whole) return null;
  return Math.round((part / whole) * 1000) / 10;
}

/** Nearest-rank percentile (p in 0..100) of ascending values; null for none. */
export function percentile(sortedAsc: number[], p: number): number | null {
  if (!sortedAsc.length) return null;
  const clamped = Math.min(100, Math.max(0, p));
  const rank = Math.max(1, Math.ceil((clamped / 100) * sortedAsc.length));
  return sortedAsc[Math.min(rank, sortedAsc.length) - 1];
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Monday 00:00 UTC of the week holding `d`, as YYYY-MM-DD. */
export function weekStartKey(d: Date): string {
  const day = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const sinceMonday = (day.getUTCDay() + 6) % 7; // Sunday=0 → 6, Monday=1 → 0
  return new Date(day.getTime() - sinceMonday * DAY_MS).toISOString().slice(0, 10);
}

/** Every week key (Mondays) touching [start, endExclusive), so empty weeks show as 0. */
export function weekKeysOf(start: Date, endExclusive: Date): string[] {
  const keys: string[] = [];
  let cursor = new Date(`${weekStartKey(start)}T00:00:00Z`).getTime();
  const last = new Date(endExclusive.getTime() - 1);
  while (cursor <= last.getTime()) {
    keys.push(new Date(cursor).toISOString().slice(0, 10));
    cursor += 7 * DAY_MS;
  }
  return keys;
}

// ── Requests: headline, first offer, weekly trend ───────────────────────────

export interface RequestFact {
  createdAt: Date;
  /** Earliest offer, null when none. */
  firstOfferAt: Date | null;
  /** When the Nth offer arrived (N = target offers), null while fewer than N. */
  nthOfferAt: Date | null;
}

export interface FastOfferTarget {
  /** Offers a request should get… */
  offers: number;
  /** …within this many minutes. */
  minutes: number;
}

export interface WeekPoint {
  week: string;
  requests: number;
  settled: number;
  reachedTarget: number;
  reachedTargetPct: number | null;
}

export interface RequestSummary {
  target: FastOfferTarget;
  total: number;
  /** Reached the target, or older than the target window. The denominator of the headline. */
  settled: number;
  /** Younger than the window and not at the target yet: kept out of the headline. */
  pending: number;
  reachedTarget: number;
  /** HEADLINE: reachedTarget / settled. */
  reachedTargetPct: number | null;
  withOffer: number;
  /** Minutes from posting to the first offer, over requests that got one. */
  firstOfferMinutes: { median: number | null; p90: number | null; sample: number };
  /** Older than the window and still no offer at all. */
  noOffer: number;
  /** noOffer / requests older than the window. */
  noOfferPct: number | null;
  weekly: WeekPoint[];
}

export function reachedTarget(r: RequestFact, target: FastOfferTarget): boolean {
  if (!r.nthOfferAt) return false;
  return r.nthOfferAt.getTime() - r.createdAt.getTime() <= target.minutes * MINUTE_MS;
}

export function summarizeRequests(
  rows: RequestFact[],
  opts: { now: Date; target: FastOfferTarget; start: Date; end: Date },
): RequestSummary {
  const { now, target } = opts;
  const windowMs = target.minutes * MINUTE_MS;
  const weeks = new Map<string, WeekPoint>(
    weekKeysOf(opts.start, opts.end).map((w) => [w, { week: w, requests: 0, settled: 0, reachedTarget: 0, reachedTargetPct: null }]),
  );

  let settled = 0;
  let reached = 0;
  let withOffer = 0;
  let noOffer = 0;
  let matured = 0;
  const firstOfferMinutes: number[] = [];

  for (const r of rows) {
    const hit = reachedTarget(r, target);
    const old = r.createdAt.getTime() + windowMs <= now.getTime();
    const isSettled = hit || old;
    if (old) {
      matured += 1;
      if (!r.firstOfferAt) noOffer += 1;
    }
    if (isSettled) settled += 1;
    if (hit) reached += 1;
    if (r.firstOfferAt) {
      withOffer += 1;
      firstOfferMinutes.push(Math.max(0, (r.firstOfferAt.getTime() - r.createdAt.getTime()) / MINUTE_MS));
    }
    const wk = weeks.get(weekStartKey(r.createdAt));
    if (wk) {
      wk.requests += 1;
      if (isSettled) wk.settled += 1;
      if (hit) wk.reachedTarget += 1;
    }
  }
  firstOfferMinutes.sort((a, b) => a - b);
  const median = percentile(firstOfferMinutes, 50);
  const p90 = percentile(firstOfferMinutes, 90);

  const weekly = [...weeks.values()].map((w) => ({ ...w, reachedTargetPct: pct(w.reachedTarget, w.settled) }));
  return {
    target,
    total: rows.length,
    settled,
    pending: rows.length - settled,
    reachedTarget: reached,
    reachedTargetPct: pct(reached, settled),
    withOffer,
    firstOfferMinutes: { median: median === null ? null : round1(median), p90: p90 === null ? null : round1(p90), sample: firstOfferMinutes.length },
    noOffer,
    noOfferPct: pct(noOffer, matured),
    weekly,
  };
}

// ── Returning requesters ────────────────────────────────────────────────────

export interface ReturnFact {
  /** The requester's first-ever request. */
  firstAt: Date;
  /** Their next request after it, null if none. */
  nextAt: Date | null;
}

export interface ReturnWindowResult {
  days: number;
  /** Cohort members whose first request is at least `days` old (the denominator). */
  eligible: number;
  returned: number;
  returnedPct: number | null;
}

/**
 * Of the people who made their first request in the window, how many asked again
 * within N days. A person whose first request is younger than N days is not counted
 * yet (they have not had N days to come back).
 */
export function summarizeReturns(rows: ReturnFact[], now: Date, windows: number[]): { cohort: number; windows: ReturnWindowResult[] } {
  return {
    cohort: rows.length,
    windows: windows.map((days) => {
      let eligible = 0;
      let returned = 0;
      for (const r of rows) {
        if (r.firstAt.getTime() + days * DAY_MS > now.getTime()) continue;
        eligible += 1;
        if (r.nextAt && r.nextAt.getTime() - r.firstAt.getTime() <= days * DAY_MS) returned += 1;
      }
      return { days, eligible, returned, returnedPct: pct(returned, eligible) };
    }),
  };
}

// ── Sources and cost per request ────────────────────────────────────────────

export interface SourceGroup {
  countryCode: string;
  channel: string;
  campaign: string | null;
  requests: number;
}

export interface SourceTotals {
  channel: SourceChannel;
  requests: number;
  signups: number;
}

/** Group counts → one line per channel (unknown channel names fold into OTHER), listed in SOURCE_CHANNELS order. */
export function totalsByChannel(requests: SourceGroup[], signups: Array<{ channel: string; n: number }>): SourceTotals[] {
  const map = new Map<SourceChannel, SourceTotals>(SOURCE_CHANNELS.map((c) => [c, { channel: c, requests: 0, signups: 0 }]));
  const key = (c: string): SourceChannel => (isSourceChannel(c) ? c : 'OTHER');
  for (const g of requests) map.get(key(g.channel))!.requests += g.requests;
  for (const s of signups) map.get(key(s.channel))!.signups += s.n;
  return [...map.values()];
}

export interface SpendEntry {
  channel: string;
  campaign: string | null;
  countryCode: string;
  currency: string;
  amount: number;
  /** Inclusive UTC days. */
  periodStart: Date;
  periodEnd: Date;
}

export interface CostLine {
  countryCode: string;
  channel: string;
  campaign: string | null;
  currency: string;
  /** The part of the entries' spend that falls inside the report window. */
  spend: number;
  requests: number;
  /** spend / requests, in `currency`; null when the channel got no requests. */
  costPerRequest: number | null;
}

/** Days of [periodStart, periodEnd] (inclusive) that fall in [start, endExclusive). */
export function overlapDays(periodStart: Date, periodEnd: Date, start: Date, endExclusive: Date): number {
  const from = Math.max(periodStart.getTime(), start.getTime());
  const to = Math.min(periodEnd.getTime() + DAY_MS, endExclusive.getTime());
  return Math.max(0, Math.round((to - from) / DAY_MS));
}

/**
 * Cost per request per (country, channel, campaign, currency). Spend entered for a
 * period is spread evenly over its days and only the days inside the window count.
 * Currencies are never added together: each currency is its own line. A spend entry
 * with a campaign is divided by that campaign's requests, one without by the channel's.
 */
export function costPerRequest(entries: SpendEntry[], requests: SourceGroup[], start: Date, endExclusive: Date): CostLine[] {
  const lines = new Map<string, CostLine>();
  for (const e of entries) {
    const lengthDays = Math.max(1, Math.round((e.periodEnd.getTime() - e.periodStart.getTime()) / DAY_MS) + 1);
    const inside = overlapDays(e.periodStart, e.periodEnd, start, endExclusive);
    if (inside <= 0) continue;
    const share = (e.amount * inside) / lengthDays;
    const k = [e.countryCode, e.channel, e.campaign ?? '', e.currency].join('|');
    const line = lines.get(k) ?? { countryCode: e.countryCode, channel: e.channel, campaign: e.campaign, currency: e.currency, spend: 0, requests: 0, costPerRequest: null };
    line.spend += share;
    lines.set(k, line);
  }
  for (const line of lines.values()) {
    line.requests = requests
      .filter((g) => g.countryCode === line.countryCode && g.channel === line.channel && (line.campaign === null || g.campaign === line.campaign))
      .reduce((n, g) => n + g.requests, 0);
    line.spend = Math.round(line.spend * 100) / 100;
    line.costPerRequest = line.requests > 0 ? Math.round((line.spend / line.requests) * 100) / 100 : null;
  }
  return [...lines.values()].sort((a, b) => a.countryCode.localeCompare(b.countryCode) || a.channel.localeCompare(b.channel) || (a.campaign ?? '').localeCompare(b.campaign ?? ''));
}

/** Integer 1..max from a setting (guards the value interpolated into SQL LIMIT/OFFSET). */
export function safeInt(v: unknown, min: number, max: number, fallback: number): number {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}
