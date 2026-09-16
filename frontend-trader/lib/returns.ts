/**
 * Supplier-side return rules shared by the returns list and detail pages.
 * Pure module (no React, no axios) so it is unit-testable with tsx.
 *
 * Mirrors TRADER_RETURN_TRANSITIONS in backend returns.service.ts: the
 * supplier reviews (approve/reject) and confirms receipt (PROCESSING);
 * completing a return moves money, so only the platform can do it.
 */

import type {
  ReturnStatus,
  TraderReturn,
  TraderReturnAction,
  TraderReturnItem,
} from "./types/returns";

export type ReturnBucket = "needsReply" | "awaitingReceipt" | "awaitingPlatform" | "closed";

export const RETURN_BUCKETS: Record<ReturnBucket, ReturnStatus[]> = {
  needsReply: ["REQUESTED", "UNDER_REVIEW"],
  awaitingReceipt: ["APPROVED"],
  awaitingPlatform: ["PROCESSING"],
  closed: ["COMPLETED", "REJECTED", "CANCELLED"],
};

export const RETURN_BUCKET_ORDER: ReturnBucket[] = [
  "needsReply",
  "awaitingReceipt",
  "awaitingPlatform",
  "closed",
];

export function returnBucket(status: string): ReturnBucket {
  for (const bucket of RETURN_BUCKET_ORDER) {
    if ((RETURN_BUCKETS[bucket] as string[]).includes(status)) return bucket;
  }
  return "closed";
}

/** Counts per bucket — always computed from the FULL list, never a filtered one. */
export function countReturnBuckets(returns: Pick<TraderReturn, "status">[]): Record<ReturnBucket, number> {
  const counts: Record<ReturnBucket, number> = {
    needsReply: 0,
    awaitingReceipt: 0,
    awaitingPlatform: 0,
    closed: 0,
  };
  for (const r of returns) counts[returnBucket(r.status)] += 1;
  return counts;
}

const TRADER_ACTIONS: Record<ReturnStatus, TraderReturnAction[]> = {
  REQUESTED: ["UNDER_REVIEW", "APPROVED", "REJECTED"],
  UNDER_REVIEW: ["APPROVED", "REJECTED"],
  APPROVED: ["PROCESSING"],
  PROCESSING: [],
  REJECTED: [],
  COMPLETED: [],
  CANCELLED: [],
};

/** What the supplier can do with a return in this status. */
export function traderReturnActions(status: string): TraderReturnAction[] {
  return TRADER_ACTIONS[status as ReturnStatus] ?? [];
}

function toAmount(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * Value of one returned line at the supplier's price: unit price × RETURNED
 * quantity. (`supplierSubtotal` on the order line is for the ordered
 * quantity, which overstates partial returns.) Null when the price is unknown.
 */
export function returnLineValue(line: Pick<TraderReturnItem, "quantity" | "orderItem">): number | null {
  const unit = toAmount(line.orderItem?.supplierPrice);
  if (unit === null) return null;
  return unit * (Number(line.quantity) || 0);
}

/** Sum of the returned lines at the supplier's prices; null if no line has a price. */
export function returnValue(r: Pick<TraderReturn, "returnItems">): number | null {
  let total: number | null = null;
  for (const line of r.returnItems ?? []) {
    const v = returnLineValue(line);
    if (v !== null) total = (total ?? 0) + v;
  }
  return total;
}

/** Total units being returned. */
export function returnedUnits(r: Pick<TraderReturn, "returnItems">): number {
  return (r.returnItems ?? []).reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);
}

export type ReturnStepKey = "requested" | "approved" | "received" | "closed";
export const RETURN_STEPS: ReturnStepKey[] = ["requested", "approved", "received", "closed"];

export interface ReturnProgress {
  /** Number of steps fully done (0–4). */
  done: number;
  /** Set when the flow stopped early: index of the step where it stopped. */
  stoppedAt: number | null;
  outcome: "active" | "completed" | "rejected" | "cancelled";
}

/**
 * Stepper position: طلب جديد → موافقة → استلام → قفل المنصة, with a
 * rejected/cancelled branch that stops at the step it was on.
 */
export function returnProgress(
  r: Pick<TraderReturn, "status" | "approvedAt">,
): ReturnProgress {
  switch (r.status) {
    case "REQUESTED":
    case "UNDER_REVIEW":
      return { done: 1, stoppedAt: null, outcome: "active" };
    case "APPROVED":
      return { done: 2, stoppedAt: null, outcome: "active" };
    case "PROCESSING":
      return { done: 3, stoppedAt: null, outcome: "active" };
    case "COMPLETED":
      return { done: 4, stoppedAt: null, outcome: "completed" };
    case "REJECTED":
    case "CANCELLED": {
      const stoppedAt = r.approvedAt ? 2 : 1;
      return {
        done: stoppedAt,
        stoppedAt,
        outcome: r.status === "REJECTED" ? "rejected" : "cancelled",
      };
    }
    default:
      return { done: 0, stoppedAt: null, outcome: "active" };
  }
}

/** Search by order number or return number (case/space-insensitive). */
export function matchesReturnSearch(
  r: Pick<TraderReturn, "returnNumber" | "order">,
  query: string,
): boolean {
  const q = query.trim().toLowerCase().replace(/\s+/g, "");
  if (!q) return true;
  const hay = [r.order?.orderNumber, r.returnNumber]
    .filter(Boolean)
    .map((s) => String(s).toLowerCase());
  return hay.some((s) => s.includes(q));
}
