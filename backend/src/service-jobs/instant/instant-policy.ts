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
  };
}

// ── OFFERS code gate ────────────────────────────────────────────────────────

/** The only change to the OFFERS paths: offers/inbox exist for OFFERS jobs and for INSTANT jobs that fell back. */
export function acceptsOffers(job: { mode?: string | null }, assignment?: { state?: string | null } | null): boolean {
  if (!job.mode || job.mode !== 'INSTANT') return true;
  return assignment?.state === 'FELL_BACK';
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
  opts: { radiusKm: number; maxActivePerProvider: number; exclude?: ReadonlySet<string> },
): InstantCandidate[] {
  const kept = candidates.filter((c) => {
    if (opts.exclude?.has(c.providerId)) return false;
    if (c.activeJobs >= opts.maxActivePerProvider) return false;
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
