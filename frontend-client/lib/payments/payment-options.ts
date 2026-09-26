/** Mirrors OrdersService.resolvePaymentHold: amounts in whole pounds, deposit < 100%. */
export function transferAmounts(
  total: number,
  depositPercent: number,
): { full: number; deposit: number; balance: number } {
  const full = Math.max(0, Math.round(total));
  const percent = Number.isFinite(depositPercent) && depositPercent > 0 ? Math.min(depositPercent, 0.99) : 0;
  const deposit = Math.round(total * percent);
  return { full, deposit, balance: Math.max(0, full - deposit) };
}

/**
 * The server's error message, joined for display: class-validator sends
 * `message` as an array of Arabic strings, and toast.error rendering that
 * array directly shows "[object Object]" instead of the actual reasons.
 */
export function apiErrorMessage(data: { message?: unknown } | null | undefined, fallback: string): string {
  const message = data?.message;
  if (Array.isArray(message)) return message.length > 0 ? message.join("، ") : fallback;
  if (typeof message === "string" && message) return message;
  return fallback;
}

/**
 * "تحويل بنكي — كامل المبلغ" / "… عربون 25%، والباقي عند الاستلام"; null →
 * use the generic label. A FULL transfer an admin waived is never prepaid —
 * the courier collects the whole order in cash — so it reads that way
 * instead of claiming "paid in full".
 */
export function orderPaymentLabel(
  order: {
    paymentMethod?: string | null;
    depositPercent?: number | string | null;
    depositStatus?: string | null;
  },
  locale: string,
): string | null {
  if (order.paymentMethod !== "BANK_TRANSFER") return null;
  const percent = Number(order.depositPercent ?? 0);
  const ar = locale === "ar";
  if (percent >= 1) {
    if (order.depositStatus === "WAIVED") {
      return ar ? "تحويل بنكي — تم الإعفاء، الدفع كاش عند الاستلام" : "Bank transfer — waived, cash on delivery";
    }
    return ar ? "تحويل بنكي — كامل المبلغ" : "Bank transfer — paid in full";
  }
  if (percent > 0) {
    const p = Math.round(percent * 100);
    return ar ? `تحويل بنكي — عربون ${p}%، والباقي عند الاستلام` : `Bank transfer — ${p}% deposit, balance on delivery`;
  }
  return null;
}
