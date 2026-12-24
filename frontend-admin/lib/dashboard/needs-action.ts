/**
 * "تحتاج إجراء" panel on the dashboard home: every queue an admin has to work
 * through, each with a live count and how long the oldest row has waited.
 * One backend call (GET /admin/ops-inbox) returns the counts; this file owns
 * the labels and links (kept in docs/OPS_INBOX.md). A source the backend could
 * not count is simply absent from the response and hidden from the panel.
 */

export type NeedsActionKey =
  // receipts
  | "orderDeposits"
  | "cabinDeposits"
  | "commissionPayments"
  | "tenderPayments"
  | "providerSubscriptions"
  | "walletTopups"
  | "marketSubscriptions"
  | "marketFeatured"
  | "platformCharges"
  | "marketPayments"
  | "jobPayments"
  // money released by hand
  | "walletWithdrawals"
  | "walletAdjustments"
  // growth programmes
  | "referralReview"
  | "dealRewards"
  | "dealRewardDisputes"
  | "pilotWaitlist"
  | "supplierTasks"
  // stuck fulfilment and disputes
  | "cabinDisputes"
  | "contractVisitDisputes"
  | "instantJobDisputes"
  | "cabinEscalated"
  | "subOrdersNeedSourcing"
  | "subOrdersDeliveryFailed"
  // verification and joining
  | "customerVerifications"
  | "partnerApplications"
  // reports
  | "marketReports"
  | "serviceReports"
  | "usedReports"
  // content waiting for review
  | "usedListings"
  | "pendingReview"
  | "itemRequests"
  // everything else
  | "returns"
  | "supportTickets";

export interface NeedsActionSource {
  key: NeedsActionKey;
  label: string;
  href: string;
}

export interface NeedsActionRow extends NeedsActionSource {
  count: number;
  /** Whole hours the oldest waiting row has been there (null when the queue is clear). */
  oldestAgeHours: number | null;
}

/** Shape of one entry of GET /admin/ops-inbox `items`. */
export interface OpsInboxItem {
  key: string;
  group?: string;
  count: number;
  oldestAt?: string | null;
  oldestAgeHours?: number | null;
}

/** Fixed order of the panel: money first, then stuck work and disputes, reviews and reports, growth. Labels are short: they sit in small tiles. */
export const NEEDS_ACTION_SOURCES: readonly NeedsActionSource[] = [
  { key: "orderDeposits", label: "عربون الطلبات", href: "/dashboard/order-deposits" },
  { key: "cabinDeposits", label: "عربون الكبائن", href: "/dashboard/cabin-orders/deposits" },
  { key: "marketPayments", label: "مدفوعات السوق المُدار", href: "/dashboard/market-payments" },
  { key: "jobPayments", label: "دفع فني فوري", href: "/dashboard/providers/instant?view=payments" },
  { key: "walletTopups", label: "شحن المحفظة", href: "/dashboard/wallet" },
  { key: "walletWithdrawals", label: "سحب رصيد", href: "/dashboard/wallet/withdrawals" },
  { key: "walletAdjustments", label: "قيود محفظة للموافقة", href: "/dashboard/wallet" },
  { key: "commissionPayments", label: "سداد مستحقات التجار", href: "/dashboard/commissions/payments" },
  { key: "platformCharges", label: "فواتير مونترا", href: "/dashboard/platform-charges" },
  { key: "marketSubscriptions", label: "اشتراك التجار", href: "/dashboard/market-settings" },
  { key: "marketFeatured", label: "ظهور مميّز للتجار", href: "/dashboard/market-settings" },
  { key: "providerSubscriptions", label: "اشتراك الفنيين", href: "/dashboard/providers/subscriptions" },
  { key: "tenderPayments", label: "رسوم المناقصات", href: "/dashboard/tenders/payments" },
  { key: "supportTickets", label: "تذاكر الدعم", href: "/dashboard/support" },
  { key: "returns", label: "مرتجعات جديدة", href: "/dashboard/returns" },
  { key: "subOrdersNeedSourcing", label: "طلبات بلا مورّد", href: "/dashboard/fulfilment?kind=needsSourcing" },
  { key: "subOrdersDeliveryFailed", label: "توصيل متعذّر", href: "/dashboard/fulfilment?kind=deliveryFailed" },
  { key: "cabinEscalated", label: "كبائن بلا مصنع", href: "/dashboard/cabin-orders?attention=ESCALATED" },
  { key: "cabinDisputes", label: "نزاعات الكبائن", href: "/dashboard/cabin-orders?attention=DISPUTED" },
  { key: "instantJobDisputes", label: "نزاعات فني فوري", href: "/dashboard/providers/instant?view=disputes" },
  { key: "contractVisitDisputes", label: "زيارات معترض عليها", href: "/dashboard/providers/contracts?disputed=1" },
  { key: "customerVerifications", label: "توثيق الفنيين والشركات", href: "/dashboard/verifications" },
  { key: "partnerApplications", label: "طلبات انضمام", href: "/dashboard/partner-applications" },
  { key: "usedListings", label: "مراجعة المستعمل", href: "/dashboard/used-market?tab=pending" },
  { key: "pendingReview", label: "مراجعة أسعار", href: "/dashboard/listings/pending-review" },
  { key: "itemRequests", label: "طلبات إضافة أصناف", href: "/dashboard/item-requests" },
  { key: "marketReports", label: "بلاغات السوق المفتوح", href: "/dashboard/market-reports" },
  { key: "serviceReports", label: "بلاغات الفنيين", href: "/dashboard/providers/reports" },
  { key: "usedReports", label: "بلاغات المستعمل", href: "/dashboard/used-market?tab=reports" },
  { key: "supplierTasks", label: "مهام «دوّر على مورّد»", href: "/dashboard/supplier-tasks" },
  { key: "referralReview", label: "دعوات للمراجعة", href: "/dashboard/referrals" },
  { key: "dealRewards", label: "مكافآت صفقة محجوزة", href: "/dashboard/approvals?tab=dealRewards" },
  { key: "dealRewardDisputes", label: "مكافآت معترض عليها", href: "/dashboard/approvals?tab=dealRewards" },
  { key: "pilotWaitlist", label: "قائمة انتظار التجربة", href: "/dashboard/pilot" },
];

/** What waits (overdue first, then the biggest) and what is clear, in panel order. */
export function splitNeedsAction(rows: NeedsActionRow[]): { waiting: NeedsActionRow[]; clear: NeedsActionRow[]; total: number } {
  const waiting = rows
    .filter((r) => r.count > 0)
    .sort((a, b) => Number(isOverdue(b.oldestAgeHours)) - Number(isOverdue(a.oldestAgeHours)) || b.count - a.count);
  return { waiting, clear: rows.filter((r) => r.count === 0), total: waiting.reduce((n, r) => n + r.count, 0) };
}

/**
 * One row per source the backend answered for, in source order. Unknown keys
 * and entries that are not a finite, non-negative count are dropped; a zero
 * count is kept so the admin sees the queue is clear.
 */
export function buildNeedsAction(response: unknown): NeedsActionRow[] {
  const items =
    response && typeof response === "object" && Array.isArray((response as { items?: unknown }).items)
      ? ((response as { items: OpsInboxItem[] }).items)
      : [];
  const byKey = new Map<string, OpsInboxItem>();
  for (const item of items) if (item && typeof item.key === "string") byKey.set(item.key, item);

  const rows: NeedsActionRow[] = [];
  for (const source of NEEDS_ACTION_SOURCES) {
    const item = byKey.get(source.key);
    if (!item) continue;
    const { count } = item;
    if (typeof count !== "number" || !Number.isFinite(count) || count < 0) continue;
    const age = item.oldestAgeHours;
    rows.push({
      ...source,
      count,
      oldestAgeHours: count > 0 && typeof age === "number" && Number.isFinite(age) && age >= 0 ? age : null,
    });
  }
  return rows;
}

/** «منذ ٣ ساعات» style age of the oldest waiting row, or null when there is nothing to show. */
export function waitingLabel(hours: number | null): string | null {
  if (hours === null) return null;
  if (hours < 1) return "الأقدم منذ أقل من ساعة";
  if (hours < 24) return hours === 1 ? "الأقدم منذ ساعة" : hours === 2 ? "الأقدم منذ ساعتين" : `الأقدم منذ ${hours} ساعات`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "الأقدم منذ يوم" : days === 2 ? "الأقدم منذ يومين" : `الأقدم منذ ${days} ${days <= 10 ? "أيام" : "يومًا"}`;
}

/** True when the oldest waiting row has been there longer than a working day. */
export function isOverdue(hours: number | null): boolean {
  return hours !== null && hours >= 24;
}
