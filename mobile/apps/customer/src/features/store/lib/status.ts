/**
 * OWNER: agent "customer-store".
 * Status → badge tone + i18n key, in one place so lists and detail screens
 * word and colour every state the same way.
 */

import type { BadgeTone, storeApi } from '@montra/core';

type OrderStatus = storeApi.OrderStatus;
type SubOrderStatus = storeApi.SubOrderStatus;
type DepositStatus = storeApi.DepositStatus;
type ReturnStatus = storeApi.ReturnStatus;
type TopupStatus = storeApi.WalletTopupStatus;

export function orderTone(s: OrderStatus): BadgeTone {
  switch (s) {
    case 'DELIVERED':
      return 'success';
    case 'CANCELLED':
    case 'DELIVERY_FAILED':
      return 'danger';
    case 'SHIPPED':
      return 'electric';
    case 'CONFIRMED':
    case 'PROCESSING':
      return 'primary';
    default:
      return 'warning';
  }
}

export function subOrderTone(s: SubOrderStatus): BadgeTone {
  switch (s) {
    case 'DELIVERED':
    case 'CASH_RECEIVED':
      return 'success';
    case 'REJECTED':
    case 'CANCELLED':
    case 'DELIVERY_FAILED':
      return 'danger';
    case 'SHIPPED':
      return 'electric';
    case 'PENDING':
    case 'CONFIRMED':
      return 'warning';
    default:
      return 'primary';
  }
}

export function depositTone(s: DepositStatus | undefined): BadgeTone {
  switch (s) {
    case 'CONFIRMED':
    case 'SETTLED':
    case 'WAIVED':
      return 'success';
    case 'RECEIPT_SUBMITTED':
      return 'primary';
    case 'PENDING':
      return 'warning';
    case 'FORFEITED':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function returnTone(s: ReturnStatus): BadgeTone {
  switch (s) {
    case 'COMPLETED':
    case 'APPROVED':
      return 'success';
    case 'REJECTED':
      return 'danger';
    case 'CANCELLED':
      return 'neutral';
    case 'PROCESSING':
    case 'UNDER_REVIEW':
      return 'primary';
    default:
      return 'warning';
  }
}

export function topupTone(s: TopupStatus): BadgeTone {
  switch (s) {
    case 'CONFIRMED':
      return 'success';
    case 'REJECTED':
      return 'danger';
    case 'CANCELLED':
      return 'neutral';
    case 'RECEIPT_SUBMITTED':
      return 'primary';
    default:
      return 'warning';
  }
}

/** Customer may cancel while no supplier is packing (backend cancelOwnOrder). */
export const canCancelOrder = (s: OrderStatus) => s === 'PENDING' || s === 'CONFIRMED';
/** Receipt accepted while the transfer is still owed or under review. */
export const canSubmitReceipt = (o: { status: OrderStatus; depositStatus?: DepositStatus }) =>
  o.status !== 'CANCELLED' && o.status !== 'DELIVERED' && (o.depositStatus === 'PENDING' || o.depositStatus === 'RECEIPT_SUBMITTED');
/** Returns open after delivery (window and payment are checked by the server). */
export const canRequestReturn = (s: OrderStatus) => s === 'DELIVERED';
export const canCancelReturn = (s: ReturnStatus) => s === 'REQUESTED' || s === 'UNDER_REVIEW';
