/**
 * Maintenance contracts (عقود الصيانة) between a provider and a customer — the
 * recurring elevator market. Pure rules (no Nest/Prisma) so they are unit-tested
 * and explainable: limits, the visit schedule, status transitions, cancel rules,
 * renewal window and the billing flag. See docs/SERVICES.md "Maintenance contracts".
 *
 * Money stays off-platform for now: the agreed monthly price is recorded only.
 * `billing` is stored per contract (OFF_PLATFORM today; IN_APP once the admin
 * switch `providers.contractBilling` is ON and the payment flow exists).
 */

export const DAY_MS = 86_400_000;

export const CONTRACT_LIMITS = {
  elevatorsMin: 1,
  elevatorsMax: 200,
  visitsPerMonthMin: 1,
  visitsPerMonthMax: 8,
  monthsMin: 1,
  monthsMax: 36,
  /** The start date may be at most this far ahead (or 31 days back: a contract already running). */
  startMaxDaysAhead: 180,
  startMaxDaysBack: 31,
  /** A proposal nobody answered expires. */
  proposalTtlDays: 14,
  /** A logged visit the customer did not answer is confirmed automatically (marked AUTO). */
  autoConfirmDays: 7,
  /** A scheduled visit not logged this long after its due date is MISSED. */
  missedAfterDays: 10,
  /** A visit may be logged at most this many days before its due date. */
  logEarlyDays: 15,
  /** Renewal reminder to both sides this many days before the end. */
  renewalNoticeDays: 30,
  /** "Visit tomorrow" reminder this long before the due date. */
  reminderBeforeMs: DAY_MS,
  /** Issues one visit may report. */
  issuesMax: 10,
  photosMax: 10,
} as const;

export const CONTRACT_STATUSES = ['PROPOSED', 'ACTIVE', 'DECLINED', 'WITHDRAWN', 'EXPIRED', 'CANCELLED', 'COMPLETED'] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];

export const VISIT_STATUSES = ['SCHEDULED', 'LOGGED', 'CONFIRMED', 'DISPUTED', 'MISSED', 'CANCELLED'] as const;
export type VisitStatus = (typeof VISIT_STATUSES)[number];

export const CONTRACT_BILLING = ['OFF_PLATFORM', 'IN_APP'] as const;
export type ContractBilling = (typeof CONTRACT_BILLING)[number];

export type ContractActor = 'CUSTOMER' | 'PROVIDER' | 'SYSTEM' | 'ADMIN';
export type ContractAction = 'ACCEPT' | 'DECLINE' | 'WITHDRAW' | 'EXPIRE' | 'CANCEL' | 'COMPLETE';

const CONTRACT_MOVES: Record<ContractAction, { from: ContractStatus[]; to: ContractStatus; by: ContractActor[] }> = {
  ACCEPT: { from: ['PROPOSED'], to: 'ACTIVE', by: ['CUSTOMER'] },
  DECLINE: { from: ['PROPOSED'], to: 'DECLINED', by: ['CUSTOMER'] },
  WITHDRAW: { from: ['PROPOSED'], to: 'WITHDRAWN', by: ['PROVIDER'] },
  EXPIRE: { from: ['PROPOSED'], to: 'EXPIRED', by: ['SYSTEM'] },
  CANCEL: { from: ['ACTIVE'], to: 'CANCELLED', by: ['CUSTOMER', 'PROVIDER', 'ADMIN'] },
  COMPLETE: { from: ['ACTIVE'], to: 'COMPLETED', by: ['SYSTEM'] },
};

/** Next status, or null when the actor may not do that now. */
export function contractTransition(from: ContractStatus, action: ContractAction, actor: ContractActor): ContractStatus | null {
  const m = CONTRACT_MOVES[action];
  if (!m || !m.from.includes(from) || !m.by.includes(actor)) return null;
  return m.to;
}

export type VisitAction = 'LOG' | 'CONFIRM' | 'DISPUTE' | 'AUTO_CONFIRM' | 'MISS' | 'CANCEL';

const VISIT_MOVES: Record<VisitAction, { from: VisitStatus[]; to: VisitStatus }> = {
  // A missed or disputed visit can still be (re-)logged by the provider.
  LOG: { from: ['SCHEDULED', 'MISSED', 'DISPUTED', 'LOGGED'], to: 'LOGGED' },
  CONFIRM: { from: ['LOGGED'], to: 'CONFIRMED' },
  DISPUTE: { from: ['LOGGED'], to: 'DISPUTED' },
  AUTO_CONFIRM: { from: ['LOGGED'], to: 'CONFIRMED' },
  MISS: { from: ['SCHEDULED'], to: 'MISSED' },
  CANCEL: { from: ['SCHEDULED'], to: 'CANCELLED' },
};

export function visitTransition(from: VisitStatus, action: VisitAction): VisitStatus | null {
  const m = VISIT_MOVES[action];
  return m && m.from.includes(from) ? m.to : null;
}

// ── dates and schedule ──────────────────────────────────────────────────────

/** Adds calendar months in UTC, clamping the day (31 Jan + 1 month = 28/29 Feb). */
export function addMonthsUTC(d: Date, months: number): Date {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + months;
  const target = new Date(Date.UTC(y, m, 1, d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds()));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d.getUTCDate(), lastDay));
  return target;
}

/** Start of the day (UTC). */
export function dayStart(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/** The contract ends (exclusive) `months` after its start. */
export function contractEndDate(start: Date, months: number): Date {
  return addMonthsUTC(dayStart(start), months);
}

/**
 * Visit due dates: `visitsPerMonth` per contract month, spread evenly inside
 * each month (2/month on a 30-day month → day 0 and day 15). seq starts at 1.
 */
export function buildVisitSchedule(start: Date, months: number, visitsPerMonth: number): Array<{ seq: number; dueDate: Date }> {
  const out: Array<{ seq: number; dueDate: Date }> = [];
  const s = dayStart(start);
  let seq = 1;
  for (let m = 0; m < months; m++) {
    const from = addMonthsUTC(s, m);
    const to = addMonthsUTC(s, m + 1);
    const days = Math.round((to.getTime() - from.getTime()) / DAY_MS);
    for (let i = 0; i < visitsPerMonth; i++) {
      out.push({ seq: seq++, dueDate: new Date(from.getTime() + Math.floor((i * days) / visitsPerMonth) * DAY_MS) });
    }
  }
  return out;
}

// ── validation ──────────────────────────────────────────────────────────────

export interface ContractTermsInput {
  elevatorsCount: number;
  monthlyPrice: number;
  visitsPerMonth: number;
  months: number;
  startDate: Date;
}

export type ContractProblem = 'ELEVATORS' | 'PRICE' | 'VISITS' | 'MONTHS' | 'START_DATE';

/** First problem with proposed terms, or null. */
export function contractTermsProblem(t: ContractTermsInput, now: Date): ContractProblem | null {
  const L = CONTRACT_LIMITS;
  if (!Number.isInteger(t.elevatorsCount) || t.elevatorsCount < L.elevatorsMin || t.elevatorsCount > L.elevatorsMax) return 'ELEVATORS';
  if (!Number.isFinite(t.monthlyPrice) || t.monthlyPrice < 0 || t.monthlyPrice > 100_000_000) return 'PRICE';
  if (!Number.isInteger(t.visitsPerMonth) || t.visitsPerMonth < L.visitsPerMonthMin || t.visitsPerMonth > L.visitsPerMonthMax) return 'VISITS';
  if (!Number.isInteger(t.months) || t.months < L.monthsMin || t.months > L.monthsMax) return 'MONTHS';
  const start = t.startDate instanceof Date ? t.startDate.getTime() : NaN;
  if (!Number.isFinite(start)) return 'START_DATE';
  const today = dayStart(now).getTime();
  if (start < today - L.startMaxDaysBack * DAY_MS || start > today + L.startMaxDaysAhead * DAY_MS) return 'START_DATE';
  return null;
}

export interface VisitIssueInput {
  title?: unknown;
  description?: unknown;
  /** The customer needs a part: a part-request draft is prepared for them. */
  needsPart?: unknown;
}

export interface VisitIssue {
  title: string;
  description: string | null;
  needsPart: boolean;
  /** Filled when the customer posted the part request from this issue. */
  partRequestId: string | null;
}

/** Keeps valid issues (title 2–200 chars), trims, caps the count. */
export function cleanIssues(input: unknown): VisitIssue[] {
  if (!Array.isArray(input)) return [];
  const out: VisitIssue[] = [];
  for (const raw of input as VisitIssueInput[]) {
    if (!raw || typeof raw !== 'object') continue;
    const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 200) : '';
    if (title.length < 2) continue;
    const description = typeof raw.description === 'string' && raw.description.trim() ? raw.description.trim().slice(0, 1000) : null;
    out.push({ title, description, needsPart: raw.needsPart === true, partRequestId: null });
    if (out.length >= CONTRACT_LIMITS.issuesMax) break;
  }
  return out;
}

/** Parses stored issues (JSON column) defensively. */
export function readIssues(raw: unknown): VisitIssue[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x) => x && typeof x === 'object' && typeof (x as VisitIssue).title === 'string')
    .map((x) => {
      const i = x as Partial<VisitIssue>;
      return { title: String(i.title), description: i.description ?? null, needsPart: !!i.needsPart, partRequestId: i.partRequestId ?? null };
    });
}

/**
 * What the customer's "request this part" button pre-fills in the open market
 * (POST /market/requests). Built from the issue + the contract place.
 */
export function partRequestDraft(
  issue: VisitIssue,
  c: { countryCode: string; regionId: string | null; city: string | null; reference: string; brand?: string | null },
) {
  const description = [issue.description, `(${c.reference})`].filter(Boolean).join('\n');
  return {
    title: issue.title,
    description,
    countryCode: c.countryCode,
    ...(c.regionId ? { regionId: c.regionId } : {}),
    ...(c.city ? { city: c.city } : {}),
    ...(c.brand ? { brand: c.brand } : {}),
  };
}

/** The countries Montra serves run up to four hours ahead of UTC: their day starts before the server's. */
const DAY_AHEAD_MS = 4 * 60 * 60_000;

/**
 * A visit may be logged once it is due soon (logEarlyDays) and never for a later day. By the day,
 * not the hour: the clients send noon UTC of the chosen date, which is «later today» all morning
 * (visits could not be logged before 1 pm in Cairo).
 */
export function canLogVisit(v: { status: VisitStatus; dueDate: Date }, visitedAt: Date, now: Date): 'OK' | 'STATE' | 'TOO_EARLY' | 'FUTURE_DATE' {
  if (!visitTransition(v.status, 'LOG')) return 'STATE';
  if (v.dueDate.getTime() - now.getTime() > CONTRACT_LIMITS.logEarlyDays * DAY_MS) return 'TOO_EARLY';
  if (dayStart(visitedAt).getTime() > dayStart(new Date(now.getTime() + DAY_AHEAD_MS)).getTime()) return 'FUTURE_DATE';
  return 'OK';
}

// ── cancel and renewal ──────────────────────────────────────────────────────

export const CANCEL_REASON_MIN = 3;

/**
 * Cancel rules: either side may end an ACTIVE contract with a reason. Future
 * scheduled visits are cancelled; visits already logged stay (the customer can
 * still confirm or dispute them). A PROPOSED contract is withdrawn (provider) or
 * declined (customer), never "cancelled".
 */
export function cancelDecision(input: { status: ContractStatus; actor: ContractActor; reason: string | null | undefined }): 'OK' | 'STATE' | 'REASON' {
  if (!contractTransition(input.status, 'CANCEL', input.actor)) return 'STATE';
  if (!input.reason || input.reason.trim().length < CANCEL_REASON_MIN) return 'REASON';
  return 'OK';
}

/** ACTIVE, ends within renewalNoticeDays, not reminded yet. */
export function renewalDue(c: { status: ContractStatus; endDate: Date; renewalNoticeAt: Date | null }, now: Date): boolean {
  if (c.status !== 'ACTIVE' || c.renewalNoticeAt) return false;
  const left = c.endDate.getTime() - now.getTime();
  return left > 0 && left <= CONTRACT_LIMITS.renewalNoticeDays * DAY_MS;
}

/** The provider may propose a renewal from 60 days before the end until 30 days after it. */
export function canProposeRenewal(c: { status: ContractStatus; endDate: Date }, now: Date): boolean {
  if (!['ACTIVE', 'COMPLETED'].includes(c.status)) return false;
  const diff = c.endDate.getTime() - now.getTime();
  return diff <= 60 * DAY_MS && diff >= -30 * DAY_MS;
}

/** Proposal past its TTL. */
export function proposalExpired(c: { status: ContractStatus; createdAt: Date }, now: Date): boolean {
  return c.status === 'PROPOSED' && now.getTime() - c.createdAt.getTime() > CONTRACT_LIMITS.proposalTtlDays * DAY_MS;
}

// ── summaries ───────────────────────────────────────────────────────────────

export function visitSummary(visits: Array<{ status: VisitStatus; dueDate: Date }>, now: Date) {
  const s = { total: visits.length, scheduled: 0, logged: 0, confirmed: 0, disputed: 0, missed: 0, cancelled: 0, overdue: 0, nextDue: null as Date | null };
  for (const v of visits) {
    if (v.status === 'SCHEDULED') {
      s.scheduled++;
      if (v.dueDate.getTime() < now.getTime()) s.overdue++;
      else if (!s.nextDue || v.dueDate < s.nextDue) s.nextDue = v.dueDate;
    } else if (v.status === 'LOGGED') s.logged++;
    else if (v.status === 'CONFIRMED') s.confirmed++;
    else if (v.status === 'DISPUTED') s.disputed++;
    else if (v.status === 'MISSED') s.missed++;
    else if (v.status === 'CANCELLED') s.cancelled++;
  }
  return s;
}

/** Total agreed value (price × months), rounded to the currency's minor units. */
export function contractValue(monthlyPrice: number, months: number, decimals = 2): number {
  const f = 10 ** Math.max(0, Math.min(3, decimals));
  return Math.round(monthlyPrice * months * f) / f;
}

/** Billing for a new contract: IN_APP only when the admin switch is ON (payment flow: TODO, see docs). */
export function billingFor(contractBillingOn: boolean): ContractBilling {
  return contractBillingOn ? 'IN_APP' : 'OFF_PLATFORM';
}
