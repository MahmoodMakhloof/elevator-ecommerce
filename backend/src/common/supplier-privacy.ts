/**
 * The single anonymity rule: supplier identity never crosses into a
 * customer-bound payload (see
 * docs/superpowers/specs/2026-09-20-supplier-anonymity-internal-quotes-design.md).
 *
 * Trust signals — isVerified, rating, totalReviews — are NOT identity and
 * survive wherever they are not nested inside a dropped identity container
 * (trader, supplier, manufacturer, vendor, etc.). Identity containers are
 * dropped wholesale for privacy: if they contain trust signals, those signals
 * are also removed.
 *
 * Surfaces that need to show a rating without revealing the supplier name
 * should select trust fields into a sibling key at query time, rather than
 * relying on this helper to extract them from an identity container.
 */

/** Keys dropped wholesale wherever they appear. */
export const SUPPLIER_IDENTITY_FIELDS = [
  "trader",
  "traderId",
  "traderName",
  "supplier",
  "supplierId",
  "supplierName",
  "manufacturer",
  "manufacturerId",
  "manufacturerName",
  "assignedTrader",
  "assignedTraderId",
  "vendor",
  "vendorId",
  // The supplier whose listing reserved stock at checkout (OrderItem) — this
  // identifies a specific trader, not a cost, so it belongs here rather than
  // in INTERNAL_COST_FIELDS below.
  "reservedSupplierId",
  // The supplier the pricing engine priced an OrderItem on (orders/priced-supplier.ts).
  "pricedSupplierId",
];

const IDENTITY = new Set(SUPPLIER_IDENTITY_FIELDS);

/**
 * The internal-cost sibling of the identity rule above: what a supplier is
 * paid, and the platform's margin on top of it, never crosses into a
 * customer-bound payload either — the same category of data as
 * `supplierTotalPrice`/`supplierUnitPrice` on project offers (which have
 * their own dedicated stripper in project-privacy.ts; not duplicated here to
 * avoid two competing sources of truth for the same fields). These field
 * names are schema-documented as internal-only on Order/OrderItem/SubOrder
 * (marketplace) and CabinOrder (cabin), and `include` (not `select`) means
 * Prisma returns them by default — nothing strips them unless a call site
 * does so explicitly, the same discipline as `stripSupplierIdentity`.
 */
export const INTERNAL_COST_FIELDS = [
  "internalPrice",
  "internalSupplierPrice",
  "adminMargin",
  "commissionRate",
  "commissionAmount",
  "commissionAccrued",
  "manufacturerPrice",
  "platformMarkup",
  // Verified pro discount audit on OrderItem (pricing-engine/pro-discount.ts):
  // Montra's margin before the discount and the share of commission waived.
  "commissionBefore",
  "proDiscountPct",
  // One supplier choice audit (orders/priced-supplier.ts) and the per-supplier
  // shipping estimate rows (they name suppliers).
  "pricedSupplierPrice",
  "displayedMargin",
  "shippingEstimateDetail",
];

const INTERNAL_COST = new Set(INTERNAL_COST_FIELDS);

/**
 * Recursively drop every key in `keys` from `payload`, at any depth.
 * Non-plain objects (Date, Decimal, Buffer) are returned by reference —
 * recursing into them would corrupt them. Shared traversal for both
 * `stripSupplierIdentity` and `stripInternalCostFields` below.
 */
function stripKeys<T>(payload: T, keys: Set<string>): T {
  if (payload === null || payload === undefined) return payload;
  if (Array.isArray(payload)) {
    return payload.map((entry) => stripKeys(entry, keys)) as unknown as T;
  }
  if (typeof payload !== "object") return payload;
  // Only recurse into plain objects; Date/Decimal/Buffer must pass through.
  const proto = Object.getPrototypeOf(payload);
  if (proto !== Object.prototype && proto !== null) return payload;

  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
    if (keys.has(key)) continue;
    out[key] = stripKeys(value, keys);
  }
  return out as T;
}

/** Recursively strip supplier identity. See `stripKeys` for traversal rules. */
export function stripSupplierIdentity<T>(payload: T): T {
  return stripKeys(payload, IDENTITY);
}

/** Recursively strip internal cost fields. See `stripKeys` for traversal rules. */
export function stripInternalCostFields<T>(payload: T): T {
  return stripKeys(payload, INTERNAL_COST);
}
