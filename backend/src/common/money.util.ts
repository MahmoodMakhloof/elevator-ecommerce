/**
 * Money helpers for invoice generation.
 *
 * Montra's listed/charged prices are VAT-inclusive, so an invoice must break
 * the VAT *out* of the amount the customer actually paid — never add it on top.
 * Keeping this logic in one tested place guarantees every document reconciles
 * (subtotal + vatAmount === total) and that the total always equals what was
 * charged.
 */

/** Egypt standard VAT rate (%). */
export const VAT_PERCENTAGE = 14;

/** Round an EGP amount to 2 decimal places, avoiding binary-float drift. */
export function round2(value: number): number {
  const sign = value < 0 ? -1 : 1;
  const r = sign * (Math.round((Math.abs(value) + Number.EPSILON) * 100) / 100);
  return Object.is(r, -0) ? 0 : r;
}

export interface VatBreakdown {
  /** Net amount, exclusive of VAT. */
  subtotal: number;
  /** VAT contained within the gross total. */
  vatAmount: number;
  /** Gross total — exactly what the customer paid. */
  total: number;
}

/**
 * Split a VAT-inclusive gross total into net + VAT at `vatPercentage`.
 * `total` is returned unchanged (rounded), so the amount charged never shifts.
 */
export function splitVatInclusive(
  grossTotal: number,
  vatPercentage: number = VAT_PERCENTAGE
): VatBreakdown {
  const total = round2(grossTotal);
  const vatAmount = round2((total * vatPercentage) / (100 + vatPercentage));
  const subtotal = round2(total - vatAmount);
  return { subtotal, vatAmount, total };
}
