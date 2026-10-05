/**
 * Commission and commission-invoice wording shared by the finance pages.
 * Both nouns are feminine (العمولة، الفاتورة), so these pages keep the
 * feminine labels they have always used in their filters ("مدفوعة"،
 * "ملغاة"، "معفاة") instead of the generic global labels. Tones come from the
 * global STATUS_TONES map. Render with
 *   <StatusBadge status={s} label={commissionStatusLabel(s)} />
 */

/** Commission record states, in filter order. */
export const COMMISSION_STATUS_LABELS: Record<string, string> = {
  ACCRUED: "مستحقة",
  INVOICED: "تمت فوترتها",
  PAID: "مدفوعة",
  WAIVED: "معفاة",
};

/** Commission invoice states, in filter order. */
export const INVOICE_STATUS_LABELS: Record<string, string> = {
  DRAFT: "مسودة",
  ISSUED: "صادرة",
  PAID: "مدفوعة",
  OVERDUE: "متأخرة",
  CANCELLED: "ملغاة",
};

export function commissionStatusLabel(status: string | null | undefined): string | undefined {
  return status ? COMMISSION_STATUS_LABELS[status] : undefined;
}

export function invoiceStatusLabel(status: string | null | undefined): string | undefined {
  return status ? INVOICE_STATUS_LABELS[status] : undefined;
}
