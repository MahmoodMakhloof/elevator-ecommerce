import { interpolate } from "@/lib/i18n";

/**
 * The server writes some SYSTEM chat lines to the customer («أكّد الاستلام لما يوصلك، أو افتح نزاع…»).
 * The thread has no event type on the message, so we recognise those lines by their text and show the
 * supplier-side wording instead. Any other line is returned unchanged.
 */
const SHIPPED = [
  /^التاجر جهّز الطلب \(الفاتورة (.+?)\)\./,
  /^The trader prepared the order \(invoice (.+?)\)\./,
];
const REJECTED = [
  /^مونترا رفضت إيصال الفاتورة (.+?): ([\s\S]*?)\. تقدر ترفع إيصال تاني\.$/,
  /^Montra rejected the receipt for invoice (.+?): ([\s\S]*?)\. You can upload another receipt\.$/,
];

export function supplierSystemText(
  body: string,
  copy: { shipped: string; rejected: string },
): string {
  for (const re of SHIPPED) {
    const m = re.exec(body);
    if (m) return interpolate(copy.shipped, { ref: m[1] });
  }
  for (const re of REJECTED) {
    const m = re.exec(body);
    if (m) return interpolate(copy.rejected, { ref: m[1], reason: m[2] });
  }
  return body;
}
