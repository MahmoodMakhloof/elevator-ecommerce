import type { CabinDepositStatus } from "./types";

/**
 * A cabin order as floors (FloorIndicator): التصميم · العربون · التصنيع ·
 * الشحن · الاستلام. The factory's job ends at delivery; installation is done
 * by the customer's own technician or company (owner decision, 2026-12-06),
 * so it is not a floor of the order.
 *
 * From the real order fields only (mirrors the business app's
 * features/factory/OrderProgress.tsx):
 *  - PENDING, deposit due or in review          → العربون (1)
 *  - PENDING with the deposit settled, CONFIRMED,
 *    PROCESSING                                  → التصنيع (2)
 *  - SHIPPED                                     → الشحن (3)
 *  - DELIVERED / COMPLETED                       → every floor done (5)
 * The design floor is done once an order exists. Cancelled, rejected or
 * unknown states return null: the page shows the status badge instead.
 */
export const CABIN_FLOORS = [
  { key: "design", ar: "التصميم", en: "Design" },
  { key: "deposit", ar: "العربون", en: "Deposit" },
  { key: "build", ar: "التصنيع", en: "Manufacturing" },
  { key: "shipping", ar: "الشحن", en: "Shipping" },
  { key: "delivered", ar: "الاستلام", en: "Delivered" },
] as const;

const DEPOSIT_DONE: readonly CabinDepositStatus[] = ["CONFIRMED", "SETTLED", "NOT_REQUIRED", "WAIVED"];

/** 0-based floor waiting now (CABIN_FLOORS.length = all done), or null when there is no progress to show. */
export function cabinFloor(order: { status: string; depositStatus?: CabinDepositStatus | null }): number | null {
  switch (order.status?.toUpperCase()) {
    case "PENDING":
      return order.depositStatus && DEPOSIT_DONE.includes(order.depositStatus) ? 2 : 1;
    case "CONFIRMED":
    case "PROCESSING":
      return 2;
    case "SHIPPED":
      return 3;
    case "DELIVERED":
    case "COMPLETED":
      return CABIN_FLOORS.length;
    default:
      return null;
  }
}

/** After delivery the customer's technician installs the cabin: offer the request. */
export function cabinNeedsInstaller(status: string): boolean {
  const s = status?.toUpperCase();
  return s === "SHIPPED" || s === "DELIVERED" || s === "COMPLETED";
}
