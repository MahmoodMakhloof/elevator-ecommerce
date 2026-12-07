import { BadRequestException, ConflictException } from '@nestjs/common';
import { t } from '../i18n/i18n';

/**
 * Customer-side cabin order rules (pure, unit-tested in cabin-cancel-policy.spec.ts):
 * - the customer may cancel until a factory accepts the order;
 * - not while a deposit receipt is under review (finance decides first);
 * - the remaining 60% (total − deposit) is paid in cash to the factory on delivery.
 */

export type CabinCancelProblem = 'CLOSED' | 'ACCEPTED' | 'RECEIPT_UNDER_REVIEW';

export interface CabinCancelFacts {
  status: string;
  depositStatus: string;
  manufacturerId: string | null;
  assignmentState?: string | null;
}

export function customerCancelProblem(o: CabinCancelFacts): CabinCancelProblem | null {
  if (o.status !== 'PENDING') return o.status === 'CANCELLED' || o.status === 'DELIVERED' ? 'CLOSED' : 'ACCEPTED';
  if (o.manufacturerId || o.assignmentState === 'ASSIGNED') return 'ACCEPTED';
  if (o.depositStatus === 'RECEIPT_SUBMITTED') return 'RECEIPT_UNDER_REVIEW';
  return null;
}

export function canCustomerCancel(o: CabinCancelFacts): boolean {
  return customerCancelProblem(o) === null;
}

export function cabinCancelError(problem: CabinCancelProblem, locale = 'ar') {
  if (problem === 'ACCEPTED') {
    return new ConflictException({ statusCode: 409, code: 'CABIN_ALREADY_ACCEPTED', message: t(locale, 'cabin.err.cancelAccepted') });
  }
  if (problem === 'RECEIPT_UNDER_REVIEW') {
    return new ConflictException({ statusCode: 409, code: 'CABIN_RECEIPT_UNDER_REVIEW', message: t(locale, 'cabin.err.cancelReceipt') });
  }
  return new BadRequestException({ statusCode: 400, code: 'CABIN_NOT_CANCELLABLE', message: t(locale, 'cabin.err.cancelClosed') });
}

/** What is left after the deposit: paid in cash to the factory on delivery (never through Montra). */
export function cabinRemainingAmount(o: { total?: unknown; depositAmount?: unknown }): number | null {
  const num = (v: unknown) => (v === undefined || v === null ? NaN : Number(typeof v === 'object' ? String(v) : v));
  const total = num(o.total);
  if (!Number.isFinite(total)) return null;
  const deposit = num(o.depositAmount);
  const rest = total - (Number.isFinite(deposit) ? deposit : 0);
  return Math.max(0, Math.round(rest * 100) / 100);
}
