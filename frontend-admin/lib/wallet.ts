/**
 * Customer-wallet wording shared by the wallet pages. Top-up statuses keep the
 * labels these pages have always used ("بانتظار التأكيد" reads better than the
 * generic "تم إرسال الإيصال" for a top-up); tones come from the global
 * STATUS_TONES map. Render with
 *   <StatusBadge status={s} label={walletTopupStatusLabel(s)} />
 */

/** Top-up request states, in the order the status filter lists them. */
export const WALLET_TOPUP_STATUS_LABELS: Record<string, string> = {
  PENDING: "بانتظار التحويل",
  RECEIPT_SUBMITTED: "بانتظار التأكيد",
  CONFIRMED: "مؤكَّد",
  REJECTED: "مرفوض",
  CANCELLED: "ملغي",
};

export function walletTopupStatusLabel(status: string | null | undefined): string | undefined {
  return status ? WALLET_TOPUP_STATUS_LABELS[status] : undefined;
}

export const WALLET_TOPUP_METHOD_LABELS: Record<string, string> = {
  BANK_TRANSFER: "تحويل بنكي",
  INSTAPAY: "إنستاباي",
};

/** The admin can confirm or reject a top-up only while it is open. */
export function isTopupActionable(status: string | null | undefined): boolean {
  return status === "RECEIPT_SUBMITTED" || status === "PENDING";
}
