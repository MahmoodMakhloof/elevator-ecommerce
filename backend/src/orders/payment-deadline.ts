/**
 * Payment deadline of an order waiting for the customer's transfer (store
 * orders: `order_deposit_hold_hours`; cabin orders: `cabin.depositHoldHours`).
 *
 * The order is cancelled by the expiry cron `holdHours` after it was placed if
 * the money never arrived (no receipt uploaded). Before that the customer is
 * reminded twice: 24 h and 3 h before the deadline. Pure: unit-tested in
 * payment-deadline.spec.ts.
 */

export interface AwaitingPayment {
  status: string;
  depositStatus: string | null;
  createdAt: Date;
}

/** Reminder stages, hours before the deadline (largest first). */
export const PAYMENT_REMINDER_HOURS = [24, 3] as const;
export type PaymentReminderStage = (typeof PAYMENT_REMINDER_HOURS)[number];

/** Still waiting for the transfer: PENDING order whose hold has no receipt yet. */
export function awaitingTransfer(o: Pick<AwaitingPayment, 'status' | 'depositStatus'>): boolean {
  return o.status === 'PENDING' && o.depositStatus === 'PENDING';
}

/**
 * When the order is cancelled if the transfer does not arrive; null when the
 * order is not waiting for one, or the hold window is disabled (0).
 */
export function paymentDueAt(o: AwaitingPayment, holdHours: number | null | undefined): Date | null {
  if (!awaitingTransfer(o)) return null;
  if (!holdHours || !Number.isFinite(holdHours) || holdHours <= 0) return null;
  const created = o.createdAt instanceof Date ? o.createdAt : new Date(o.createdAt);
  if (Number.isNaN(created.getTime())) return null;
  return new Date(created.getTime() + holdHours * 3_600_000);
}

export interface ReminderState {
  reminded24At: Date | null;
  reminded3At: Date | null;
}

/**
 * The reminder to send now, or null. Only the latest stage that is due is sent
 * (an order placed with less than 24 h of window gets the 3 h one only; a
 * sweep that ran late skips a 24 h reminder that would arrive with 3 h left).
 * Never after the deadline, never twice.
 */
export function reminderDue(dueAt: Date | null, state: ReminderState, now: Date): PaymentReminderStage | null {
  if (!dueAt) return null;
  const left = dueAt.getTime() - now.getTime();
  if (left <= 0) return null;
  if (left <= 3 * 3_600_000) return state.reminded3At ? null : 3;
  if (left <= 24 * 3_600_000) return state.reminded24At ? null : 24;
  return null;
}

/** Whole hours left (rounded up, at least 1) for the reminder text. */
export function hoursLeft(dueAt: Date, now: Date): number {
  return Math.max(1, Math.ceil((dueAt.getTime() - now.getTime()) / 3_600_000));
}
