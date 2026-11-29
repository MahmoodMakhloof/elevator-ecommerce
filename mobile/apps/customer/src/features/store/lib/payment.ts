/**
 * OWNER: agent "customer-store".
 * Mirrors OrdersService.resolvePaymentHold (and the web's
 * lib/payments/payment-options): transfer amounts are whole pounds and a
 * deposit is always below 100 %, the balance being paid in cash on delivery.
 */

export function transferAmounts(total: number, depositPercent: number): { full: number; deposit: number; balance: number } {
  const full = Math.max(0, Math.round(total));
  const percent = Number.isFinite(depositPercent) && depositPercent > 0 ? Math.min(depositPercent, 0.99) : 0;
  const deposit = Math.round(total * percent);
  return { full, deposit, balance: Math.max(0, full - deposit) };
}

/** Loyalty discount the server will apply (estimate; confirmed at order creation). */
export function estimatedLoyaltyDiscount(
  subtotal: number,
  loyalty: { enabled: boolean; discountPercent: number; monthlyCapRemaining: number } | null | undefined,
): number {
  if (!loyalty?.enabled || !(loyalty.discountPercent > 0)) return 0;
  return Math.max(0, Math.min((subtotal * loyalty.discountPercent) / 100, loyalty.monthlyCapRemaining ?? Number.POSITIVE_INFINITY));
}
