/**
 * A cabin order as five floors: التصميم · العربون · التصنيع · الشحن · الاستلام
 * (same mapping as the business app, mobile/apps/business/src/features/factory/OrderProgress.tsx).
 *  - an offer not accepted yet → 0 (the factory reviews the design);
 *  - PENDING with the deposit still due / in review → 1; deposit settled → 2;
 *  - CONFIRMED / PROCESSING → 2; SHIPPED → 3;
 *  - DELIVERED → 5 = every floor done: the factory's job ends at delivery (owner decision
 *    2026-12-06: installation is done by the customer's own technician or company).
 * null = no progress to show (cancelled, failed delivery).
 */
export const CABIN_FLOORS = ["design", "deposit", "build", "shipping", "delivered"] as const;

const DEPOSIT_DONE = ["CONFIRMED", "SETTLED", "NOT_REQUIRED", "WAIVED"];

export function cabinFloor(order: { status: string; depositStatus?: string | null }, isOffer = false): number | null {
  if (isOffer) return 0;
  switch (order.status) {
    case "PENDING":
      return DEPOSIT_DONE.includes(order.depositStatus ?? "") ? 2 : 1;
    case "CONFIRMED":
    case "PROCESSING":
      return 2;
    case "SHIPPED":
      return 3;
    case "DELIVERED":
      return CABIN_FLOORS.length;
    default:
      return null;
  }
}
