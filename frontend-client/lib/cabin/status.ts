import type { BadgeProps } from "@/components/ui/badge";
import type { CabinDepositStatus } from "./types";

export type CabinStatusVariant = NonNullable<BadgeProps["variant"]>;

/**
 * Single source of truth for cabin-order status presentation, shared by the
 * /cabin-orders list and /cabin-orders/[id] detail pages.
 *
 * CabinOrder.status uses the backend's shared OrderStatus enum:
 * PENDING | CONFIRMED | PROCESSING | SHIPPED | DELIVERED | CANCELLED.
 * COMPLETED / REJECTED are covered defensively (they exist in sibling order
 * flows); anything unknown falls back to "info" / the raw value.
 */
export function cabinStatusVariant(status: string): CabinStatusVariant {
  switch (status?.toUpperCase()) {
    case "DELIVERED":
    case "COMPLETED":
      return "success";
    case "PENDING":
    case "CONFIRMED":
    case "PROCESSING":
    case "SHIPPED":
      return "warning";
    case "CANCELLED":
    case "REJECTED":
      return "destructive";
    default:
      return "info";
  }
}

const STATUS_LABELS_AR: Record<string, string> = {
  PENDING: "قيد الانتظار",
  CONFIRMED: "مؤكد",
  PROCESSING: "قيد المعالجة",
  SHIPPED: "تم الشحن",
  DELIVERED: "تم التسليم",
  COMPLETED: "مكتمل",
  CANCELLED: "ملغي",
  REJECTED: "مرفوض",
};

const STATUS_LABELS_EN: Record<string, string> = {
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  PROCESSING: "Processing",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  REJECTED: "Rejected",
};

export function cabinStatusLabel(status: string, locale: string): string {
  const map = locale === "ar" ? STATUS_LABELS_AR : STATUS_LABELS_EN;
  return map[status?.toUpperCase()] || status;
}

/* ───────────────────────── Deposit escrow ───────────────────────── */

const DEPOSIT_LABELS_AR: Record<CabinDepositStatus, string> = {
  NOT_REQUIRED: "لا يتطلب عربون",
  PENDING: "بانتظار الدفع",
  RECEIPT_SUBMITTED: "بانتظار التحقق",
  CONFIRMED: "محجوز لدى المنصة",
  SETTLED: "تمت التسوية",
  REFUNDED: "تم الاسترداد",
  FORFEITED: "تم مصادرة العربون",
  WAIVED: "تم الإعفاء",
};

const DEPOSIT_LABELS_EN: Record<CabinDepositStatus, string> = {
  NOT_REQUIRED: "No deposit required",
  PENDING: "Awaiting payment",
  RECEIPT_SUBMITTED: "Under review",
  CONFIRMED: "Held by platform",
  SETTLED: "Settled",
  REFUNDED: "Refunded",
  FORFEITED: "Forfeited",
  WAIVED: "Waived",
};

export function cabinDepositLabel(status: CabinDepositStatus, locale: string): string {
  const map = locale === "ar" ? DEPOSIT_LABELS_AR : DEPOSIT_LABELS_EN;
  return map[status] || status;
}

export function cabinDepositVariant(status: CabinDepositStatus): CabinStatusVariant {
  switch (status) {
    case "CONFIRMED":
    case "SETTLED":
      return "success";
    case "PENDING":
    case "RECEIPT_SUBMITTED":
      return "warning";
    case "FORFEITED":
      return "destructive";
    case "REFUNDED":
    case "WAIVED":
      return "info";
    case "NOT_REQUIRED":
    default:
      return "secondary";
  }
}

/**
 * The happy-path deposit timeline (PENDING → RECEIPT_SUBMITTED → CONFIRMED →
 * SETTLED). Off-path terminal states (REFUNDED / FORFEITED / WAIVED /
 * NOT_REQUIRED) are surfaced via the badge instead.
 */
export const CABIN_DEPOSIT_TIMELINE: CabinDepositStatus[] = [
  "PENDING",
  "RECEIPT_SUBMITTED",
  "CONFIRMED",
  "SETTLED",
];
