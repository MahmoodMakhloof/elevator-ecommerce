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
  /** Wallet part of the hold: a WAIVED hold keeps it as already paid (not collected at the door). */
  walletPaidAmount?: DecimalLike | null;
}

/** Prisma select for OrderPaymentFields. */
export const ORDER_PAYMENT_SELECT = {
  paymentMethod: true,
  depositPercent: true,
  depositStatus: true,
  depositAmount: true,
  paymentStatus: true,
  total: true,
  walletPaidAmount: true,
} as const;

const isPartialDeposit = (percent: DecimalLike | null | undefined): boolean => {
  const p = toDecimal(percent ?? 0);
  return p.gt(0) && p.lt(1);
};

/**
 * True when a courier/supplier collects cash from the customer on delivery:
 * a historical COD order, a bank-transfer DEPOSIT order (balance at the
 * door), or a bank-transfer order an admin waived — FULL or DEPOSIT, it makes
 * no difference once waived: nothing was actually collected by the platform,
 * so the courier collects the whole lot.
 */
export function collectsCashOnDelivery(
  order: Pick<OrderPaymentFields, "paymentMethod" | "depositPercent" | "depositStatus">,
): boolean {
  if (order.paymentMethod === "CASH_ON_DELIVERY") return true;
  if (order.paymentMethod !== "BANK_TRANSFER") return false;
  return isPartialDeposit(order.depositPercent) || order.depositStatus === "WAIVED";
}

/** collectsCashOnDelivery as a Prisma filter on Order. */
export const COLLECTS_CASH_ORDER_WHERE: Prisma.OrderWhereInput = {
  OR: [
    { paymentMethod: "CASH_ON_DELIVERY" },
    { paymentMethod: "BANK_TRANSFER", depositPercent: { gt: 0, lt: 1 } },
    { paymentMethod: "BANK_TRANSFER", depositStatus: "WAIVED" },
  ],
};

/**
 * True when handing over the last parcel is what completes the payment: a
 * historical COD order, a DEPOSIT order whose balance is paid at the door, or
 * a held order an admin waived (the courier collected the lot).
 */
export function settlesOnDelivery(order: OrderPaymentFields): boolean {
  if (order.paymentStatus === "PAID") return false;
  // collectsCashOnDelivery already reads a waived bank transfer as "the
  // courier collects the lot", so this collapses to just that check.
  return collectsCashOnDelivery(order);
}

/**
 * What the customer still pays at the door: the total minus a CONFIRMED
 * deposit, or nothing for an order already paid by transfer. Products only:
 * unlike computeSupplierView's amountToCollectFromCustomer it excludes the
 * per-shipment shipping fees, which the courier collects separately against
 * each shipment's own shipping invoice.
 */
export function amountDueOnDelivery(order: OrderPaymentFields): Decimal {
  if (order.paymentStatus === "PAID" && !collectsCashOnDelivery(order)) return toDecimal(0);
  const total = toDecimal(order.total ?? 0);
  // An admin WAIVE of a hold partly paid from the wallet: that part stays
  // paid (the platform holds it) and is deducted from the cash at the door.
  const held =
    order.depositStatus === "CONFIRMED"
      ? toDecimal(order.depositAmount ?? 0)
      : order.depositStatus === "WAIVED"
        ? toDecimal(order.walletPaidAmount ?? 0)
        : toDecimal(0);
  return round2(Decimal.max(total.minus(held), 0));
}
