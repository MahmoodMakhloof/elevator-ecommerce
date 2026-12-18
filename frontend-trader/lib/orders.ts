/**
 * Pure helpers for the supplier "My orders" pages (app/dashboard/orders).
 * No React / axios imports so they stay unit-testable with tsx.
 */

import type {
  DeliveryFailureDetails,
  MoneyValue,
  ShippingClass,
  SubOrderStatus,
  TraderSubOrder,
} from "./types";

import { localizeCity } from "./localize-city";

type AppLocale = "ar" | "en";

// ---------------------------------------------------------------------------
// List tabs
// ---------------------------------------------------------------------------

export const ORDER_TABS = [
  "all",
  "needsShipping",
  "onTheWay",
  "delivered",
  "deliveryIssues",
  "cancelled",
] as const;

export type OrderTab = (typeof ORDER_TABS)[number];

export const ORDER_TAB_STATUSES: Record<Exclude<OrderTab, "all">, SubOrderStatus[]> = {
  needsShipping: ["ASSIGNED", "ACCEPTED"],
  onTheWay: ["SHIPPED"],
  delivered: ["DELIVERED", "CASH_RECEIVED"],
  deliveryIssues: ["DELIVERY_FAILED", "RE_SCHEDULED"],
  cancelled: ["CANCELLED", "REJECTED"],
};

/**
 * A short, speakable order reference: the last segment of «ORD-<timestamp>-Q4RG27088»
 * → «#Q4RG27088». Anything that doesn't look like that is returned unchanged.
 */
export function shortOrderRef(orderNumber: string | null | undefined): string {
  if (!orderNumber) return "";
  const m = /^ORD-.+-([^-\s]{4,})$/i.exec(orderNumber.trim());
  return m ? `#${m[1]}` : orderNumber;
}

export function isOrderTab(value: unknown): value is OrderTab {
  return typeof value === "string" && (ORDER_TABS as readonly string[]).includes(value);
}

/** The tab a status belongs to ("all" when it fits no specific tab). */
export function getOrderTab(status: string): OrderTab {
  for (const tab of ORDER_TABS) {
    if (tab === "all") continue;
    if ((ORDER_TAB_STATUSES[tab] as string[]).includes(status)) return tab;
  }
  return "all";
}

export function countOrdersByTab(orders: Pick<TraderSubOrder, "status">[]): Record<OrderTab, number> {
  const counts = Object.fromEntries(ORDER_TABS.map((tab) => [tab, 0])) as Record<OrderTab, number>;
  for (const order of orders) {
    counts.all += 1;
    const tab = getOrderTab(order.status);
    if (tab !== "all") counts[tab] += 1;
  }
  return counts;
}

/** Arabic-insensitive-ish normalisation for search: case, digits, alef/yaa/taa forms. */
export function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[إأآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[ً-ْ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

type SearchableOrder = Pick<TraderSubOrder, "status"> & {
  order: Pick<TraderSubOrder["order"], "orderNumber"> & {
    user: { name: string } | null;
  };
};

/** Tab + free-text (order number / customer name) filter. */
export function filterOrders<T extends SearchableOrder>(orders: T[], tab: OrderTab, query: string): T[] {
  const q = normalizeSearch(query);
  return orders.filter((o) => {
    if (tab !== "all" && getOrderTab(o.status) !== tab) return false;
    if (!q) return true;
    const haystack = normalizeSearch(`${o.order?.orderNumber ?? ""} ${o.order?.user?.name ?? ""}`);
    return haystack.includes(q);
  });
}

export const ORDERS_PAGE_SIZE = 20;

export function paginate<T>(items: T[], page: number, pageSize = ORDERS_PAGE_SIZE) {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(Math.max(1, Math.floor(page) || 1), totalPages);
  const start = (current - 1) * pageSize;
  return { page: current, totalPages, items: items.slice(start, start + pageSize) };
}

// ---------------------------------------------------------------------------
// Status → what the supplier can do
// ---------------------------------------------------------------------------

export type OrderAction = "ship" | "deliver" | null;

export function getPrimaryAction(status: string): OrderAction {
  if (status === "ASSIGNED" || status === "ACCEPTED") return "ship";
  if (status === "SHIPPED") return "deliver";
  return null;
}

/** Assigned more than `hours` ago and still not shipped. */
export function isShippingOverdue(
  order: Pick<TraderSubOrder, "status" | "assignedAt" | "createdAt">,
  now: Date = new Date(),
  hours = 24,
): boolean {
  if (getPrimaryAction(order.status) !== "ship") return false;
  const since = new Date(order.assignedAt ?? order.createdAt);
  if (Number.isNaN(since.getTime())) return false;
  return now.getTime() - since.getTime() > hours * 3600 * 1000;
}

export type StepState = "done" | "current" | "upcoming" | "failed";

export interface OrderProgress {
  /** assigned → shipped → delivered */
  steps: [StepState, StepState, StepState];
  /** Off the happy path. */
  branch: "deliveryFailed" | "rescheduled" | "cancelled" | "rejected" | null;
}

export function getOrderProgress(status: string): OrderProgress {
  switch (status) {
    case "SHIPPED":
      return { steps: ["done", "current", "upcoming"], branch: null };
    case "DELIVERED":
    case "CASH_RECEIVED":
      return { steps: ["done", "done", "done"], branch: null };
    case "DELIVERY_FAILED":
      return { steps: ["done", "done", "failed"], branch: "deliveryFailed" };
    case "RE_SCHEDULED":
      return { steps: ["done", "done", "failed"], branch: "rescheduled" };
    case "CANCELLED":
      return { steps: ["failed", "upcoming", "upcoming"], branch: "cancelled" };
    case "REJECTED":
      return { steps: ["failed", "upcoming", "upcoming"], branch: "rejected" };
    case "ASSIGNED":
    case "ACCEPTED":
    default:
      return { steps: ["current", "upcoming", "upcoming"], branch: null };
  }
}

// ---------------------------------------------------------------------------
// Data shaping
// ---------------------------------------------------------------------------

export const SHIPPING_CLASSES: ShippingClass[] = ["SMALL", "MEDIUM", "LARGE", "VERY_LARGE"];

export const DELIVERY_FAILURE_REASONS = [
  "CLIENT_NOT_AVAILABLE",
  "CLIENT_REFUSED",
  "PAYMENT_NOT_READY",
  "SITE_NOT_READY",
  "OTHER",
] as const;

export function toAmount(value: MoneyValue | null | undefined): number {
  const n = typeof value === "string" ? Number(value) : value ?? 0;
  return Number.isFinite(n) ? (n as number) : 0;
}

/** Supplier unit price × quantity. */
export function lineTotal(unitPrice: MoneyValue | null | undefined, quantity: number | null | undefined): number {
  return toAmount(unitPrice) * (Number.isFinite(quantity) ? (quantity as number) : 0);
}

/** Item name in the active locale, falling back to the other one. */
export function localizedItemName(
  item: { name?: string | null; nameAr?: string | null } | null | undefined,
  locale: AppLocale,
): string {
  if (!item) return "";
  const ar = item.nameAr?.trim();
  const en = item.name?.trim();
  return (locale === "ar" ? ar || en : en || ar) ?? "";
}

/** Parsed SubOrder.deliveryFailureReason (JSON object or legacy string). */
export function getDeliveryFailure(value: unknown): DeliveryFailureDetails | null {
  if (!value) return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith("{")) {
      try {
        return getDeliveryFailure(JSON.parse(trimmed));
      } catch {
        /* not JSON — treat as a free-text reason */
      }
    }
    return { reason: trimmed };
  }
  if (typeof value === "object") {
    const v = value as Record<string, unknown>;
    if (typeof v.reason !== "string" || !v.reason) return null;
    return {
      reason: v.reason,
      notes: typeof v.notes === "string" && v.notes.trim() ? v.notes.trim() : null,
      customerFault: typeof v.customerFault === "boolean" ? v.customerFault : undefined,
      reportedAt: typeof v.reportedAt === "string" ? v.reportedAt : undefined,
    };
  }
  return null;
}

export interface FormattedAddress {
  /** Street, city, governorate, postal code — one line. */
  line: string;
  recipientName?: string;
  recipientPhone?: string;
}

/** Checkout address JSON (or a plain string) → display pieces. */
export function formatShippingAddress(address: unknown, separator = "، ", locale?: AppLocale): FormattedAddress | null {
  if (!address) return null;
  if (typeof address === "string") {
    const line = address.trim();
    return line ? { line } : null;
  }
  if (typeof address !== "object") return null;
  const a = address as Record<string, unknown>;
  const str = (k: string) => (typeof a[k] === "string" ? (a[k] as string).trim() : "");
  const place = (v: string) => (locale ? localizeCity(v, locale) : v);
  const line = [str("street"), place(str("city")), place(str("governorate")), str("postalCode") || str("zipCode")]
    .filter(Boolean)
    .join(separator);
  const recipientName = str("fullName") || str("name") || undefined;
  const recipientPhone = str("phone") || undefined;
  if (!line && !recipientName && !recipientPhone) return null;
  return { line, recipientName, recipientPhone };
}

/** First item name + how many other items. */
export function summarizeItems(
  items: TraderSubOrder["subOrderItems"] | null | undefined,
  locale: AppLocale,
): { first: string; others: number } {
  const list = items ?? [];
  const first = list.length ? localizedItemName(list[0]?.orderItem?.item, locale) : "";
  return { first, others: Math.max(0, list.length - 1) };
}

/** Origin of the backend that serves /uploads (API base without /api/vN). */
function apiOrigin(apiUrl: string | undefined): string {
  const base = apiUrl || "http://localhost:4422/api/v1";
  return base.replace(/\/+$/, "").replace(/\/api(\/v\d+)?$/, "");
}

/** Browser URL for a stored image path. */
export function orderItemImageUrl(
  path: string | null | undefined,
  apiUrl: string | undefined = process.env.NEXT_PUBLIC_API_URL,
): string | null {
  if (!path || typeof path !== "string" || !path.trim()) return null;
  const trimmed = path.trim();
  if (/^(https?:|data:|blob:)/i.test(trimmed)) return trimmed;
  return `${apiOrigin(apiUrl)}${trimmed.startsWith("/") ? "" : "/"}${trimmed}`;
}

/**
 * True whenever the supplier still collects cash from the customer at the
 * door — a DEPOSIT order's balance, or a FULL order an admin waived (nothing
 * was actually prepaid, so the courier collects the whole lot). Backed by
 * supplierView.amountToCollectFromCustomer, which already accounts for both
 * cases (backend/src/sub-orders/supplier-view.util.ts computeSupplierView).
 * The plain "BANK_TRANSFER" payment-method badge doesn't make this
 * distinction, so callers use this to pick a "balance due" variant instead.
 */
export function hasBalanceDueAtDoor(order: Pick<TraderSubOrder, "supplierView"> | null | undefined): boolean {
  return Boolean(order?.supplierView && order.supplierView.amountToCollectFromCustomer > 0);
}
