/**
 * Sub-order rules for the trader (mirrors frontend-trader/lib/orders.ts and
 * backend sub-orders.service transitions): what tab a status lives in, the
 * one next step the trader can take, and the progress steps.
 */

import type { traderApi } from '@montra/core';
import type { StepState } from '../shared/Steps';
import { matchesQuery } from '../shared/format';

type SubOrder = traderApi.TraderSubOrder;

export const ORDER_TABS = ['needsShipping', 'onTheWay', 'delivered', 'deliveryIssues', 'cancelled', 'all'] as const;
export type OrderTab = (typeof ORDER_TABS)[number];

const TAB_STATUSES: Record<Exclude<OrderTab, 'all'>, string[]> = {
  needsShipping: ['ASSIGNED', 'ACCEPTED', 'RE_SCHEDULED'],
  onTheWay: ['SHIPPED'],
  delivered: ['DELIVERED', 'CASH_RECEIVED'],
  deliveryIssues: ['DELIVERY_FAILED'],
  cancelled: ['CANCELLED', 'REJECTED'],
};

export function tabOf(status: string): OrderTab {
  for (const tab of ORDER_TABS) {
    if (tab !== 'all' && TAB_STATUSES[tab].includes(status)) return tab;
  }
  return 'all';
}

export function countByTab(orders: Array<Pick<SubOrder, 'status'>>): Record<OrderTab, number> {
  const counts = Object.fromEntries(ORDER_TABS.map((k) => [k, 0])) as Record<OrderTab, number>;
  for (const o of orders) {
    counts.all += 1;
    const tab = tabOf(o.status);
    if (tab !== 'all') counts[tab] += 1;
  }
  return counts;
}

export function filterOrders(orders: SubOrder[], tab: OrderTab, query: string): SubOrder[] {
  return orders.filter(
    (o) => (tab === 'all' || tabOf(o.status) === tab) && matchesQuery(query, o.order?.orderNumber, o.order?.user?.name),
  );
}

export type PrimaryAction = 'ship' | 'deliver' | null;

/** ASSIGNED/ACCEPTED/RE_SCHEDULED → ship (with size); SHIPPED → deliver or report failure. */
export function primaryAction(status: string): PrimaryAction {
  if (status === 'ASSIGNED' || status === 'ACCEPTED' || status === 'RE_SCHEDULED') return 'ship';
  if (status === 'SHIPPED') return 'deliver';
  return null;
}

/** Shipment size can be corrected until delivery. */
export function canRepickSize(status: string): boolean {
  return status === 'SHIPPED' || status === 'DELIVERY_FAILED';
}

/** Assigned more than `hours` ago and still not shipped. */
export function isShippingOverdue(o: Pick<SubOrder, 'status' | 'assignedAt' | 'createdAt'>, now = Date.now(), hours = 24): boolean {
  if (primaryAction(o.status) !== 'ship') return false;
  const since = new Date(o.assignedAt ?? o.createdAt).getTime();
  return Number.isFinite(since) && now - since > hours * 3_600_000;
}

export function progressSteps(status: string): [StepState, StepState, StepState] {
  switch (status) {
    case 'SHIPPED':
      return ['done', 'current', 'upcoming'];
    case 'DELIVERED':
    case 'CASH_RECEIVED':
      return ['done', 'done', 'done'];
    case 'DELIVERY_FAILED':
    case 'RE_SCHEDULED':
      return ['done', 'done', 'failed'];
    case 'CANCELLED':
    case 'REJECTED':
      return ['failed', 'upcoming', 'upcoming'];
    default:
      return ['current', 'upcoming', 'upcoming'];
  }
}

/** Guidance key under trader.orders.guidance for the status. */
export function guidanceKey(o: Pick<SubOrder, 'status' | 'assignedAt' | 'createdAt'>): string | null {
  switch (o.status) {
    case 'ASSIGNED':
    case 'ACCEPTED':
      return isShippingOverdue(o) ? 'shipLate' : 'ship';
    case 'RE_SCHEDULED':
      return 'shipRescheduled';
    case 'SHIPPED':
      return 'deliver';
    case 'DELIVERY_FAILED':
      return 'waitingPlatform';
    case 'DELIVERED':
    case 'CASH_RECEIVED':
      return 'delivered';
    case 'CANCELLED':
      return 'cancelled';
    case 'REJECTED':
      return 'rejected';
    default:
      return null;
  }
}

/** deliveryFailureReason is a JSON object, a JSON string or a free-text legacy string. */
export function parseFailure(value: unknown): traderApi.DeliveryFailureDetails | null {
  if (!value) return null;
  if (typeof value === 'string') {
    const s = value.trim();
    if (!s) return null;
    if (s.startsWith('{')) {
      try {
        return parseFailure(JSON.parse(s));
      } catch {
        // not JSON: fall through to plain text
      }
    }
    return { reason: s };
  }
  if (typeof value === 'object') {
    const v = value as Record<string, unknown>;
    if (typeof v.reason !== 'string' || !v.reason) return null;
    return { reason: v.reason, notes: typeof v.notes === 'string' ? v.notes : null };
  }
  return null;
}
