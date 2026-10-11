import { BadRequestException } from '@nestjs/common';
import { Prisma, ServiceRequestStatus as S } from '@prisma/client';

export type ServiceAction =
  | 'SUBMIT_RECEIPT'
  | 'CONFIRM_PAYMENT'
  | 'REJECT_RECEIPT'
  | 'SCHEDULE'
  | 'RECORD_REPORT'
  | 'PUBLISH_QUOTE'
  | 'ACCEPT_QUOTE'
  | 'DECLINE_QUOTE'
  | 'START_WORK'
  | 'COMPLETE'
  | 'CUSTOMER_CANCEL'
  | 'ADMIN_CANCEL';

/**
 * The whole lifecycle as an allow-list. Anything not listed here is refused,
 * so a new status can't quietly become reachable. Deposit-receipt moves don't
 * change the request status and are guarded in the service instead.
 */
export const ALLOWED_FROM: Record<ServiceAction, S[]> = {
  SUBMIT_RECEIPT: [S.PENDING_PAYMENT, S.RECEIPT_SUBMITTED],
  CONFIRM_PAYMENT: [S.RECEIPT_SUBMITTED],
  REJECT_RECEIPT: [S.RECEIPT_SUBMITTED],
  SCHEDULE: [S.PAID, S.SCHEDULED],
  RECORD_REPORT: [S.SCHEDULED, S.INSPECTED],
  PUBLISH_QUOTE: [S.INSPECTED, S.QUOTED],
  ACCEPT_QUOTE: [S.QUOTED],
  DECLINE_QUOTE: [S.QUOTED],
  START_WORK: [S.ACCEPTED],
  COMPLETE: [S.IN_PROGRESS],
  CUSTOMER_CANCEL: [S.PENDING_PAYMENT, S.RECEIPT_SUBMITTED],
  ADMIN_CANCEL: [
    S.PENDING_PAYMENT,
    S.RECEIPT_SUBMITTED,
    S.PAID,
    S.SCHEDULED,
    S.INSPECTED,
    S.QUOTED,
    S.ACCEPTED,
  ],
};

const TARGET: Record<ServiceAction, S> = {
  SUBMIT_RECEIPT: S.RECEIPT_SUBMITTED,
  CONFIRM_PAYMENT: S.PAID,
  REJECT_RECEIPT: S.PENDING_PAYMENT,
  SCHEDULE: S.SCHEDULED,
  RECORD_REPORT: S.INSPECTED,
  PUBLISH_QUOTE: S.QUOTED,
  ACCEPT_QUOTE: S.ACCEPTED,
  DECLINE_QUOTE: S.DECLINED,
  START_WORK: S.IN_PROGRESS,
  COMPLETE: S.COMPLETED,
  CUSTOMER_CANCEL: S.CANCELLED,
  ADMIN_CANCEL: S.CANCELLED,
};

export function nextStatus(action: ServiceAction, from: S): S {
  if (!ALLOWED_FROM[action].includes(from)) {
    throw new BadRequestException(`Cannot ${action} a service request that is ${from}`);
  }
  return TARGET[action];
}

/** Statuses reached only after finance confirmed the inspection fee. */
const FEE_CONFIRMED: S[] = [S.PAID, S.SCHEDULED, S.INSPECTED, S.QUOTED, S.ACCEPTED, S.IN_PROGRESS];

/**
 * The money a cancellation leaves behind: confirmed amounts the platform holds
 * (the inspection fee once confirmed, the job deposit once confirmed) and
 * receipts still waiting for review.
 */
export function serviceMoneyAtCancel(req: {
  status: S;
  inspectionFee: Prisma.Decimal | number;
  depositStatus?: string | null;
  depositAmount?: Prisma.Decimal | number | null;
}) {
  let held = new Prisma.Decimal(0);
  if (FEE_CONFIRMED.includes(req.status)) held = held.plus(req.inspectionFee ?? 0);
  if (req.depositStatus === 'CONFIRMED') held = held.plus(req.depositAmount ?? 0);
  const pendingReceipts =
    (req.status === S.RECEIPT_SUBMITTED ? 1 : 0) + (req.depositStatus === 'RECEIPT_SUBMITTED' ? 1 : 0);
  return { heldAmount: held, pendingReceipts };
}
