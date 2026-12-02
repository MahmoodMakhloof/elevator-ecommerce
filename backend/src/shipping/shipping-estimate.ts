/**
 * Shipping estimate before payment (docs/STORE.md "Shipping estimate").
 *
 * At cart/checkout the customer sees an estimated delivery fee per supplier
 * shipment from the same shipping-class rate table the supplier's real fee is
 * priced from (ShippingCostService.calculateClassShippingCost), labelled
 * «تقديري، يتأكد بعد الشحن». The SHIPPING invoice after shipping stays the
 * real charge; when it differs from the estimate by more than
 * `shipping_estimate_warn_pct` percent admins are alerted and both figures
 * show in the admin order view and the estimate-vs-final report.
 *
 * Pure helpers; specs in shipping-estimate.spec.ts.
 */

export const SHIPPING_ESTIMATE_WARN_KEY = 'shipping_estimate_warn_pct';
export const SHIPPING_ESTIMATE_WARN_DEFAULT = 25;
export const SHIPPING_ESTIMATE_LABEL_AR = 'تقديري، يتأكد بعد الشحن';
export const SHIPPING_ESTIMATE_LABEL_EN = 'Estimate — confirmed after shipping';

export interface EstimateLine {
  itemId: string;
  quantity: number;
}

/** Lines grouped by the supplier expected to ship them (null = no supplier known). */
export function groupBySupplier(
  lines: EstimateLine[],
  supplierByItem: Map<string, string | null | undefined>,
): Array<{ supplierId: string | null; lines: EstimateLine[] }> {
  const groups = new Map<string, { supplierId: string | null; lines: EstimateLine[] }>();
  for (const line of lines) {
    const supplierId = supplierByItem.get(line.itemId) ?? null;
    const key = supplierId ?? '__none__';
    const g = groups.get(key) ?? { supplierId, lines: [] };
    g.lines.push(line);
    groups.set(key, g);
  }
  return [...groups.values()];
}

/** |final − estimate| / estimate × 100, 2 decimals; null when there is no estimate. */
export function variancePct(estimate: unknown, final: unknown): number | null {
  const e = Number(estimate);
  const f = Number(final);
  if (!Number.isFinite(e) || !Number.isFinite(f) || e <= 0) return null;
  return Math.round((Math.abs(f - e) / e) * 10000) / 100;
}

/** Above the admin threshold? A threshold ≤ 0 disables the warning. */
export function exceedsWarn(pct: number | null, threshold: number): boolean {
  return pct !== null && threshold > 0 && pct > threshold;
}

export interface EstimateDetailRow {
  supplierId: string | null;
  itemIds: string[];
  shippingClass: string | null;
  estimate: number;
}

/**
 * The checkout estimate for one shipment: the row whose supplier matches and
 * whose items overlap the sub-order's; falls back to any row covering its items.
 */
export function estimateForShipment(
  detail: unknown,
  shipment: { traderId: string | null; itemIds: string[] },
): number | null {
  if (!Array.isArray(detail)) return null;
  const rows = detail as EstimateDetailRow[];
  const overlaps = (r: EstimateDetailRow) => (r.itemIds ?? []).some((id) => shipment.itemIds.includes(id));
  const exact = rows.find((r) => r.supplierId && r.supplierId === shipment.traderId && overlaps(r));
  const row = exact ?? rows.find(overlaps);
  if (!row || !Number.isFinite(Number(row.estimate))) return null;
  if (exact) return Number(row.estimate);
  // Another supplier shipped these items: scale by the share of items covered.
  const share = shipment.itemIds.filter((id) => (row.itemIds ?? []).includes(id)).length / Math.max(1, row.itemIds.length);
  return Math.round(Number(row.estimate) * share);
}
