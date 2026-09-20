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
];

const IDENTITY = new Set(SUPPLIER_IDENTITY_FIELDS);

/**
 * Recursively strip supplier identity. Non-plain objects (Date, Decimal,
 * Buffer) are returned by reference — recursing into them would corrupt them.
 */
export function stripSupplierIdentity<T>(payload: T): T {
  if (payload === null || payload === undefined) return payload;
  if (Array.isArray(payload)) {
    return payload.map((entry) => stripSupplierIdentity(entry)) as unknown as T;
  }
  if (typeof payload !== "object") return payload;
  // Only recurse into plain objects; Date/Decimal/Buffer must pass through.
  const proto = Object.getPrototypeOf(payload);
  if (proto !== Object.prototype && proto !== null) return payload;

  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
    if (IDENTITY.has(key)) continue;
    out[key] = stripSupplierIdentity(value);
  }
  return out as T;
}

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
  "reservedSupplierId",
];

const INTERNAL_COST = new Set(INTERNAL_COST_FIELDS);

/** Recursively strip internal cost fields. Same traversal rules as above. */
export function stripInternalCostFields<T>(payload: T): T {
  if (payload === null || payload === undefined) return payload;
  if (Array.isArray(payload)) {
    return payload.map((entry) => stripInternalCostFields(entry)) as unknown as T;
  }
  if (typeof payload !== "object") return payload;
  const proto = Object.getPrototypeOf(payload);
  if (proto !== Object.prototype && proto !== null) return payload;

  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
    if (INTERNAL_COST.has(key)) continue;
    out[key] = stripInternalCostFields(value);
  }
  return out as T;
}
