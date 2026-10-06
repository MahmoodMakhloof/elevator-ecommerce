/**
 * "تحتاج إجراء" panel on the dashboard home: the queues an admin has to work
 * through, each with a live count. The page fetches every count in parallel
 * with Promise.allSettled (in NEEDS_ACTION_SOURCES order) so one failing
 * endpoint only hides its own row instead of blanking the panel.
 */

export type NeedsActionKey =
  | "pendingReview"
  | "itemRequests"
  | "returns"
  | "orderDeposits"
  | "cabinDeposits"
  | "supportTickets"
  | "serviceRequests";

export interface NeedsActionSource {
  key: NeedsActionKey;
  label: string;
  href: string;
}

export interface NeedsActionRow extends NeedsActionSource {
  count: number;
}

/** Fixed order of the panel; the page's fetches must follow it index by index. */
export const NEEDS_ACTION_SOURCES: readonly NeedsActionSource[] = [
  { key: "pendingReview", label: "مراجعة أسعار معلّقة", href: "/dashboard/listings/pending-review" },
  { key: "itemRequests", label: "طلبات إضافة أصناف", href: "/dashboard/item-requests" },
  { key: "returns", label: "مرتجعات جديدة", href: "/dashboard/returns" },
  { key: "orderDeposits", label: "عربون طلبات بانتظار التأكيد", href: "/dashboard/order-deposits" },
  { key: "cabinDeposits", label: "إيصالات عربون كبائن", href: "/dashboard/cabin-orders/deposits" },
  { key: "supportTickets", label: "تذاكر دعم مفتوحة", href: "/dashboard/support" },
  { key: "serviceRequests", label: "طلبات خدمة تحتاج إجراء", href: "/dashboard/service-requests" },
];

/**
 * One row per fulfilled result, in source order. Rejected results (and
 * anything that is not a finite, non-negative number) are dropped; a zero
 * count is kept so the admin sees the queue is clear.
 */
export function buildNeedsAction(results: PromiseSettledResult<number>[]): NeedsActionRow[] {
  const rows: NeedsActionRow[] = [];
  NEEDS_ACTION_SOURCES.forEach((source, i) => {
    const result = results[i];
    if (!result || result.status !== "fulfilled") return;
    const count = result.value;
    if (typeof count !== "number" || !Number.isFinite(count) || count < 0) return;
    rows.push({ ...source, count });
  });
  return rows;
}

function listOf(response: unknown): unknown[] {
  if (Array.isArray(response)) return response;
  if (response && typeof response === "object" && Array.isArray((response as { data?: unknown }).data)) {
    return (response as { data: unknown[] }).data;
  }
  throw new Error("unexpected list response");
}

/**
 * Count from a list endpoint: a plain array, `{ data: [] }`, a paginated
 * `{ total }` or `{ count }`. Throws on an unknown shape so the row is
 * dropped (via allSettled) instead of showing a wrong zero.
 */
export function countOf(response: unknown): number {
  if (response && typeof response === "object" && !Array.isArray(response)) {
    const r = response as { total?: unknown; count?: unknown };
    if (typeof r.total === "number") return r.total;
    if (typeof r.count === "number") return r.count;
  }
  return listOf(response).length;
}

/** Support tickets still waiting for a first answer (status OPEN). */
export function countOpenTickets(response: unknown): number {
  return listOf(response).filter(
    (t) => !!t && typeof t === "object" && (t as { status?: unknown }).status === "OPEN",
  ).length;
}

/**
 * Order deposits the admin can act on: the customer has uploaded a transfer
 * receipt (depositStatus RECEIPT_SUBMITTED). The endpoint also returns
 * PENDING deposits the customer has not paid yet; those are not a queue.
 */
export function countSubmittedDeposits(response: unknown): number {
  return listOf(response).filter(
    (o) =>
      !!o && typeof o === "object" && (o as { depositStatus?: unknown }).depositStatus === "RECEIPT_SUBMITTED",
  ).length;
}
