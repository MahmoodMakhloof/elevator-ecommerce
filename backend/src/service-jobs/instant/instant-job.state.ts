import { ConflictException } from '@nestjs/common';

/**
 * Lifecycle of an INSTANT («فني فوري», Uber-like) service job, as an allow-list
 * in the same style as service-requests/service-request.state.ts: anything not
 * listed is refused, so a new state can never quietly become reachable.
 *
 *   DISPATCHING ─accept→ ACCEPTED ─en-route→ EN_ROUTE ─confirm-arrival→ ARRIVED ─report→ REPORTED ─confirm-payment→ PAID
 *        │ waves exhausted: FELL_BACK (fallback on) | EXPIRED (fallback off)
 *        │ customer/admin cancel: CANCELLED
 *   ACCEPTED/EN_ROUTE ─technician cancels→ DISPATCHING (excluded, next wave at once)
 *   REPORTED|PAID ─dispute→ DISPUTED ; PAID ─settle→ SETTLED   (money PR: states exist, endpoints do not yet)
 */
export const INSTANT_STATES = [
  'DISPATCHING',
  'ACCEPTED',
  'EN_ROUTE',
  'ARRIVED',
  'REPORTED',
  'PAID',
  'FELL_BACK',
  'EXPIRED',
  'CANCELLED',
  'DISPUTED',
  'SETTLED',
] as const;
export type InstantState = (typeof INSTANT_STATES)[number];

export type InstantAction =
  | 'ACCEPT'
  | 'EN_ROUTE'
  | 'CONFIRM_ARRIVAL'
  | 'PROVIDER_CANCEL'
  | 'CANCEL'
  | 'ADMIN_CANCEL'
  | 'REASSIGN'
  | 'REPORT'
  | 'CONFIRM_PAYMENT'
  | 'DISPUTE'
  | 'SETTLE'
  | 'FALL_BACK'
  | 'EXPIRE'
  | 'ADMIN_RESOLVE';

export const ALLOWED_FROM: Record<InstantAction, InstantState[]> = {
  ACCEPT: ['DISPATCHING'],
  EN_ROUTE: ['ACCEPTED'],
  CONFIRM_ARRIVAL: ['ACCEPTED', 'EN_ROUTE'],
  // Before arrival only; after it the work happened ("no work" = a report with the visit fee).
  PROVIDER_CANCEL: ['ACCEPTED', 'EN_ROUTE'],
  CANCEL: ['DISPATCHING', 'ACCEPTED', 'EN_ROUTE'],
  // Admin may also stop a job after arrival / report, or a disputed one.
  ADMIN_CANCEL: ['DISPATCHING', 'ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'REPORTED', 'DISPUTED'],
  // Customer after the no-show window, or admin: the technician is dropped and the job goes back out.
  REASSIGN: ['ACCEPTED', 'EN_ROUTE'],
  // A report is also a revision while REPORTED.
  REPORT: ['ARRIVED', 'REPORTED'],
  CONFIRM_PAYMENT: ['REPORTED'],
  DISPUTE: ['REPORTED', 'PAID'],
  SETTLE: ['PAID'],
  FALL_BACK: ['DISPATCHING'],
  EXPIRE: ['DISPATCHING'],
  ADMIN_RESOLVE: ['DISPUTED'],
};

const TARGET: Record<InstantAction, InstantState> = {
  ACCEPT: 'ACCEPTED',
  EN_ROUTE: 'EN_ROUTE',
  CONFIRM_ARRIVAL: 'ARRIVED',
  PROVIDER_CANCEL: 'DISPATCHING',
  CANCEL: 'CANCELLED',
  ADMIN_CANCEL: 'CANCELLED',
  REASSIGN: 'DISPATCHING',
  REPORT: 'REPORTED',
  CONFIRM_PAYMENT: 'PAID',
  DISPUTE: 'DISPUTED',
  SETTLE: 'SETTLED',
  FALL_BACK: 'FELL_BACK',
  EXPIRE: 'EXPIRED',
  ADMIN_RESOLVE: 'PAID',
};

/** Where an action leads; null when it is not allowed from `from`. */
export function nextState(from: string, action: InstantAction): InstantState | null {
  return (ALLOWED_FROM[action] as string[]).includes(from) ? TARGET[action] : null;
}

/** The state an action leads to, or 409 INSTANT_ILLEGAL_STATE. */
export function assertTransition(from: string, action: InstantAction): InstantState {
  const to = nextState(from, action);
  if (!to) {
    throw new ConflictException({
      statusCode: 409,
      code: 'INSTANT_ILLEGAL_STATE',
      message: `Action ${action} is not allowed while the job is ${from}`,
      state: from,
      action,
    });
  }
  return to;
}

/** No transition leaves these (the customer's job screen stops polling). */
export const TERMINAL_STATES: ReadonlySet<string> = new Set(['FELL_BACK', 'EXPIRED', 'CANCELLED', 'SETTLED']);
/** A technician holds the job (counts toward his active limit). */
export const ACTIVE_STATES: readonly InstantState[] = ['ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'REPORTED'];

/** The customer's view: PAID is "completed"; SETTLED is provider/admin bookkeeping. */
export function customerStage(state: string): string {
  return state === 'SETTLED' ? 'PAID' : state;
}
