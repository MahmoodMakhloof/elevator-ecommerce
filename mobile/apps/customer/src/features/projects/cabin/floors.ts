/**
 * A cabin order as floors (core FloorIndicator): التصميم · العربون · التصنيع ·
 * الشحن · الاستلام. Port of the web frontend-client/lib/cabin/floors.ts (keep
 * the two in step). The factory's job ends at delivery; installation is done
 * by the customer's own technician or company (owner decision 2026-12-06), so
 * it is not a floor of the order.
 *  - PENDING, deposit due or in review          → العربون (1)
 *  - PENDING with the deposit settled, CONFIRMED,
 *    PROCESSING                                  → التصنيع (2)
 *  - SHIPPED                                     → الشحن (3)
 *  - DELIVERED / COMPLETED                       → every floor done (5)
 * Cancelled, rejected or unknown states return null: the screen shows the status badge only.
 * Pure (no imports) so `cabin-floors.test.mjs` runs on plain node.
 */

export const CABIN_FLOOR_KEYS = ['design', 'deposit', 'build', 'shipping', 'delivered'] as const;
export type CabinFloorKey = (typeof CABIN_FLOOR_KEYS)[number];

const DEPOSIT_DONE: readonly string[] = ['CONFIRMED', 'SETTLED', 'NOT_REQUIRED', 'WAIVED'];

/** 0-based floor waiting now (CABIN_FLOOR_KEYS.length = all done), or null when there is no progress to show. */
export function cabinFloor(order: { status: string; depositStatus?: string | null }): number | null {
  switch (order.status?.toUpperCase()) {
    case 'PENDING':
      return order.depositStatus && DEPOSIT_DONE.includes(order.depositStatus) ? 2 : 1;
    case 'CONFIRMED':
    case 'PROCESSING':
      return 2;
    case 'SHIPPED':
      return 3;
    case 'DELIVERED':
    case 'COMPLETED':
      return CABIN_FLOOR_KEYS.length;
    default:
      return null;
  }
}

/** Once shipped the customer's own technician installs the cabin: offer the open-market request. */
export function cabinNeedsInstaller(status: string): boolean {
  const s = status?.toUpperCase();
  return s === 'SHIPPED' || s === 'DELIVERED' || s === 'COMPLETED';
}
