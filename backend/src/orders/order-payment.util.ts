import { Prisma } from "@prisma/client";
import { Decimal, DecimalLike, round2, toDecimal } from "../common/money.util";

/**
 * Who hands over cash at the door, and how much. There is no cash on delivery
 * for new orders, but a DEPOSIT order's balance is still collected by the
 * courier/supplier, exactly like a historical COD order. Every place that used
 * to test `paymentMethod === "CASH_ON_DELIVERY"` for "the supplier collected
 * cash" asks these helpers instead.
 */
export interface OrderPaymentFields {
  paymentMethod: string | null | undefined;
  depositPercent?: DecimalLike | null;
  depositStatus?: string | null;
  depositAmount?: DecimalLike | null;
  paymentStatus?: string | null;
  total?: DecimalLike | null;
}

/** Prisma select for OrderPaymentFields. */
export const ORDER_PAYMENT_SELECT = {
  paymentMethod: true,
  depositPercent: true,
  depositStatus: true,
  depositAmount: true,
  paymentStatus: true,
  total: true,
} as const;

const isPartialDeposit = (percent: DecimalLike | null | undefined): boolean => {
  const p = toDecimal(percent ?? 0);
  return p.gt(0) && p.lt(1);
};

/** True when a courier/supplier collects cash from the customer on delivery. */
export function collectsCashOnDelivery(
  order: Pick<OrderPaymentFields, "paymentMethod" | "depositPercent">,
): boolean {
  if (order.paymentMethod === "CASH_ON_DELIVERY") return true;
  return order.paymentMethod === "BANK_TRANSFER" && isPartialDeposit(order.depositPercent);
}

/** collectsCashOnDelivery as a Prisma filter on Order. */
export const COLLECTS_CASH_ORDER_WHERE: Prisma.OrderWhereInput = {
  OR: [
    { paymentMethod: "CASH_ON_DELIVERY" },
    { paymentMethod: "BANK_TRANSFER", depositPercent: { gt: 0, lt: 1 } },
  ],
};

/**
 * True when handing over the last parcel is what completes the payment: a
 * historical COD order, a DEPOSIT order whose balance is paid at the door, or
 * a held order an admin waived (the courier collected the lot).
 */
export function settlesOnDelivery(order: OrderPaymentFields): boolean {
  if (order.paymentStatus === "PAID") return false;
  return collectsCashOnDelivery(order) || order.depositStatus === "WAIVED";
}

/**
 * What the customer still pays at the door: the total minus a CONFIRMED
 * deposit, or nothing for an order already paid by transfer. Mirrors
 * computeSupplierView's amountToCollectFromCustomer at order level.
 */
export function amountDueOnDelivery(order: OrderPaymentFields): Decimal {
  if (order.paymentStatus === "PAID" && !collectsCashOnDelivery(order)) return toDecimal(0);
  const total = toDecimal(order.total ?? 0);
  const held = order.depositStatus === "CONFIRMED" ? toDecimal(order.depositAmount ?? 0) : toDecimal(0);
  return round2(Decimal.max(total.minus(held), 0));
}
