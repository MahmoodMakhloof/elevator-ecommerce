import { Decimal, DecimalLike, round2, toDecimal } from "../common/money.util";
import { collectsCashOnDelivery, OrderPaymentFields } from "../orders/order-payment.util";
import { toSupplierAddress } from "../common/supplier-address.util";
import { AGREED_PRICE_LABEL_AR } from "../orders/priced-supplier";

/**
 * What a supplier (or cabin manufacturer) is allowed to see about the money on
 * one sub-order. Owner decision: suppliers never see the platform's margin or
 * margin %. They see what they are owed (their own listing price) and how much
 * cash to collect from the customer at the door.
 */
export interface SupplierView {
  /** Supplier price total for this sub-order — what the platform owes them. */
  amountOwedToSupplier: number;
  /** Cash the supplier must collect from the customer on delivery. */
  amountToCollectFromCustomer: number;
  /**
   * Share of the customer's platform-held deposit/prepayment allocated here.
   * INTERNAL ONLY (commission accrual): when the order is fully prepaid this
   * equals the customer's total, so it must never reach a supplier — use
   * toSupplierFacingView() on every payload that leaves the API.
   */
  depositHeldByPlatform: number;
  /** Shipping fee the courier collects for this shipment (supplier's money). */
  deliveryFee: number;
}

export interface SupplierViewInput {
  subOrder: {
    /** Customer-facing items total of the sub-order (excludes shipping). */
    total: DecimalLike | null | undefined;
    shippingCost: DecimalLike | null | undefined;
    internalPrice: DecimalLike | null | undefined;
    /** Supplier-collected shipping fee; never in the deposit maths. */
    deliveryFee?: DecimalLike | null;
    /** Sub-order status: a CANCELLED shipment's fee is never collected. */
    status?: string | null;
  };
  order: Pick<OrderPaymentFields, "paymentMethod" | "paymentStatus" | "depositAmount"> & {
    /** Customer-facing order total (items + shipping, after discounts). */
    total: DecimalLike | null | undefined;
    /**
     * Required, not optional: collectsCashOnDelivery reads this to tell a
     * bank-transfer DEPOSIT order (balance still collected at the door) from
     * a fully prepaid one. A caller whose Prisma select forgets this field
     * must fail tsc, not silently read a PAID DEPOSIT order as prepaid and
     * tell the courier to collect nothing.
     */
    depositPercent: DecimalLike | null;
    /**
     * Required, not optional: a FULL order an admin waived from
     * /dashboard/order-deposits is collected in cash at the door exactly
     * like a DEPOSIT order, not "fully prepaid" — the platform never
     * actually holds that money. A caller that forgets this field must fail
     * tsc, not silently tell the courier there is nothing to collect.
     */
    depositStatus: string | null;
    /**
     * Part of the hold the customer paid from the wallet. Read only when an
     * admin WAIVED the hold: the platform still holds that part, so the
     * courier collects the rest and the supplier sees it as already paid
     * (docs/STORE.md "Waived hold with a wallet part"). Optional: callers
     * without it (project orders) never have a wallet part.
     */
    walletPaidAmount?: DecimalLike | null;
  };
}

/** Deposit statuses meaning the money is actually sitting in the platform account. */
const HELD_DEPOSIT_STATUSES = new Set(["CONFIRMED", "SETTLED"]);

/** Gateway methods that were always fully prepaid (historical orders only). */
const PREPAID_METHODS = new Set(["CARD", "MOBILE_WALLET"]);

const dec = (v: DecimalLike | null | undefined): Decimal => toDecimal(v ?? 0);

/**
 * Allocate an order-level deposit to one sub-order proportionally to that
 * sub-order's customer-facing total (items + shipping) over the order total.
 *
 *   share = deposit × subOrderCustomerTotal / orderTotal, clamped to [0, subOrderCustomerTotal]
 *
 * The order total is the denominator (not the sum of the sibling sub-orders)
 * because sub-orders can be created one at a time; dividing by a partial sum
 * would over-allocate the deposit to the first ones.
 */
export function allocateDepositShare(
  depositAmount: DecimalLike | null | undefined,
  subOrderCustomerTotal: DecimalLike | null | undefined,
  orderTotal: DecimalLike | null | undefined
): Decimal {
  const deposit = dec(depositAmount);
  const part = dec(subOrderCustomerTotal);
  const whole = dec(orderTotal);
  if (deposit.lte(0) || part.lte(0) || whole.lte(0)) return toDecimal(0);
  const share = deposit.times(part).div(whole);
  return round2(Decimal.min(share, part));
}

export function computeSupplierView({ subOrder, order }: SupplierViewInput): SupplierView {
  const customerTotal = dec(subOrder.total).plus(dec(subOrder.shippingCost));
  const held = HELD_DEPOSIT_STATUSES.has(String(order.depositStatus ?? ""))
    ? dec(order.depositAmount)
    : order.depositStatus === "WAIVED"
      ? dec(order.walletPaidAmount)
      : toDecimal(0);
  const depositShare = allocateDepositShare(held, customerTotal, order.total);

  const method = String(order.paymentMethod ?? "");
  const fullyPrepaid =
    PREPAID_METHODS.has(method) ||
    // A transfer that covered the whole order. An order whose balance is
    // collected at the door (COD, or a bank-transfer DEPOSIT) never is, even
    // after delivery marks it PAID. An order with no recorded method is never
    // treated as prepaid: the platform only holds money it can point to.
    (method !== "" &&
      order.paymentStatus === "PAID" &&
      !collectsCashOnDelivery({
        paymentMethod: method,
        depositPercent: order.depositPercent,
        depositStatus: order.depositStatus,
      }));

  // A cancelled shipment never reaches the door, so its fee is not collected.
  const deliveryFee =
    subOrder.status === "CANCELLED" ? toDecimal(0) : dec(subOrder.deliveryFee);
  const toCollect = (fullyPrepaid
    ? toDecimal(0)
    : Decimal.max(customerTotal.minus(depositShare), 0)
  ).plus(deliveryFee);

  return {
    amountOwedToSupplier: round2(dec(subOrder.internalPrice)).toNumber(),
    amountToCollectFromCustomer: round2(toCollect).toNumber(),
    depositHeldByPlatform: (fullyPrepaid ? round2(customerTotal) : depositShare).toNumber(),
    deliveryFee: round2(deliveryFee).toNumber(),
  };
}

/**
 * The money view as it may leave the API for a supplier / cabin factory:
 * depositHeldByPlatform (a customer-side amount that equals the customer's
 * total on a prepaid order) is replaced by a boolean. The only amounts left
 * are the supplier's own price, the cash to collect at the door and the fee.
 */
export type SupplierFacingView = Omit<SupplierView, "depositHeldByPlatform"> & {
  /** The customer already paid the platform (all or part); no amount exposed. */
  customerPaidPlatform: boolean;
};

export function toSupplierFacingView(view: SupplierView): SupplierFacingView {
  const { depositHeldByPlatform, ...safe } = view;
  return { ...safe, customerPaidPlatform: depositHeldByPlatform > 0 };
}

/** Prisma select for the order fields a supplier may see on their sub-order. */
export const TRADER_ORDER_SELECT = {
  id: true,
  orderNumber: true,
  createdAt: true,
  status: true,
  paymentMethod: true,
  paymentStatus: true,
  total: true, // used only to allocate the deposit; stripped before responding
  depositStatus: true,
  depositAmount: true,
  depositPercent: true,
  walletPaidAmount: true, // a waived hold's wallet part is already paid
  notes: true,
  shippingAddress: true,
  user: { select: { name: true, phone: true } },
} as const;

/** Prisma include for a sub-order as shown to its supplier. */
export const TRADER_SUB_ORDER_INCLUDE = {
  order: { select: TRADER_ORDER_SELECT },
  // Why this supplier got the order (supplier selection). Only the reason
  // code of the live assignment — never other suppliers' rows or notes.
  assignmentHistory: {
    orderBy: { assignedAt: "desc" },
    take: 1,
    select: { traderId: true, status: true, selectionReason: true },
  },
  subOrderItems: {
    select: {
      id: true,
      orderItemId: true,
      orderItem: {
        select: {
          id: true,
          itemId: true,
          quantity: true,
          internalSupplierPrice: true,
          // Price lock: the priced supplier is paid its checkout price.
          pricedSupplierId: true,
          pricedSupplierPrice: true,
          item: {
            select: { id: true, name: true, nameAr: true, images: true },
          },
        },
      },
    },
  },
} as const;

/**
 * Shape a sub-order (loaded with TRADER_SUB_ORDER_INCLUDE) for its supplier:
 * no customer-facing prices, no platform margin, no customer email, no
 * payment receipts, no assignment history naming other suppliers.
 */
export function toTraderSubOrderView(subOrder: any): any {
  const order = subOrder.order ?? {};
  const supplierView = toSupplierFacingView(computeSupplierView({ subOrder, order }));
  const live = (subOrder.assignmentHistory ?? [])[0];
  const assignmentReason =
    live &&
    live.traderId === subOrder.traderId &&
    (live.status === "ACCEPTED" || live.status === "PENDING") &&
    ["PRICED", "FALLBACK", "MANUAL"].includes(live.selectionReason)
      ? (live.selectionReason as "PRICED" | "FALLBACK" | "MANUAL")
      : null;
  return {
    id: subOrder.id,
    orderId: subOrder.orderId,
    traderId: subOrder.traderId,
    status: subOrder.status,
    internalPrice: subOrder.internalPrice,
    shippingCost: subOrder.shippingCost,
    shippingClass: subOrder.shippingClass,
    deliveryFee: subOrder.deliveryFee,
    deliveryFeeSetAt: subOrder.deliveryFeeSetAt,
    assignedAt: subOrder.assignedAt,
    acceptedAt: subOrder.acceptedAt,
    shippedAt: subOrder.shippedAt,
    deliveredAt: subOrder.deliveredAt,
    deliveryFailedAt: subOrder.deliveryFailedAt,
    deliveryFailureReason: subOrder.deliveryFailureReason,
    reScheduledAt: subOrder.reScheduledAt,
    cancellationReason: subOrder.cancellationReason,
    /** PRICED | FALLBACK | MANUAL (docs/SUPPLIER_SELECTION.md); null on older orders. */
    assignmentReason,
    createdAt: subOrder.createdAt,
    updatedAt: subOrder.updatedAt,
    order: {
      id: order.id,
      orderNumber: order.orderNumber,
      createdAt: order.createdAt,
      status: order.status,
      paymentMethod: order.paymentMethod,
      depositStatus: order.depositStatus,
      notes: order.notes,
      shippingAddress: toSupplierAddress(order.shippingAddress, { phone: true }),
      user: order.user ? { name: order.user.name, phone: order.user.phone } : null,
    },
    subOrderItems: (subOrder.subOrderItems ?? []).map((soi: any) => {
      const oi = soi.orderItem ?? {};
      // The priced supplier sees the price locked at checkout, labelled
      // «السعر المتفق عليه وقت الطلب» (that is what assignment pays it).
      // Assignment already stored what it pays (the lower of the checkout and
      // current listing price) in internalSupplierPrice; the label shows when
      // that is the checkout price.
      const unit = oi.internalSupplierPrice ?? null;
      const lock = {
        locked:
          !!subOrder.traderId &&
          oi.pricedSupplierId === subOrder.traderId &&
          oi.pricedSupplierPrice != null &&
          unit != null &&
          Number(unit) === Number(oi.pricedSupplierPrice),
      };
      return {
        id: soi.id,
        orderItemId: soi.orderItemId,
        orderItem: {
          id: oi.id,
          itemId: oi.itemId,
          quantity: oi.quantity,
          unitSupplierPrice: unit,
          // Same value, kept under the old name the trader portal reads.
          internalSupplierPrice: unit,
          priceLocked: lock.locked,
          ...(lock.locked ? { agreedPriceLabel: AGREED_PRICE_LABEL_AR } : {}),
          item: oi.item
            ? {
                id: oi.item.id,
                name: oi.item.name,
                nameAr: oi.item.nameAr,
                image: Array.isArray(oi.item.images) ? oi.item.images[0] ?? null : null,
              }
            : null,
        },
      };
    }),
    supplierView,
  };
}
