/**
 * Home-page numbers for suppliers and cabin factories, computed from the
 * list endpoints the portal already calls.
 *
 * Why not /traders/me/analytics: its revenue figures are built from
 * SubOrder.total / OrderItem.price — the CUSTOMER price, which includes the
 * platform margin. Suppliers must only ever see their own price, so "your
 * sales" is summed from SubOrder.internalPrice (the supplier price frozen at
 * assignment) here instead.
 *
 * Pure module (no React / axios) so it is unit-testable with tsx.
 */

export const PERIOD_OPTIONS = [7, 30, 90, 365] as const;
export type PeriodDays = (typeof PERIOD_OPTIONS)[number];

type Amount = number | string | null | undefined;

export interface HomeSubOrderItem {
  orderItem?: {
    itemId?: string | null;
    quantity?: number | null;
    internalSupplierPrice?: Amount;
    item?: { id?: string; name?: string | null; nameAr?: string | null } | null;
  } | null;
}

export interface HomeSubOrder {
  id: string;
  status: string;
  internalPrice?: Amount;
  createdAt: string;
  updatedAt?: string | null;
  assignedAt?: string | null;
  deliveredAt?: string | null;
  deliveryFailedAt?: string | null;
  order?: { orderNumber?: string | null } | null;
  subOrderItems?: HomeSubOrderItem[] | null;
}

export interface HomeListing {
  id: string;
  stock?: number | null;
  status?: string | null;
  item?: { id?: string; name?: string | null; nameAr?: string | null; minStock?: number | null } | null;
}

/** Sub-order statuses that mean the goods reached the customer. */
export const DELIVERED_SUB_ORDER_STATUSES = ["DELIVERED", "CASH_RECEIVED"] as const;

const DAY_MS = 86_400_000;

function toNumber(value: Amount): number {
  const n = typeof value === "string" ? Number(value) : value ?? 0;
  return Number.isFinite(n) ? (n as number) : 0;
}

function toTime(value: string | null | undefined): number | null {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? null : time;
}

export function periodStart(days: number, now: Date = new Date()): Date {
  return new Date(now.getTime() - days * DAY_MS);
}

/** What the supplier is owed for a sub-order: their price, never the customer's. */
export function supplierAmount(subOrder: HomeSubOrder): number {
  if (subOrder.internalPrice !== null && subOrder.internalPrice !== undefined && subOrder.internalPrice !== "") {
    return toNumber(subOrder.internalPrice);
  }
  return (subOrder.subOrderItems ?? []).reduce((total, row) => {
    const item = row.orderItem;
    return total + toNumber(item?.internalSupplierPrice) * toNumber(item?.quantity);
  }, 0);
}

export function isDelivered(status: string): boolean {
  return (DELIVERED_SUB_ORDER_STATUSES as readonly string[]).includes(status);
}

/** When the sub-order was delivered (falls back to its last update). */
function deliveredTime(subOrder: HomeSubOrder): number | null {
  return toTime(subOrder.deliveredAt) ?? toTime(subOrder.updatedAt) ?? toTime(subOrder.createdAt);
}

export interface SupplierSummary {
  /** ASSIGNED, oldest first. */
  toShip: HomeSubOrder[];
  inDeliveryCount: number;
  /** Delivered inside the period. */
  delivered: HomeSubOrder[];
  /** Sum of the supplier's own price over `delivered`. */
  sales: number;
}

export function summarizeSupplierOrders(
  subOrders: HomeSubOrder[],
  days: number,
  now: Date = new Date(),
): SupplierSummary {
  const since = periodStart(days, now).getTime();
  const toShip = subOrders
    .filter((s) => s.status === "ASSIGNED")
    .sort(
      (a, b) =>
        (toTime(a.assignedAt) ?? toTime(a.createdAt) ?? 0) - (toTime(b.assignedAt) ?? toTime(b.createdAt) ?? 0),
    );
  const delivered = subOrders.filter((s) => {
    if (!isDelivered(s.status)) return false;
    const time = deliveredTime(s);
    return time !== null && time >= since && time <= now.getTime();
  });
  return {
    toShip,
    inDeliveryCount: subOrders.filter((s) => s.status === "SHIPPED").length,
    delivered,
    sales: delivered.reduce((total, s) => total + supplierAmount(s), 0),
  };
}

export type Granularity = "day" | "week" | "month";

export function granularityFor(days: number): Granularity {
  if (days <= 31) return "day";
  if (days <= 120) return "week";
  return "month";
}

function bucketStart(time: number, granularity: Granularity): Date {
  const d = new Date(time);
  d.setHours(0, 0, 0, 0);
  if (granularity === "week") {
    // Weeks start on Saturday (Egyptian working week).
    const offset = (d.getDay() + 1) % 7;
    d.setDate(d.getDate() - offset);
  } else if (granularity === "month") {
    d.setDate(1);
  }
  return d;
}

function nextBucket(date: Date, granularity: Granularity): Date {
  const d = new Date(date);
  if (granularity === "day") d.setDate(d.getDate() + 1);
  else if (granularity === "week") d.setDate(d.getDate() + 7);
  else d.setMonth(d.getMonth() + 1);
  return d;
}

export interface SalesPoint {
  /** Bucket start (local midnight). */
  date: Date;
  amount: number;
  orders: number;
}

/** Continuous series (empty buckets are zero) of the supplier's delivered sales. */
export function buildSalesSeries(
  delivered: HomeSubOrder[],
  days: number,
  now: Date = new Date(),
): { granularity: Granularity; points: SalesPoint[] } {
  const granularity = granularityFor(days);
  const points = new Map<number, SalesPoint>();
  const end = now.getTime();
  for (
    let cursor = bucketStart(periodStart(days, now).getTime(), granularity);
    cursor.getTime() <= end;
    cursor = nextBucket(cursor, granularity)
  ) {
    points.set(cursor.getTime(), { date: cursor, amount: 0, orders: 0 });
  }
  for (const subOrder of delivered) {
    const time = deliveredTime(subOrder);
    if (time === null) continue;
    const point = points.get(bucketStart(time, granularity).getTime());
    if (!point) continue;
    point.amount += supplierAmount(subOrder);
    point.orders += 1;
  }
  return { granularity, points: [...points.values()] };
}

export interface TopProduct {
  itemId: string;
  name: string;
  nameAr: string | null;
  amount: number;
  quantity: number;
}

/** Best sellers by the supplier's own sales value. */
export function topProducts(delivered: HomeSubOrder[], limit = 5): TopProduct[] {
  const byItem = new Map<string, TopProduct>();
  for (const subOrder of delivered) {
    for (const row of subOrder.subOrderItems ?? []) {
      const orderItem = row.orderItem;
      const itemId = orderItem?.itemId ?? orderItem?.item?.id;
      if (!orderItem || !itemId) continue;
      const quantity = toNumber(orderItem.quantity);
      const entry = byItem.get(itemId) ?? {
        itemId,
        name: orderItem.item?.name ?? "",
        nameAr: orderItem.item?.nameAr ?? null,
        amount: 0,
        quantity: 0,
      };
      entry.amount += toNumber(orderItem.internalSupplierPrice) * quantity;
      entry.quantity += quantity;
      byItem.set(itemId, entry);
    }
  }
  return [...byItem.values()]
    .filter((p) => p.quantity > 0)
    .sort((a, b) => b.amount - a.amount || b.quantity - a.quantity)
    .slice(0, limit);
}

/** Live listings that are out of stock or below the item's minimum, emptiest first. */
export function lowStockListings(listings: HomeListing[]): HomeListing[] {
  return listings
    .filter((l) => {
      if (l.status && l.status !== "ACTIVE") return false;
      const stock = toNumber(l.stock);
      const min = toNumber(l.item?.minStock);
      return stock <= 0 || (min > 0 && stock < min);
    })
    .sort((a, b) => toNumber(a.stock) - toNumber(b.stock));
}

export interface OfferDeadline {
  respondBy?: string | null;
}

/** Earliest future (or most overdue) reply deadline among open offers. */
export function nearestDeadline(offers: OfferDeadline[]): string | null {
  let best: { value: string; time: number } | null = null;
  for (const offer of offers) {
    const time = toTime(offer.respondBy);
    if (time === null || !offer.respondBy) continue;
    if (!best || time < best.time) best = { value: offer.respondBy, time };
  }
  return best?.value ?? null;
}

export interface PriceBookLike {
  groups?: Array<{ pricedCount?: number | null; totalCount?: number | null }> | null;
}

/** Priced/total options across the factory's price book. */
export function priceBookCompleteness(book: PriceBookLike | null | undefined): { priced: number; total: number } {
  return (book?.groups ?? []).reduce(
    (acc, group) => ({
      priced: acc.priced + toNumber(group.pricedCount),
      total: acc.total + toNumber(group.totalCount),
    }),
    { priced: 0, total: 0 },
  );
}
