/**
 * Ticket categories. `value` is what the API stores (English, unchanged);
 * `ar`/`en` are display labels only.
 */
export const TICKET_CATEGORIES: { value: string; ar: string; en: string }[] = [
  { value: "Quote Request", ar: "طلب عرض سعر", en: "Quote Request" },
  { value: "Order Issue", ar: "مشكلة في الطلب", en: "Order Issue" },
  { value: "Payment Problem", ar: "مشكلة في الدفع", en: "Payment Problem" },
  { value: "Product Quality", ar: "جودة المنتج", en: "Product Quality" },
  { value: "Shipping Delay", ar: "تأخير الشحن", en: "Shipping Delay" },
  { value: "Account Issue", ar: "مشكلة في الحساب", en: "Account Issue" },
  { value: "Technical Support", ar: "الدعم الفني", en: "Technical Support" },
  { value: "Other", ar: "أخرى", en: "Other" },
];

/** Localised label for a stored category; unknown values are shown as stored. */
export function ticketCategoryLabel(value: string, locale: string): string {
  const cat = TICKET_CATEGORIES.find((c) => c.value === value);
  if (!cat) return value;
  return locale === "ar" ? cat.ar : cat.en;
}
