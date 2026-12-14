/**
 * INSTANT dispatch rules, pure (no Nest/Prisma): settings, who gets a job in
 * which wave, when an offer lapses, the report totals and the payment check.
 * Unit-tested in instant-policy.spec.ts. The orchestration (transactions,
 * notifications, cron) is in instant-jobs.service.ts / instant-jobs.scheduler.ts.
 */
import { Prisma } from '@prisma/client';

export const DISPATCH_MODES = ['OFFERS', 'INSTANT'] as const;
export type DispatchMode = (typeof DISPATCH_MODES)[number];
export const VISIT_FEE_POLICIES = ['CUSTOMER', 'WAIVED_IF_REPAIRED'] as const;
export type VisitFeePolicy = (typeof VISIT_FEE_POLICIES)[number];
export const COMMISSION_BASES = ['LABOUR_AND_VISIT', 'TOTAL'] as const;
export type CommissionBase = (typeof COMMISSION_BASES)[number];
/** Switch 3: who the customer pays. DIRECT_CASH = the technician (default); THROUGH_MONTRA = Montra holds it and pays the technician's wallet after the dispute window. */
export const JOB_PAYMENT_MODES = ['DIRECT_CASH', 'THROUGH_MONTRA'] as const;
export type JobPaymentMode = (typeof JOB_PAYMENT_MODES)[number];
/** Montra can only hold money in the wallet currency (EGP): every other country stays direct. */
export const THROUGH_MONTRA_CURRENCY = 'EGP';

/** The payment mode frozen on a job when it is created: THROUGH_MONTRA only for EGP jobs, everything else is direct cash. */
export function stampPaymentMode(setting: JobPaymentMode, currency: string): JobPaymentMode {
  return setting === 'THROUGH_MONTRA' && String(currency).toUpperCase() === THROUGH_MONTRA_CURRENCY ? 'THROUGH_MONTRA' : 'DIRECT_CASH';
}

/** SystemSetting keys of switch 1 (dispatch). Not a profit switch: no money moves to Montra. */
export const INSTANT_SETTING_KEYS = {
  dispatchMode: 'services.dispatchMode',
  acceptWindowSeconds: 'services.instant.acceptWindowSeconds',
  waveSize: 'services.instant.waveSize',
  maxWaves: 'services.instant.maxWaves',
  fallbackToOffers: 'services.instant.fallbackToOffers',
  radiusKm: 'services.instant.radiusKm',
  maxActivePerProvider: 'services.instant.maxActivePerProvider',
  shareContactsAfterAccept: 'services.instant.shareContactsAfterAccept',
  visitFeePolicy: 'services.instant.visitFeePolicy',
  autoConfirmPaymentHours: 'services.instant.autoConfirmPaymentHours',
  noShowMinutes: 'services.instant.noShowMinutes',
  // Switch 2 (commission, PR2): profit switch `jobCommissionEnabled`, see monetization/profit-switch-rules.ts.
  jobCommissionEnabled: 'services.jobCommissionEnabled',
  jobCommissionPercent: 'services.jobCommissionPercent',
  jobCommissionBase: 'services.jobCommissionBase',
  disputeWindowHours: 'services.disputeWindowHours',
  providerDuesLimit: 'services.providerDuesLimit',
  // Switch 3 (payment through Montra, PR3): profit switch `jobPayment` (off value DIRECT_CASH).
  jobPayment: 'services.jobPayment',
} as const;

export interface InstantSettings {
  dispatchMode: DispatchMode;
  acceptWindowSeconds: number;
  waveSize: number;
  maxWaves: number;
  fallbackToOffers: boolean;
  /** 0 = region only. */
  radiusKm: number;
  maxActivePerProvider: number;
  shareContactsAfterAccept: boolean;
  visitFeePolicy: VisitFeePolicy;
  autoConfirmPaymentHours: number;
  noShowMinutes: number;
  /** Profit switch (default OFF): jobs created while it is on freeze `jobCommissionPercent` and bill it at settlement. */
  jobCommissionEnabled: boolean;
  /** 0–100, at most 2 decimals. */
  jobCommissionPercent: number;
  jobCommissionBase: CommissionBase;
  /** Hours between «paid» and settlement, during which either side may dispute. */
  disputeWindowHours: number;
  /** Per country (ISO2) the open JOB_COMMISSION total above which a technician stops receiving instant waves. */
  providerDuesLimit: Record<string, number>;
  /** Profit switch (default DIRECT_CASH): EGP jobs created while it is THROUGH_MONTRA are paid to Montra and paid out to the technician's wallet. */
  jobPayment: JobPaymentMode;
}

/** Defaults equal the registry defaults (settings-registry.ts): a fresh install behaves exactly as before (OFFERS). */
export const DEFAULT_INSTANT_SETTINGS: InstantSettings = {
  dispatchMode: 'OFFERS',
  acceptWindowSeconds: 120,
  waveSize: 3,
  maxWaves: 5,
  fallbackToOffers: true,
  radiusKm: 0,
  maxActivePerProvider: 1,
  shareContactsAfterAccept: true,
  visitFeePolicy: 'CUSTOMER',
  autoConfirmPaymentHours: 72,
  noShowMinutes: 120,
  jobCommissionEnabled: false,
  jobCommissionPercent: 0,
  jobCommissionBase: 'LABOUR_AND_VISIT',
  disputeWindowHours: 48,
  providerDuesLimit: {},
  jobPayment: 'DIRECT_CASH',
};

const truthy = (v: string | undefined, def: boolean) => {
  const s = String(v ?? '').trim().toLowerCase();
  if (!s) return def;
  return ['1', 'true', 'on', 'yes'].includes(s);
};

function int(v: string | undefined, def: number, min: number, max: number): number {
  const s = String(v ?? '').trim();
  if (!s) return def;
  const n = Number(s);
  return Number.isFinite(n) && n >= min && n <= max ? Math.floor(n) : def;
}

function pick<T extends string>(v: string | undefined, allowed: readonly T[], def: T): T {
  const s = String(v ?? '').trim().toUpperCase();
  return (allowed as readonly string[]).includes(s) ? (s as T) : def;
}

/** `{ "EG": 500 }` → positive finite limits per upper-cased ISO2 code; anything else is dropped. */
export function cleanDuesLimits(input: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    const code = k.trim().toUpperCase();
    const n = typeof v === 'string' ? Number(v) : v;
    if (/^[A-Z]{2}$/.test(code) && typeof n === 'number' && Number.isFinite(n) && n > 0) out[code] = n;
  }
  return out;
}

function parseDuesLimits(raw: string | undefined): Record<string, number> {
  try {
    return cleanDuesLimits(JSON.parse(String(raw ?? '').trim() || '{}'));
  } catch {
    return {};
  }
}

/** A percent with at most 2 decimals inside 0..100; garbage falls back to 0 (commission off). */
function percent(v: string | undefined): number {
  const s = String(v ?? '').trim();
  if (!s) return 0;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0 || n > 100) return 0;
  return Math.round(n * 100) / 100;
}

/** Garbage in a stored value falls back to the default (never throws). */
export function parseInstantSettings(raw: Record<string, string | undefined>): InstantSettings {
  const K = INSTANT_SETTING_KEYS;
  const d = DEFAULT_INSTANT_SETTINGS;
  return {
    dispatchMode: pick(raw[K.dispatchMode], DISPATCH_MODES, d.dispatchMode),
    acceptWindowSeconds: int(raw[K.acceptWindowSeconds], d.acceptWindowSeconds, 30, 900),
    waveSize: int(raw[K.waveSize], d.waveSize, 1, 50),
    maxWaves: int(raw[K.maxWaves], d.maxWaves, 1, 20),
    fallbackToOffers: truthy(raw[K.fallbackToOffers], d.fallbackToOffers),
    radiusKm: int(raw[K.radiusKm], d.radiusKm, 0, 500),
    maxActivePerProvider: int(raw[K.maxActivePerProvider], d.maxActivePerProvider, 1, 10),
    shareContactsAfterAccept: truthy(raw[K.shareContactsAfterAccept], d.shareContactsAfterAccept),
    visitFeePolicy: pick(raw[K.visitFeePolicy], VISIT_FEE_POLICIES, d.visitFeePolicy),
    autoConfirmPaymentHours: int(raw[K.autoConfirmPaymentHours], d.autoConfirmPaymentHours, 1, 720),
    noShowMinutes: int(raw[K.noShowMinutes], d.noShowMinutes, 15, 1440),
    jobCommissionEnabled: truthy(raw[K.jobCommissionEnabled], d.jobCommissionEnabled),
    jobCommissionPercent: percent(raw[K.jobCommissionPercent]),
    jobCommissionBase: pick(raw[K.jobCommissionBase], COMMISSION_BASES, d.jobCommissionBase),
    disputeWindowHours: int(raw[K.disputeWindowHours], d.disputeWindowHours, 0, 720),
    providerDuesLimit: parseDuesLimits(raw[K.providerDuesLimit]),
    jobPayment: pick(raw[K.jobPayment], JOB_PAYMENT_MODES, d.jobPayment),
  };
}

// ── OFFERS code gate ────────────────────────────────────────────────────────

/** The only change to the OFFERS paths: offers/inbox exist for OFFERS jobs and for INSTANT jobs that fell back. */
export function acceptsOffers(job: { mode?: string | null }, assignment?: { state?: string | null } | null): boolean {
  if (!job.mode || job.mode !== 'INSTANT') return true;
  return assignment?.state === 'FELL_BACK';
}

// ── commission + settlement (Decimal, never floats) ─────────────────────────

/** The open commission total is over the country's limit (no limit = never). The limit itself is still allowed. */
export function duesExceeded(openTotal: Prisma.Decimal.Value, limit: number | null | undefined): boolean {
  if (limit == null || !(limit > 0)) return false;
  return new Prisma.Decimal(openTotal).gt(limit);
}

export const settleAfterAt = (paidAt: Date, windowHours: number): Date => new Date(paidAt.getTime() + Math.max(0, windowHours) * 3_600_000);

/** Inside the dispute window: «paid» may still be disputed until `settleAfter`. */
export const disputeOpen = (settleAfter: Date | null | undefined, now: Date): boolean => !!settleAfter && now < settleAfter;

export interface CommissionResult {
  /** What the percent applies to. */
  base: Prisma.Decimal;
  amount: Prisma.Decimal;
  /** gross − amount: what the technician keeps. */
  net: Prisma.Decimal;
}

/**
 * Montra's commission on one confirmed job: `percent` of the base, rounded to
 * the job currency's decimals. LABOUR_AND_VISIT = confirmed − parts (floored at
 * 0, parts are the technician's cost, not his fee); TOTAL = the confirmed
 * amount. A percent ≤ 0 yields 0 (the row is still written for stats).
 */
export function computeCommission(
  input: { confirmed: Prisma.Decimal.Value; partsTotal: Prisma.Decimal.Value | null | undefined; percent: Prisma.Decimal.Value; base: CommissionBase },
  decimals: number,
): CommissionResult {
  const d = Math.max(0, Math.min(3, decimals));
  const confirmed = dec(input.confirmed, d);
  const parts = dec(input.partsTotal ?? 0, d);
  const raw = input.base === 'TOTAL' ? confirmed : confirmed.minus(parts);
  const base = raw.lt(0) ? new Prisma.Decimal(0) : raw;
  const pct = new Prisma.Decimal(input.percent ?? 0);
  const amount = pct.gt(0) ? base.mul(pct.gt(100) ? 100 : pct).div(100).toDecimalPlaces(d, Prisma.Decimal.ROUND_HALF_UP) : new Prisma.Decimal(0);
  return { base, amount, net: confirmed.minus(amount) };
}

/** Wallet idempotency keys of the through-Montra money moves: one job, one payout and one refund, ever. */
export const jobMoneyKeys = {
  payout: (jobId: string) => `job-payout:${jobId}`,
  refund: (jobId: string) => `job-refund:${jobId}`,
};

export interface ThroughMontraSplit {
  /** What the customer paid Montra (the JOB_PAYMENT charge). */
  paid: Prisma.Decimal;
  /** What the job is worth after the admin's decision (paid, or the ADJUST amount). */
  gross: Prisma.Decimal;
  commission: CommissionResult;
  /** paid − gross: goes back to the customer's wallet. */
  refund: Prisma.Decimal;
}

/**
 * Money split of a job paid through Montra. Conservation always holds:
 * paid = provider net + Montra commission + customer refund. `gross` is the
 * amount the job ends up worth (the paid amount, or an ADJUST below it; an
 * amount above what was paid is refused: Montra only holds what it received).
 */
export function throughMontraSplit(
  input: { paid: Prisma.Decimal.Value; gross?: Prisma.Decimal.Value | null; partsTotal: Prisma.Decimal.Value | null | undefined; percent: Prisma.Decimal.Value; base: CommissionBase },
  decimals: number,
): ThroughMontraSplit {
  const d = Math.max(0, Math.min(3, decimals));
  const paid = dec(input.paid, d);
  const gross = input.gross == null ? paid : dec(input.gross, d);
  if (gross.gt(paid)) throw new RangeError('The job cannot be worth more than the customer paid Montra');
  if (gross.lt(0)) throw new RangeError('The job amount cannot be negative');
  const commission = computeCommission({ confirmed: gross, partsTotal: input.partsTotal, percent: input.percent, base: input.base }, d);
  return { paid, gross, commission, refund: paid.minus(gross) };
}

// ── ranking ─────────────────────────────────────────────────────────────────

export interface InstantCandidate {
  providerId: string;
  /** Km to the job; null = unknown (no base point and no region centre). */
  distanceKm: number | null;
  /** providers/provider-policy.weightedRating. */
  weightedRating: number;
  responseRate: number | null;
  /** His ACCEPTED..REPORTED instant jobs right now. */
  activeJobs: number;
  /** Open (unpaid) JOB_COMMISSION invoices in the job's currency. */
  openDues?: number;
}

/**
 * Who may be offered the job and in which order: drops excluded providers
 * (already offered, declined, cancelled on it), providers at their active
 * limit and, with a radius, providers known to be farther away (unknown
 * distance is kept but ranks after every known one). Order: distance,
 * rating, response rate, fewest active jobs, id (deterministic).
 */
export function rankInstantCandidates(
  candidates: InstantCandidate[],
  opts: { radiusKm: number; maxActivePerProvider: number; exclude?: ReadonlySet<string>; duesLimit?: number | null },
): InstantCandidate[] {
  const kept = candidates.filter((c) => {
    if (opts.exclude?.has(c.providerId)) return false;
    if (c.activeJobs >= opts.maxActivePerProvider) return false;
    if (duesExceeded(c.openDues ?? 0, opts.duesLimit)) return false;
    if (opts.radiusKm > 0 && c.distanceKm !== null && c.distanceKm > opts.radiusKm) return false;
    return true;
  });
  return kept.sort((a, b) => {
    const ak = a.distanceKm === null ? 1 : 0;
    const bk = b.distanceKm === null ? 1 : 0;
    if (ak !== bk) return ak - bk;
    if (a.distanceKm !== null && b.distanceKm !== null && a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
    if (a.weightedRating !== b.weightedRating) return b.weightedRating - a.weightedRating;
    const ar = a.responseRate ?? -1;
    const br = b.responseRate ?? -1;
    if (ar !== br) return br - ar;
    if (a.activeJobs !== b.activeJobs) return a.activeJobs - b.activeJobs;
    return a.providerId < b.providerId ? -1 : a.providerId > b.providerId ? 1 : 0;
  });
}

/** The next wave: the first `waveSize` of the ranked list. */
export function nextWave<T>(ranked: T[], waveSize: number): T[] {
  return ranked.slice(0, Math.max(1, waveSize));
}

export const offerExpiresAt = (now: Date, windowSeconds: number): Date => new Date(now.getTime() + windowSeconds * 1000);

export type WaveDecision = 'SEND' | 'FALL_BACK' | 'EXPIRE';

/**
 * What the scheduler does when the current wave lapsed unanswered:
 * `wavesSent` waves went out so far, `remaining` ranked candidates are left.
 */
export function waveDecision(input: { wavesSent: number; remaining: number; maxWaves: number; fallbackToOffers: boolean }): WaveDecision {
  if (input.wavesSent < input.maxWaves && input.remaining > 0) return 'SEND';
  return input.fallbackToOffers ? 'FALL_BACK' : 'EXPIRE';
}

// ── timers ──────────────────────────────────────────────────────────────────

export const autoConfirmAt = (reportedAt: Date, hours: number): Date => new Date(reportedAt.getTime() + hours * 3_600_000);
export const autoConfirmDue = (reportedAt: Date, now: Date, hours: number): boolean => now >= autoConfirmAt(reportedAt, hours);

/** The technician did not arrive in time: the customer may ask for another one. */
export const noShowAt = (acceptedAt: Date, minutes: number): Date => new Date(acceptedAt.getTime() + minutes * 60_000);
export const noShowDue = (acceptedAt: Date, now: Date, minutes: number): boolean => now >= noShowAt(acceptedAt, minutes);

// ── report + payment (Decimal, never floats) ────────────────────────────────

export interface ReportPart {
  name: string;
  qty: number;
  unitPrice: number | string;
}

export interface ReportTotals {
  parts: Array<{ name: string; qty: number; unitPrice: string; lineTotal: string }>;
  partsTotal: Prisma.Decimal;
  labour: Prisma.Decimal;
  visitFee: Prisma.Decimal;
  total: Prisma.Decimal;
  visitFeeWaived: boolean;
}

const dec = (v: Prisma.Decimal.Value | null | undefined, places: number) =>
  new Prisma.Decimal(v ?? 0).toDecimalPlaces(places, Prisma.Decimal.ROUND_HALF_UP);

/**
 * partsTotal = Σ qty × unitPrice; total = partsTotal + labour + visitFee. Each
 * figure is rounded to the job currency's decimals. WAIVED_IF_REPAIRED drops
 * the visit fee when any work was charged (labour or parts > 0).
 */
export function computeReportTotals(
  input: { parts?: ReportPart[]; labour?: Prisma.Decimal.Value | null; visitFee?: Prisma.Decimal.Value | null },
  opts: { decimals: number; visitFeePolicy: VisitFeePolicy },
): ReportTotals {
  const d = Math.max(0, Math.min(3, opts.decimals));
  const parts = (input.parts ?? []).map((p) => {
    const unit = dec(p.unitPrice, d);
    const line = unit.mul(p.qty).toDecimalPlaces(d, Prisma.Decimal.ROUND_HALF_UP);
    return { name: p.name, qty: p.qty, unitPrice: unit.toFixed(d), lineTotal: line.toFixed(d), _line: line };
  });
  const partsTotal = parts.reduce((s, p) => s.plus(p._line), new Prisma.Decimal(0));
  const labour = dec(input.labour, d);
  let visitFee = dec(input.visitFee, d);
  const worked = labour.gt(0) || partsTotal.gt(0);
  const waived = opts.visitFeePolicy === 'WAIVED_IF_REPAIRED' && worked && visitFee.gt(0);
  if (waived) visitFee = new Prisma.Decimal(0);
  return {
    parts: parts.map(({ _line, ...p }) => p),
    partsTotal,
    labour,
    visitFee,
    total: partsTotal.plus(labour).plus(visitFee),
    visitFeeWaived: waived,
  };
}

/** Customer confirms an amount: flagged when it differs from the report by at least one minor unit. */
export function paymentMismatch(reported: Prisma.Decimal.Value, confirmed: Prisma.Decimal.Value, decimals: number): boolean {
  const d = Math.max(0, Math.min(3, decimals));
  return !dec(reported, d).equals(dec(confirmed, d));
}
