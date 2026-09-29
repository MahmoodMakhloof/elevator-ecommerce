import { Prisma } from '@prisma/client';

/**
 * Pure date + money rules for maintenance subscriptions. No Prisma, no clock:
 * every function takes `today` explicitly so the scheduler and the tests
 * agree on exactly one definition of "when".
 *
 * Dates are calendar dates in Cairo, stored as UTC midnight (00:00Z) — a
 * contract that starts "2026-01-31" is `2026-01-31T00:00:00.000Z` whatever the
 * server's timezone.
 */

const D = Prisma.Decimal;
type Dec = Prisma.Decimal;
const DAY_MS = 86_400_000;

/** Days before a period starts that its invoice + visits are generated. */
export const INVOICE_LEAD_DAYS = 7;
/** Days before the contract ends that the renewal reminder goes out. */
export const RENEWAL_REMINDER_DAYS = 14;

/** Today's calendar date in Cairo, as UTC midnight. */
export function cairoToday(now: Date = new Date()): Date {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return new Date(Date.UTC(get('year'), get('month') - 1, get('day')));
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

function daysInMonth(year: number, month0: number): number {
  return new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
}

/**
 * `anchor` plus `n` months, clamping the day to the target month's length and
 * always counting from the anchor (never chaining): Jan 31 + 1 = Feb 28/29,
 * Jan 31 + 2 = Mar 31 — month 3 does not drift to the 28th.
 */
export function addMonthsClamped(anchor: Date, n: number): Date {
  const y = anchor.getUTCFullYear();
  const m = anchor.getUTCMonth() + n;
  const ty = y + Math.floor(m / 12);
  const tm = ((m % 12) + 12) % 12;
  const day = Math.min(anchor.getUTCDate(), daysInMonth(ty, tm));
  return new Date(Date.UTC(ty, tm, day));
}

/** Period `k` (1-based): first day and inclusive last day. */
export function periodBounds(startDate: Date, k: number): { periodStart: Date; periodEnd: Date } {
  const periodStart = addMonthsClamped(startDate, k - 1);
  const periodEnd = addDays(addMonthsClamped(startDate, k), -1);
  return { periodStart, periodEnd };
}

/** Inclusive last covered day of a `months`-long contract. */
export function contractEndDate(startDate: Date, months: number): Date {
  return addDays(addMonthsClamped(startDate, months), -1);
}

const money = (v: Dec) => v.toDecimalPlaces(2, D.ROUND_DOWN);

/**
 * The contract total split into `months` equal instalments, rounded down to
 * the piastre; the last month absorbs the remainder so the instalments always
 * sum to the total exactly.
 */
export function instalments(total: Dec | number | string, months: number): Dec[] {
  if (!Number.isInteger(months) || months < 1) throw new Error('months must be a positive integer');
  const t = new D(total);
  const base = money(t.div(months));
  const out = Array.from({ length: months }, () => base);
  out[months - 1] = t.sub(base.mul(months - 1));
  return out;
}

/** Nominal monthly price shown to the customer. */
export function monthlyPrice(total: Dec | number | string, months: number): Dec {
  return instalments(total, months)[0];
}

export interface PeriodCharge {
  /** This period's share of the contract total. */
  amount: Dec;
  /** Part of `amount` covered by the upfront payment. */
  creditApplied: Dec;
  /** amount − creditApplied: what the customer still transfers. */
  amountDue: Dec;
}

/**
 * The charge for period `k`. The upfront payment (the deposit confirmed on the
 * service request) is a credit consumed month by month in order: a deposit
 * that covers the whole contract leaves every month at 0 due (prepaid), a
 * deposit worth 2.5 months covers months 1–2 and half of month 3.
 */
export function chargeForPeriod(
  total: Dec | number | string,
  upfront: Dec | number | string,
  months: number,
  k: number,
): PeriodCharge {
  if (k < 1 || k > months) throw new Error(`period ${k} is outside a ${months}-month contract`);
  const parts = instalments(total, months);
  const consumedBefore = parts.slice(0, k - 1).reduce((a, b) => a.add(b), new D(0));
  const creditLeft = D.max(new D(0), new D(upfront).sub(consumedBefore));
  const amount = parts[k - 1];
  const creditApplied = D.min(creditLeft, amount);
  return { amount, creditApplied, amountDue: amount.sub(creditApplied) };
}

/**
 * Visit dates for a period, spread evenly: visit i of V lands at the middle of
 * the i-th slice of the period. Admins reschedule freely afterwards.
 */
export function visitDatesForPeriod(periodStart: Date, periodEnd: Date, visitsPerMonth: number): Date[] {
  const v = Math.max(1, Math.floor(visitsPerMonth));
  const lengthDays = Math.round((periodEnd.getTime() - periodStart.getTime()) / DAY_MS) + 1;
  return Array.from({ length: v }, (_, i) => addDays(periodStart, Math.floor(((i + 0.5) * lengthDays) / v)));
}

export interface GenerationInput {
  startDate: Date;
  contractMonths: number;
  nextPeriodIndex: number;
  status: 'ACTIVE' | 'PAUSED' | 'EXPIRED' | 'CANCELLED';
  today: Date;
  leadDays?: number;
}

export interface GenerationPlan {
  /** Periods whose invoice + visits must be created now. */
  generate: number[];
  /** Periods that started while the contract was paused — never billed. */
  skip: number[];
  /** The subscription's new `nextPeriodIndex`. */
  nextPeriodIndex: number;
}

/**
 * Which periods the daily job handles today. An ACTIVE contract generates each
 * period `leadDays` before it starts (catching up if the job missed days); a
 * PAUSED one skips periods that have already started and waits on the rest.
 * Re-running with the returned `nextPeriodIndex` is a no-op, which is what
 * makes the job idempotent.
 */
export function planGeneration(input: GenerationInput): GenerationPlan {
  const lead = input.leadDays ?? INVOICE_LEAD_DAYS;
  const generate: number[] = [];
  const skip: number[] = [];
  let k = input.nextPeriodIndex;
  if (input.status !== 'ACTIVE' && input.status !== 'PAUSED') {
    return { generate, skip, nextPeriodIndex: k };
  }
  while (k <= input.contractMonths) {
    const { periodStart } = periodBounds(input.startDate, k);
    if (input.status === 'ACTIVE') {
      if (addDays(periodStart, -lead).getTime() > input.today.getTime()) break;
      generate.push(k);
    } else {
      if (periodStart.getTime() > input.today.getTime()) break;
      skip.push(k);
    }
    k++;
  }
  return { generate, skip, nextPeriodIndex: k };
}

/** A contract expires the day after its last covered day. */
export function shouldExpire(endDate: Date, today: Date): boolean {
  return today.getTime() > endDate.getTime();
}

/** Once, from `RENEWAL_REMINDER_DAYS` before the end, while the contract is still running. */
export function shouldSendRenewalReminder(input: {
  endDate: Date;
  today: Date;
  status: string;
  renewalReminderSentAt: Date | null;
}): boolean {
  if (input.renewalReminderSentAt) return false;
  if (input.status !== 'ACTIVE' && input.status !== 'PAUSED') return false;
  if (shouldExpire(input.endDate, input.today)) return false;
  return input.today.getTime() >= addDays(input.endDate, -RENEWAL_REMINDER_DAYS).getTime();
}
