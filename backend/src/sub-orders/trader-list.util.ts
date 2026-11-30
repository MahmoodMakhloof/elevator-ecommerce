import { Prisma, SubOrderStatus } from "@prisma/client";

/**
 * Statuses a trader sees in GET /sub-orders/trader without a status filter:
 * everything once assigned (PENDING / CONFIRMED are not theirs yet). Also the
 * keys of `counts` in the paged answer.
 */
export const TRADER_VISIBLE_SUB_ORDER_STATUSES: readonly SubOrderStatus[] = [
  SubOrderStatus.ASSIGNED,
  SubOrderStatus.ACCEPTED,
  SubOrderStatus.SHIPPED,
  SubOrderStatus.DELIVERED,
  SubOrderStatus.CASH_RECEIVED,
  SubOrderStatus.REJECTED,
  SubOrderStatus.DELIVERY_FAILED,
  SubOrderStatus.RE_SCHEDULED,
  SubOrderStatus.CANCELLED,
];

export interface TraderSubOrderListOptions {
  /** Words from parseSearchWords: every word must match one of the fields. */
  search?: string[];
}

/**
 * Every word must appear in the order number, the customer's name or phone,
 * or the (Arabic) name of an item on this sub-order. MySQL's default
 * collation makes `contains` case-insensitive.
 */
export function traderSubOrderSearchWhere(words: string[]): Prisma.SubOrderWhereInput {
  if (!words.length) return {};
  return {
    AND: words.map((w) => ({
      OR: [
        { order: { orderNumber: { contains: w } } },
        { order: { user: { name: { contains: w } } } },
        { order: { user: { phone: { contains: w } } } },
        {
          subOrderItems: {
            some: { orderItem: { item: { is: { OR: [{ name: { contains: w } }, { nameAr: { contains: w } }] } } } },
          },
        },
      ],
    })),
  };
}
