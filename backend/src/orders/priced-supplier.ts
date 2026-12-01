/**
 * One supplier choice (docs/STORE.md "One supplier choice").
 *
 * The customer price is computed by the pricing engine on ONE supplier (its
 * `selectedSupplierId`). Checkout planning and sub-order assignment used to
 * pick suppliers by their own rules (one supplier for the whole cart, most
 * items per trader), so the supplier who actually got the job — and the real
 * margin — could differ from the one the price was built on.
 *
 * With `assignment_prefer_priced_supplier` on (default), both steps try the
 * priced supplier first and fall back to the older strategies only for lines
 * it cannot take (out of stock, gated, over the price ceiling). Rejections and
 * timeouts keep using the existing reassignment flows. Every order records
 * the margin the price implied (`displayedMargin`) next to what assignment
 * produced, for the admin margin report.
 *
 * Pure functions; specs in priced-supplier.spec.ts.
 */

export const PREFER_PRICED_SUPPLIER_KEY = 'assignment_prefer_priced_supplier';

/** "true"/"1"/"yes"/"on" → true, "false"/"0"/"no"/"off" → false, anything else → fallback. */
export function parseFlag(raw: string | null | undefined, fallback: boolean): boolean {
  if (raw === null || raw === undefined) return fallback;
  const v = String(raw).trim().toLowerCase();
  if (['true', '1', 'yes', 'on'].includes(v)) return true;
  if (['false', '0', 'no', 'off'].includes(v)) return false;
  return fallback;
}

/** Reads a boolean system setting; a failed read means the fallback, never a crash. */
export async function readFlag(
  prisma: { systemSetting: { findUnique: (args: any) => Promise<{ value: string } | null> } },
  key: string,
  fallback: boolean,
): Promise<boolean> {
  try {
    const row = await prisma.systemSetting.findUnique({ where: { key } });
    return parseFlag(row?.value, fallback);
  } catch {
    return fallback;
  }
}

export interface PlanLine {
  itemId: string;
  quantity: number;
}

/**
 * Checkout: keep each line on its priced supplier when that supplier has a
 * viable listing (the caller already filtered `viable` by stock, supplier
 * status and price ceiling). Lines without one are returned in `rest` for the
 * regular planner.
 */
export function pickPricedSuppliers<L extends { itemId: string; supplierId: string }>(
  lines: PlanLine[],
  pricedSupplierByItem: Map<string, string | null | undefined>,
  viable: L[],
): { picked: Map<string, L>; rest: PlanLine[] } {
  const picked = new Map<string, L>();
  const rest: PlanLine[] = [];
  for (const line of lines) {
    const supplierId = pricedSupplierByItem.get(line.itemId);
    const listing = supplierId
      ? viable.find((l) => l.itemId === line.itemId && l.supplierId === supplierId)
      : undefined;
    if (listing) picked.set(line.itemId, listing);
    else rest.push(line);
  }
  return { picked, rest };
}

export interface AssignableOrderItem {
  id: string;
  itemId: string | null;
  quantity: number;
  /** Reserved at checkout (planned priced-first), else the priced supplier. */
  preferredSupplierId: string | null;
}

export interface PreferredGrouping {
  traderId: string;
  orderItemIds: string[];
  itemIds: string[];
}

/**
 * Sub-orders: group order items under their preferred supplier when that
 * supplier is still eligible (gated listing with enough physical stock —
 * units reserved for this very order are part of `stock`). Items whose
 * supplier is not eligible any more go to `rest` for the regular grouping.
 */
export function groupByPreferredSupplier<I extends AssignableOrderItem>(
  items: I[],
  eligible: Array<{ itemId: string; supplierId: string; stock: number }>,
): { groups: PreferredGrouping[]; rest: I[] } {
  const byTrader = new Map<string, PreferredGrouping>();
  const rest: I[] = [];
  for (const item of items) {
    const supplierId = item.preferredSupplierId;
    const ok =
      !!item.itemId &&
      !!supplierId &&
      eligible.some((l) => l.itemId === item.itemId && l.supplierId === supplierId && (l.stock ?? 0) >= item.quantity);
    if (!ok) {
      rest.push(item);
      continue;
    }
    const g = byTrader.get(supplierId!) ?? { traderId: supplierId!, orderItemIds: [], itemIds: [] };
    g.orderItemIds.push(item.id);
    g.itemIds.push(item.itemId!);
    byTrader.set(supplierId!, g);
  }
  return { groups: [...byTrader.values()], rest };
}

const n = (v: unknown): number => {
  const x = Number((v as { toString?: () => string })?.toString?.() ?? v);
  return Number.isFinite(x) ? x : 0;
};

/**
 * Σ (unit price after discounts − priced supplier's unit price) × qty. Lines
 * with no priced supplier (should not happen) count at their planned cost.
 */
export function displayedMarginOf(
  lines: Array<{ price: unknown; quantity: number; pricedSupplierPrice?: unknown; internalSupplierPrice?: unknown }>,
): number {
  const total = lines.reduce((acc, l) => {
    const cost = l.pricedSupplierPrice ?? l.internalSupplierPrice ?? 0;
    return acc + (n(l.price) - n(cost)) * l.quantity;
  }, 0);
  return Math.round(total * 100) / 100;
}

export interface MarginRow {
  displayedMargin: number | null;
  checkoutMargin: number | null;
  actualMargin: number | null;
  /** actual − displayed (negative = the assignment cost Montra margin). */
  difference: number | null;
  supplierChanged: boolean;
  /** Montra loses money on this order (actual, displayed or any held sub-order margin < 0). */
  negativeMargin: boolean;
}

/**
 * Displayed vs actual margin for one order. Actual = Σ adminMargin of sub-orders
 * a trader holds (cancelled/rejected ones excluded); null until one is assigned.
 */
export function marginRow(order: {
  displayedMargin?: unknown;
  adminMargin?: unknown;
  orderItems?: Array<{ pricedSupplierId?: string | null; reservedSupplierId?: string | null }>;
  subOrders?: Array<{ status: string; traderId: string | null; adminMargin?: unknown; itemSupplierIds?: string[] }>;
}): MarginRow {
  const displayed = order.displayedMargin === null || order.displayedMargin === undefined ? null : n(order.displayedMargin);
  const active = (order.subOrders ?? []).filter((s) => s.traderId && s.status !== 'CANCELLED' && s.status !== 'REJECTED');
  const actual = active.length ? Math.round(active.reduce((a, s) => a + n(s.adminMargin), 0) * 100) / 100 : null;
  const pricedIds = new Set((order.orderItems ?? []).map((i) => i.pricedSupplierId).filter(Boolean) as string[]);
  const supplierChanged =
    active.some((s) => !pricedIds.has(s.traderId!)) ||
    (order.orderItems ?? []).some((i) => i.pricedSupplierId && i.reservedSupplierId && i.pricedSupplierId !== i.reservedSupplierId);
  return {
    displayedMargin: displayed,
    checkoutMargin: order.adminMargin === null || order.adminMargin === undefined ? null : n(order.adminMargin),
    actualMargin: actual,
    difference: displayed !== null && actual !== null ? Math.round((actual - displayed) * 100) / 100 : null,
    supplierChanged,
    negativeMargin:
      (actual !== null && actual < 0) ||
      (displayed !== null && displayed < 0) ||
      active.some((s) => s.adminMargin !== null && s.adminMargin !== undefined && n(s.adminMargin) < 0),
  };
}

/**
 * Price lock (docs/STORE.md "One supplier choice"), owner decision 2026-12-01:
 * the supplier the price was computed on is paid the LOWER of the price
 * recorded at checkout (`pricedSupplierPrice`) and its current listing.
 * Raised since checkout → capped at the checkout price (the customer price was
 * built on it; Montra's margin must not shrink or go negative silently), shown
 * to the supplier as «السعر المتفق عليه وقت الطلب». Lowered since → it is paid
 * its current, lower price. Any other supplier is paid its current listing.
 */
export const AGREED_PRICE_LABEL_AR = 'السعر المتفق عليه وقت الطلب';

export function lockedUnitCost(
  line: { pricedSupplierId?: string | null; pricedSupplierPrice?: unknown },
  traderId: string | null | undefined,
  listingPrice: unknown,
): { unit: number; locked: boolean; listingPrice: number; lockedPrice: number | null } {
  const listing = n(listingPrice);
  const lockedPrice =
    line.pricedSupplierPrice === null || line.pricedSupplierPrice === undefined ? null : n(line.pricedSupplierPrice);
  const isPriced = !!traderId && !!line.pricedSupplierId && line.pricedSupplierId === traderId && lockedPrice !== null && lockedPrice > 0;
  // `locked` = the checkout price was applied because the listing is higher.
  const capped = isPriced && listing > lockedPrice!;
  return { unit: capped ? lockedPrice! : listing, locked: capped, listingPrice: listing, lockedPrice };
}
