/**
 * Supplier return rules (mirror TRADER transitions in backend returns.service
 * and frontend-trader/lib/returns.ts): the supplier reviews, approves or
 * rejects, and confirms receipt; completing moves money, so only the platform
 * does it.
 */

import type { traderApi } from '@montra/core';
import { toAmount } from '../shared/format';

export const RETURN_BUCKETS = ['needsReply', 'awaitingReceipt', 'awaitingPlatform', 'closed'] as const;
export type ReturnBucket = (typeof RETURN_BUCKETS)[number];

const BUCKET_STATUSES: Record<ReturnBucket, traderApi.ReturnStatus[]> = {
  needsReply: ['REQUESTED', 'UNDER_REVIEW'],
  awaitingReceipt: ['APPROVED'],
  awaitingPlatform: ['PROCESSING'],
  closed: ['COMPLETED', 'REJECTED', 'CANCELLED'],
};

export function bucketOf(status: string): ReturnBucket {
  for (const b of RETURN_BUCKETS) if ((BUCKET_STATUSES[b] as string[]).includes(status)) return b;
  return 'closed';
}

export type ReturnFilter = ReturnBucket | 'all';

/** The `status` filter the server gets for a bucket (undefined = all). */
export function bucketStatuses(filter: ReturnFilter): traderApi.ReturnStatus[] | undefined {
  return filter === 'all' ? undefined : BUCKET_STATUSES[filter];
}

/** Bucket totals from the server's per-status counts (null until the first answer). */
export function bucketCounts(counts: Record<string, number> | null): Record<ReturnFilter, number> | null {
  if (!counts) return null;
  const out = { all: counts.all ?? 0, needsReply: 0, awaitingReceipt: 0, awaitingPlatform: 0, closed: 0 };
  for (const b of RETURN_BUCKETS) out[b] = BUCKET_STATUSES[b].reduce((n, s) => n + (counts[s] ?? 0), 0);
  return out;
}

const ACTIONS: Record<string, traderApi.TraderReturnAction[]> = {
  REQUESTED: ['APPROVED', 'REJECTED', 'UNDER_REVIEW'],
  UNDER_REVIEW: ['APPROVED', 'REJECTED'],
  APPROVED: ['PROCESSING'],
};

export function returnActions(status: string): traderApi.TraderReturnAction[] {
  return ACTIONS[status] ?? [];
}

/** Unit price × RETURNED quantity (the order line subtotal is for the ordered quantity). */
export function lineValue(line: traderApi.TraderReturnItem): number | null {
  const unit = line.orderItem?.supplierPrice;
  if (unit === null || unit === undefined || unit === '') return null;
  return toAmount(unit) * line.quantity;
}

/** Sum of known line values; null when no line has a price. */
export function returnValue(r: traderApi.TraderReturn): number | null {
  const values = (r.returnItems ?? []).map(lineValue).filter((v): v is number => v !== null);
  return values.length ? values.reduce((a, b) => a + b, 0) : null;
}

export function piecesCount(r: traderApi.TraderReturn): number {
  return (r.returnItems ?? []).reduce((n, i) => n + (i.quantity || 0), 0);
}

/** Hint key under trader.returns.hints for the status. */
export function hintKey(r: Pick<traderApi.TraderReturn, 'status' | 'returnType'>): string {
  if (r.status === 'COMPLETED') return r.returnType === 'REFUND_ONLY' ? 'COMPLETED_REFUND' : 'COMPLETED_EXCHANGE';
  return r.status;
}
