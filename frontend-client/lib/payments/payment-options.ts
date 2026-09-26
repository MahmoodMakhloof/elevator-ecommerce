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

/** "تحويل بنكي — كامل المبلغ" / "… عربون 25%، والباقي عند الاستلام"; null → use the generic label. */
export function orderPaymentLabel(
  order: { paymentMethod?: string | null; depositPercent?: number | string | null },
  locale: string,
): string | null {
  if (order.paymentMethod !== "BANK_TRANSFER") return null;
  const percent = Number(order.depositPercent ?? 0);
  const ar = locale === "ar";
  if (percent >= 1) return ar ? "تحويل بنكي — كامل المبلغ" : "Bank transfer — paid in full";
  if (percent > 0) {
    const p = Math.round(percent * 100);
    return ar ? `تحويل بنكي — عربون ${p}%، والباقي عند الاستلام` : `Bank transfer — ${p}% deposit, balance on delivery`;
  }
  return null;
}
