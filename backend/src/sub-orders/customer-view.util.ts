import {
  stripInternalCostFields,
  stripSupplierIdentity,
} from "../common/supplier-privacy";

/**
 * Fulfillment bookkeeping that is neither identity nor cost but still has no
 * business in a customer payload: the assignment trail (it names every
 * supplier that ever held the sub-order), why a supplier turned it down, the
 * supplier's origin section, and the commission ledger.
 */
export const CUSTOMER_HIDDEN_FULFILLMENT_FIELDS = [
  "assignmentHistory",
  "assignments",
  // Why a supplier was chosen (supplier selection) — internal.
  "selection",
  "rejectionReason",
  "rejectionCount",
  "rejectedAt",
  "sourceSectionId",
  "sourceSection",
  "commissionRecords",
  "commissionRecord",
  "stockDecremented",
  "stockReservedAtCheckout",
  "depositConfirmedBy",
];

/**
 * Recursively drop every key in `keys`. Same traversal rules as the
 * supplier-privacy strippers: only plain objects and arrays are rebuilt, so
 * Date / Decimal values pass through untouched.
 */
export function stripKeysDeep<T>(payload: T, keys: ReadonlySet<string>): T {
  if (payload === null || payload === undefined) return payload;
  if (Array.isArray(payload)) {
    return payload.map((entry) => stripKeysDeep(entry, keys)) as unknown as T;
  }
  if (typeof payload !== "object") return payload;
  const proto = Object.getPrototypeOf(payload);
  if (proto !== Object.prototype && proto !== null) return payload;

  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
    if (keys.has(key)) continue;
    out[key] = stripKeysDeep(value, keys);
  }
  return out as T;
}

/**
 * The single customer-bound shaping step for marketplace fulfillment rows
 * (sub-orders, returns, delivery notes): supplier identity, supplier cost and
 * platform margin, plus the fulfillment-internal keys above — and any
 * caller-specific `extraKeys` — are removed at every depth.
 */
export function toCustomerSafe<T>(payload: T, extraKeys: readonly string[] = []): T {
  const keys = new Set([...CUSTOMER_HIDDEN_FULFILLMENT_FIELDS, ...extraKeys]);
  return stripKeysDeep(
    stripInternalCostFields(stripSupplierIdentity(payload)),
    keys
  );
}

/** Customer view of one sub-order (GET /sub-orders/:id, /sub-orders/order/:id). */
export function toCustomerSubOrderView<T>(subOrder: T): T {
  return toCustomerSafe(subOrder);
}
