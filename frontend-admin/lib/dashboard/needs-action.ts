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
  | "serviceRequests"
  | "walletTopups"
  | "marketSubscriptions"
  | "marketFeatured"
  | "platformCharges"
  | "marketPayments"
  | "jobPayments"
  // money released by hand
  | "walletWithdrawals"
  | "walletAdjustments"
  | "financialDispositions"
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

/** Fixed order of the panel: receipts, disputes and stuck fulfilment, verification, reports, content, then the rest. */
export const NEEDS_ACTION_SOURCES: readonly NeedsActionSource[] = [
  { key: "orderDeposits", label: "إيصالات عربون الطلبات", href: "/dashboard/order-deposits" },
  { key: "cabinDeposits", label: "إيصالات عربون الكبائن", href: "/dashboard/cabin-orders/deposits" },
  { key: "commissionPayments", label: "إيصالات سداد مستحقات التجار", href: "/dashboard/commissions/payments" },
  { key: "tenderPayments", label: "إيصالات رسوم المناقصات", href: "/dashboard/tenders/payments" },
  { key: "providerSubscriptions", label: "إيصالات اشتراك الفنيين", href: "/dashboard/providers/subscriptions" },
  { key: "serviceRequests", label: "طلبات خدمة تحتاج إجراء", href: "/dashboard/service-requests" },
  { key: "walletTopups", label: "إيصالات شحن المحفظة", href: "/dashboard/wallet" },
  { key: "marketSubscriptions", label: "إيصالات اشتراك التجار في السوق", href: "/dashboard/market-settings" },
  { key: "marketFeatured", label: "إيصالات الظهور المميز للتجار", href: "/dashboard/market-settings" },
  { key: "platformCharges", label: "إيصالات فواتير مونترا (تمييز إعلان، عمولة عقود)", href: "/dashboard/platform-charges" },
  { key: "marketPayments", label: "إيصالات مدفوعات السوق المُدار بانتظار التأكيد", href: "/dashboard/market-payments" },
  { key: "jobPayments", label: "إيصالات دفع فني فوري بانتظار التأكيد", href: "/dashboard/providers/instant?view=payments" },
  { key: "walletWithdrawals", label: "طلبات سحب رصيد", href: "/dashboard/wallet/withdrawals" },
  { key: "walletAdjustments", label: "قيود محفظة بانتظار موافقة ثانية", href: "/dashboard/wallet" },
  { key: "financialDispositions", label: "مبالغ تحتاج قرار مالي", href: "/dashboard/financial-reviews" },
  { key: "cabinDisputes", label: "نزاعات كبائن والعربون محجوز", href: "/dashboard/cabin-orders?attention=DISPUTED" },
  { key: "instantJobDisputes", label: "نزاعات فني فوري تنتظر قرارًا", href: "/dashboard/providers/instant?view=disputes" },
  { key: "contractVisitDisputes", label: "زيارات صيانة اعترض عليها العملاء", href: "/dashboard/providers/contracts?disputed=1" },
  { key: "cabinEscalated", label: "كبائن رفضتها كل المصانع (إسناد يدوي)", href: "/dashboard/cabin-orders?attention=ESCALATED" },
  { key: "subOrdersNeedSourcing", label: "طلبات فرعية تحتاج توفير مورّد", href: "/dashboard/fulfilment?kind=needsSourcing" },
  { key: "subOrdersDeliveryFailed", label: "طلبات فرعية تعذّر توصيلها", href: "/dashboard/fulfilment?kind=deliveryFailed" },
  { key: "customerVerifications", label: "طلبات توثيق الفنيين والشركات", href: "/dashboard/verifications" },
  { key: "partnerApplications", label: "طلبات انضمام شركاء", href: "/dashboard/partner-applications" },
  { key: "marketReports", label: "بلاغات السوق المفتوح", href: "/dashboard/market-reports" },
  { key: "serviceReports", label: "بلاغات الفنيين والشركات", href: "/dashboard/providers/reports" },
  { key: "usedReports", label: "بلاغات سوق المستعمل", href: "/dashboard/used-market?tab=reports" },
  { key: "usedListings", label: "إعلانات مستعمل بانتظار مراجعة الأمان", href: "/dashboard/used-market?tab=pending" },
  { key: "pendingReview", label: "مراجعة أسعار معلّقة", href: "/dashboard/listings/pending-review" },
  { key: "itemRequests", label: "طلبات إضافة أصناف", href: "/dashboard/item-requests" },
  { key: "referralReview", label: "دعوات «هات زميلك» بانتظار المراجعة", href: "/dashboard/referrals" },
  { key: "dealRewards", label: "مكافآت تأكيد صفقة محجوزة", href: "/dashboard/approvals?tab=dealRewards" },
  { key: "dealRewardDisputes", label: "مكافآت صفقة اعترض عليها التاجر", href: "/dashboard/approvals?tab=dealRewards" },
  { key: "supplierTasks", label: "مهام «دوّر على مورّد» مفتوحة", href: "/dashboard/supplier-tasks" },
  { key: "pilotWaitlist", label: "قائمة انتظار خارج منطقة التجربة", href: "/dashboard/pilot" },
  { key: "returns", label: "مرتجعات جديدة", href: "/dashboard/returns" },
  { key: "supportTickets", label: "تذاكر دعم مفتوحة", href: "/dashboard/support" },
];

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
