import { Decimal, DecimalLike, toDecimal } from "../common/money.util";

/**
 * Verified pro pricing («سعر الفنيين»).
 *
 * A trader may give a listing an optional `proPrice`: what they sell to the
 * platform for orders placed by a verified technician or company
 * (`User.proVerifiedAt`). It is on the same basis as `supplierPrice` (before
 * Montra's commission), so the pricing engine prices a pro customer exactly
 * like everyone else, only with each listing's *effective* supplier price.
 *
 * Money safety (why this needs no other change to the margin rules):
 * - A pro customer's price is computed from effective prices, and every
 *   guarantee of the engine (commission, minimum margin, the floor above the
 *   dearest credible listing) holds against those effective prices.
 * - The customer is charged min(pro computation, regular computation). The
 *   regular price already clears every listing's regular price, which is ≥ its
 *   effective price, so either way every supplier is covered at its effective
 *   price.
 * - The order is flagged `proPricing`, and the supplier is paid its effective
 *   price at assignment (SubOrdersService.assignSubOrderToTrader), so a
 *   reassignment stays covered too; that method still refuses a negative margin.
 * - The pro price is per supplier, so on an item with several suppliers the
 *   floor may absorb part of one supplier's discount. A single-supplier item
 *   passes it through fully.
 */

/** A pro price only counts when it is a real discount: > 0 and below the regular price. */
export function hasProPrice(listing: { supplierPrice: DecimalLike; proPrice?: DecimalLike | null }): boolean {
  if (listing.proPrice === null || listing.proPrice === undefined) return false;
  const pro = toDecimal(listing.proPrice);
  return pro.gt(0) && pro.lt(toDecimal(listing.supplierPrice));
}

/** What the platform pays this supplier for one unit, for a pro order or not. */
export function effectiveSupplierPrice(
  listing: { supplierPrice: DecimalLike; proPrice?: DecimalLike | null },
  pro: boolean,
): Decimal {
  return pro && hasProPrice(listing) ? toDecimal(listing.proPrice as DecimalLike) : toDecimal(listing.supplierPrice);
}

/**
 * Validates a pro price set by a trader. null/undefined/'' clears it.
 * Returns the value to store, or throws a message for a 400.
 */
export function normalizeProPrice(
  proPrice: number | string | null | undefined,
  supplierPrice: DecimalLike,
): Decimal | null {
  if (proPrice === null || proPrice === undefined || proPrice === "") return null;
  const pro = toDecimal(proPrice as DecimalLike);
  if (!pro.isFinite() || pro.lte(0)) {
    throw new Error("Pro price must be greater than zero");
  }
  if (pro.gte(toDecimal(supplierPrice))) {
    throw new Error("Pro price must be lower than the regular price");
  }
  return pro;
}
