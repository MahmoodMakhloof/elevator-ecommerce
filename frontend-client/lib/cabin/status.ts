import type { BadgeProps } from "@/components/ui/badge";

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
