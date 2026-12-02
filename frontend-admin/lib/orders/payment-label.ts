/**
 * Arabic labels for how a bank-transfer order is being paid, shared by the
 * order-deposits queue and the order-detail page. Mirrors the backend's
 * orderPaymentLabelAr (backend/src/common/payment-method-label.ts) and the
 * client's orderPaymentLabel (frontend-client/lib/payments/payment-options.ts).
 */
export interface DepositOrderLike {
  paymentMethod?: string | null;
  depositPercent?: number | string | null;
  depositStatus?: string | null;
}

const percentOf = (depositPercent: DepositOrderLike["depositPercent"]): number => {
  const p = Number(depositPercent ?? 0);
  return Number.isFinite(p) ? p : 0;
};

/** True when the held payment is the whole order, not a partial deposit. */
export function isFullTransfer(depositPercent: DepositOrderLike["depositPercent"]): boolean {
  return percentOf(depositPercent) >= 1;
}

/** Short tag for the /dashboard/order-deposits queue: "تحويل كامل" or "عربون X%". */
export function depositTag(order: DepositOrderLike): string {
  if (isFullTransfer(order.depositPercent)) return "تحويل كامل";
  return `عربون ${Math.round(percentOf(order.depositPercent) * 100)}%`;
}

/**
 * Confirm-dialog warning before waiving an order: only a FULL order needs
 * calling out, because waiving it means the courier ends up collecting the
 * whole total in cash instead of nothing.
 */
export function waiveWarning(order: DepositOrderLike): string | null {
  if (!isFullTransfer(order.depositPercent)) return null;
  return "الإعفاء هنا يعني أن المندوب سيحصّل المبلغ كله نقدًا عند الاستلام";
}

/** Full payment-method label for the order-detail page. */
export function orderPaymentLabelAr(order: DepositOrderLike): string {
  if (order.paymentMethod === "BANK_TRANSFER") {
    if (isFullTransfer(order.depositPercent)) {
      return order.depositStatus === "WAIVED"
        ? "تحويل بنكي — تم الإعفاء، الدفع نقدًا عند الاستلام"
        : "تحويل بنكي — كامل المبلغ";
    }
    const p = percentOf(order.depositPercent);
    if (p > 0) return `تحويل بنكي — عربون ${Math.round(p * 100)}%، والباقي عند الاستلام`;
    return "تحويل بنكي";
  }
  if (order.paymentMethod === "CASH_ON_DELIVERY") return "الدفع عند الاستلام";
  return order.paymentMethod ?? "غير محدد";
}
