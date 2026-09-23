/**
 * What the platform actually earns on a sub-order, and on a whole order.
 *
 * `SubOrder.commissionAmount` is a legacy column. Accrual (backend
 * commissions/commission.service.ts) writes a CommissionRecord and flips
 * `commissionAccrued`, but never fills that column — so an order header that
 * summed it showed «العمولة ٠ ج.م» while the sub-order card underneath showed a
 * real figure for the same order.
 *
 * Under the single-margin model (backend commissions/platform-dues.ts) the
 * platform's dues ARE the spread it added to the supplier price, i.e.
 * `adminMargin`. The legacy column is only trusted when an older row actually
 * carries a value.
 *
 * Decimal columns arrive from the API as JSON strings, so both are coerced.
 */
export interface SubOrderDuesSource {
  commissionAmount?: number | string | null;
  adminMargin?: number | string | null;
}

function toNumber(value: number | string | null | undefined): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export function subOrderPlatformDues(subOrder: SubOrderDuesSource | null | undefined): number {
  const legacy = toNumber(subOrder?.commissionAmount);
  if (legacy > 0) return legacy;
  return toNumber(subOrder?.adminMargin);
}

/** The order-level total, defined as the sum of what each sub-order card shows. */
export function orderPlatformDues(subOrders: SubOrderDuesSource[] | null | undefined): number {
  if (!Array.isArray(subOrders)) return 0;
  return subOrders.reduce((sum, subOrder) => sum + subOrderPlatformDues(subOrder), 0);
}
