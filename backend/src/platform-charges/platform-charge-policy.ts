/**
 * «المورّد يدفع لمونترا» — pure rules (no database), unit-tested in
 * platform-charge-policy.spec.ts. The service applies them inside transactions.
 *
 * One charge = one invoice a supplier / provider / seller owes Montra. It is
 * paid by wallet (instant) or by bank transfer + receipt that an admin
 * confirms; confirming grants the entitlement in the same transaction.
 */
import { randomBytes } from 'crypto';
import { contractEndDate } from '../service-jobs/contract-policy';

export const CHARGE_KINDS = ['USED_FEATURED', 'CONTRACT_COMMISSION', 'MARKET_INVOICE', 'JOB_COMMISSION', 'JOB_PAYMENT'] as const;
export type ChargeKind = (typeof CHARGE_KINDS)[number];

export const CHARGE_STATUSES = ['PENDING', 'RECEIPT_SUBMITTED', 'CONFIRMED', 'CANCELLED', 'VOID'] as const;
export type ChargeStatus = (typeof CHARGE_STATUSES)[number];

/** The customer wallet holds this currency only (same rule as every other fee). */
export const CHARGE_WALLET_CURRENCY = 'EGP';

/** Days after settlement that an instant-job commission invoice falls due (advisory: only the dues limit reacts). */
export const JOB_COMMISSION_DUE_DAYS = 14;

/** Days after the contract month starts that the commission invoice falls due (advisory: nothing is blocked). */
export const COMMISSION_DUE_DAYS = 14;

const DAY_MS = 86_400_000;

/** A charge that still waits for money. */
export const OPEN_STATUSES: readonly ChargeStatus[] = ['PENDING', 'RECEIPT_SUBMITTED'];

const NEXT: Record<ChargeStatus, readonly ChargeStatus[]> = {
  PENDING: ['RECEIPT_SUBMITTED', 'CONFIRMED', 'CANCELLED', 'VOID'],
  // A rejected receipt sends the charge back to PENDING (the obligation stays).
  RECEIPT_SUBMITTED: ['RECEIPT_SUBMITTED', 'CONFIRMED', 'PENDING', 'VOID'],
  CONFIRMED: [],
  CANCELLED: [],
  VOID: [],
};

export function canTransition(from: ChargeStatus, to: ChargeStatus): boolean {
  return NEXT[from]?.includes(to) ?? false;
}

/** Only an invoice the payer chose to create can be withdrawn by the payer; a commission bill cannot. */
export function payerMayCancel(kind: string, status: string): boolean {
  return kind === 'USED_FEATURED' && status === 'PENDING';
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newChargeReference(kind: ChargeKind): string {
  const bytes = randomBytes(6);
  const code = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
  const prefix = kind === 'USED_FEATURED' ? 'UF' : kind === 'MARKET_INVOICE' ? 'MV' : kind === 'JOB_COMMISSION' ? 'JC' : kind === 'JOB_PAYMENT' ? 'JP' : 'CC';
  return `${prefix}-${code}`;
}

/** Exactly-once issue keys. */
export const chargeKeys = {
  usedFeatured: (listingId: string, seq: number) => `USED_FEATURED:${listingId}:${seq}`,
  contractCommission: (contractId: string, monthIndex: number) => `CONTRACT_COMMISSION:${contractId}:${monthIndex}`,
  /** One instant job, one commission invoice, ever. */
  jobCommission: (jobId: string) => `JOB_COMMISSION:${jobId}`,
  /** One instant job paid through Montra, one customer payment, ever. */
  jobPayment: (jobId: string) => `JOB_PAYMENT:${jobId}`,
  /** Wallet ledger key: one charge, one debit, ever. */
  wallet: (chargeId: string) => `platform-charge:${chargeId}`,
};

export function roundMoney(value: number, decimals = 2): number {
  const f = 10 ** Math.max(0, Math.min(3, decimals));
  return Math.round((value + Number.EPSILON) * f) / f;
}

/** Montra's commission for one contract month; 0 when the price or the rate is not a positive number. */
export function commissionForMonth(monthlyPrice: number, percent: number, decimals = 2): number {
  if (!(monthlyPrice > 0) || !(percent > 0)) return 0;
  return roundMoney((monthlyPrice * Math.min(100, percent)) / 100, decimals);
}

export interface ContractBillingFacts {
  billing: string;
  status: string;
  startDate: Date;
  months: number;
  acceptedAt: Date | null;
  cancelledAt: Date | null;
}

/** First instant of contract month `i` (0-based): the start date plus `i` calendar months. */
export function contractMonthStart(startDate: Date, i: number): Date {
  return i <= 0 ? new Date(startDate) : contractEndDate(startDate, i);
}

/**
 * Contract months Montra may bill now: the contract is IN_APP and was accepted,
 * the month has started, and it started before any cancellation. PROPOSED,
 * DECLINED, WITHDRAWN and EXPIRED contracts are never billed.
 */
export function dueContractMonths(c: ContractBillingFacts, now: Date): number[] {
  if (c.billing !== 'IN_APP' || !c.acceptedAt) return [];
  if (!['ACTIVE', 'COMPLETED', 'CANCELLED'].includes(c.status)) return [];
  const out: number[] = [];
  for (let i = 0; i < Math.max(0, Math.min(c.months, 120)); i++) {
    const start = contractMonthStart(c.startDate, i);
    if (start.getTime() > now.getTime()) break;
    if (c.cancelledAt && start.getTime() >= c.cancelledAt.getTime()) break;
    out.push(i);
  }
  return out;
}

export function commissionDueAt(startDate: Date, monthIndex: number): Date {
  return new Date(contractMonthStart(startDate, monthIndex).getTime() + COMMISSION_DUE_DAYS * DAY_MS);
}

/** New `featuredUntil` after a confirmed featured charge: it extends a running feature instead of overlapping it. */
export function featuredUntilAfter(current: Date | null, now: Date, days: number): Date {
  const base = current && current.getTime() > now.getTime() ? current : now;
  return new Date(base.getTime() + Math.max(1, days) * DAY_MS);
}

/** True when the charge is past due and still open (advisory flag shown to the payer and admin). */
export function isOverdue(c: { status: string; dueAt: Date | null }, now: Date): boolean {
  return OPEN_STATUSES.includes(c.status as ChargeStatus) && !!c.dueAt && c.dueAt.getTime() < now.getTime();
}
