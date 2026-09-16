import { OrderStatus } from '@prisma/client';

export interface DeriveOrderStatusInput {
  /** The order's status right now; returned when nothing decides otherwise. */
  current: OrderStatus;
  /** Status of every sub-order belonging to the order. */
  subOrderStatuses: readonly string[];
  /** True when some order item has no live (non-rejected/cancelled) sub-order. */
  hasUnassignedItems: boolean;
}

/**
 * The customer-facing status of an order, derived from its sub-orders.
 *
 * Rejected and cancelled sub-orders are ignored; the rest are "active". Checks
 * run from most to least advanced, so an order never reports an earlier stage
 * while any part of it has moved further on:
 *
 *   all delivered                                  → DELIVERED
 *   only delivered/failed, at least one failed     → DELIVERY_FAILED
 *   only shipped/delivered/failed                  → SHIPPED
 *   any sub-order assigned or beyond               → PROCESSING
 *   only confirmed/assigned                        → CONFIRMED
 *   any still pending (awaiting payment)           → CONFIRMED
 *
 * DELIVERY_FAILED had no branch before, so an order whose only sub-order failed
 * kept showing "Shipped", and a failure beside an in-transit sub-order dropped
 * the order back to PROCESSING.
 */
export function deriveOrderStatus({
  current,
  subOrderStatuses,
  hasUnassignedItems,
}: DeriveOrderStatusInput): OrderStatus {
  if (subOrderStatuses.length === 0) return current;

  const count = (status: string) =>
    subOrderStatuses.filter((s) => s === status).length;

  const active =
    subOrderStatuses.length - count('REJECTED') - count('CANCELLED');

  if (active === 0) {
    // Everything was turned down. Items without a live sub-order can still be
    // reassigned, so the order stays open for that; otherwise it is over.
    return hasUnassignedItems ? OrderStatus.CONFIRMED : OrderStatus.CANCELLED;
  }

  const delivered = count('DELIVERED');
  const failed = count('DELIVERY_FAILED');
  const shipped = count('SHIPPED');

  if (delivered === active) return OrderStatus.DELIVERED;
  if (failed > 0 && delivered + failed === active) {
    return OrderStatus.DELIVERY_FAILED;
  }
  if (shipped + delivered + failed === active) return OrderStatus.SHIPPED;

  const inProgress =
    count('ASSIGNED') +
    count('ACCEPTED') + // deprecated, kept for old rows
    count('RE_SCHEDULED') +
    shipped +
    delivered +
    failed;
  if (inProgress > 0) return OrderStatus.PROCESSING;

  if (count('CONFIRMED') + count('ASSIGNED') === active) {
    return OrderStatus.CONFIRMED;
  }
  if (count('PENDING') > 0) return OrderStatus.CONFIRMED;

  return current;
}
