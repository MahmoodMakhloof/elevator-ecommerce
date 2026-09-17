/**
 * Arabic labels for the status enums that end up inside notification text.
 *
 * Notifications are stored as plain strings and rendered as-is by the three
 * Arabic-first apps, so a raw enum ("...has been changed to DELIVERED") reached
 * customers and suppliers untranslated. Interpolating through these maps keeps
 * the stored copy readable; an unknown value falls back to the raw code rather
 * than printing nothing.
 */

const ORDER_STATUS_AR: Record<string, string> = {
  PENDING: "قيد الانتظار",
  CONFIRMED: "مؤكد",
  PROCESSING: "جاري التجهيز",
  SHIPPED: "اتشحن",
  DELIVERED: "اتسلّم",
  CANCELLED: "ملغي",
  DELIVERY_FAILED: "تعذّر التسليم",
};

const RETURN_STATUS_AR: Record<string, string> = {
  REQUESTED: "طلب جديد",
  UNDER_REVIEW: "قيد المراجعة",
  APPROVED: "موافق عليه",
  REJECTED: "مرفوض",
  PROCESSING: "جاري الاستلام",
  COMPLETED: "مكتمل",
  CANCELLED: "ملغي",
};

export function orderStatusAr(status: string | null | undefined): string {
  if (!status) return "";
  return ORDER_STATUS_AR[status] ?? status;
}

export function returnStatusAr(status: string | null | undefined): string {
  if (!status) return "";
  return RETURN_STATUS_AR[status] ?? status;
}
