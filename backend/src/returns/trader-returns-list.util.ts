import { Prisma, ReturnStatus } from "@prisma/client";

/** Every return status, in workflow order: the keys of `counts` on GET /returns/trader?page=. */
export const TRADER_RETURN_STATUSES: readonly ReturnStatus[] = [
  ReturnStatus.REQUESTED,
  ReturnStatus.UNDER_REVIEW,
  ReturnStatus.APPROVED,
  ReturnStatus.PROCESSING,
  ReturnStatus.COMPLETED,
  ReturnStatus.REJECTED,
  ReturnStatus.CANCELLED,
];

export interface TraderReturnFilters {
  /** One status or several (an app bucket such as "needs my reply"). */
  status?: ReturnStatus | ReturnStatus[];
  /** Words from parseSearchWords: every word must match one of the fields. */
  search?: string[];
}

/**
 * Every word must appear in the return number, the order number, the
 * customer's name or phone, or the (Arabic) name of a returned item.
 */
export function traderReturnSearchWhere(words: string[]): Prisma.ReturnRequestWhereInput {
  if (!words.length) return {};
  return {
    AND: words.map((w) => ({
      OR: [
        { returnNumber: { contains: w } },
        { order: { orderNumber: { contains: w } } },
        { user: { name: { contains: w } } },
        { user: { phone: { contains: w } } },
        {
          returnItems: {
            some: { orderItem: { item: { is: { OR: [{ name: { contains: w } }, { nameAr: { contains: w } }] } } } },
          },
        },
      ],
    })),
  };
}
