/**
 * Arabic label for how an order is paid, for printed documents. Every method
 * gets its own wording — lumping everything that is not cash under
 * «دفع إلكتروني» mislabelled bank transfers and wallet payments.
 */
const PAYMENT_METHOD_LABELS_AR: Record<string, string> = {
  CASH_ON_DELIVERY: 'الدفع عند الاستلام (نقداً)',
  BANK_TRANSFER: 'تحويل بنكي',
  INSTAPAY: 'إنستاباي',
  CARD: 'بطاقة بنكية',
  MOBILE_WALLET: 'محفظة إلكترونية',
  WALLET: 'رصيد المحفظة',
  MANUAL: 'دفع يدوي',
};

export function paymentMethodLabelAr(method: string | null | undefined): string {
  if (!method) return 'غير محدد';
  return PAYMENT_METHOD_LABELS_AR[method] ?? method;
}

/**
 * Label for a specific order: a bank transfer says whether it covered the
 * whole order or only a deposit (the balance being cash at the door). A FULL
 * order an admin waived from /dashboard/order-deposits is never collected by
 * the platform — the courier collects the whole lot — so it reads like cash
 * at delivery, not "paid in full".
 */
export function orderPaymentLabelAr(order: {
  paymentMethod: string | null | undefined;
  depositPercent?: unknown;
  depositStatus?: string | null;
}): string {
  if (order.paymentMethod === 'BANK_TRANSFER') {
    const percent = Number(order.depositPercent ?? 0);
    if (percent >= 1) {
      return order.depositStatus === 'WAIVED'
        ? 'تحويل بنكي — تم الإعفاء، الدفع كاش عند الاستلام'
        : 'تحويل بنكي — كامل المبلغ';
    }
    if (percent > 0) return `تحويل بنكي — عربون ${Math.round(percent * 100)}%، والباقي عند الاستلام`;
  }
  return paymentMethodLabelAr(order.paymentMethod);
}
