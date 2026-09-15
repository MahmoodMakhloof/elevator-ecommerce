import { Decimal, DecimalLike, round2, toDecimal } from '../common/money.util';

/**
 * What a trader owes the platform for one delivered order.
 *
 * Single-margin model (owner decision, 2026-09-15): the price a trader lists is
 * their dues in full. The platform's cut is added ONCE, on the customer side,
 * when the pricing engine builds the display price from the commission bands.
 * Accrual therefore records only that spread — selling price minus supplier
 * price — and charges the supplier nothing further.
 *
 * The previous "dual revenue" model also applied the bands to the supplier
 * price at accrual. Because the bands had already shaped the customer price,
 * that billed the same commission twice: a 1500 listing sold at 1575 produced
 * a 150 commission invoice instead of 75.
 *
 * Every accrual path (sub-orders, project orders, cabin orders, and the copy in
 * delivery-notes) must go through this function so they cannot drift apart
 * again. `supplierCommission` is kept, always zero, because the column and the
 * invoice breakdown still exist for historical records.
 */
export interface PlatformDues {
  priceMargin: Decimal;
  supplierCommission: Decimal;
  margin: Decimal;
}

export function computePlatformDues(priceMargin: DecimalLike): PlatformDues {
  const spread = round2(toDecimal(priceMargin));
  return {
    priceMargin: spread,
    supplierCommission: toDecimal(0),
    margin: spread,
  };
}
