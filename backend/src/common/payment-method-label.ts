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
