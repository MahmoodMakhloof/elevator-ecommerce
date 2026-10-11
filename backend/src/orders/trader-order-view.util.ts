import { PrismaClient } from "@prisma/client";
import {
  TRADER_ORDER_SELECT,
  TRADER_SUB_ORDER_INCLUDE,
  toTraderSubOrderView,
} from "../sub-orders/supplier-view.util";
import { toSupplierAddress } from "../common/supplier-address.util";

/**
 * Orders as a supplier may see them: only orders where they own a sub-order,
 * and inside each order only their own sub-orders. No other suppliers, no
 * competing listings or contact details, no platform margin, no customer
 * email, no payment receipt or billing address.
 */
export async function loadTraderOrders(
  prisma: Pick<PrismaClient, "order">,
  traderId: string,
  orderId?: string
): Promise<any[]> {
  const { order: _omitOrder, ...subOrderInclude } = TRADER_SUB_ORDER_INCLUDE;
  const orders = await prisma.order.findMany({
    where: {
      ...(orderId ? { id: orderId } : {}),
      subOrders: { some: { traderId } },
    },
    select: {
      ...TRADER_ORDER_SELECT,
      subOrders: {
        where: { traderId },
        include: subOrderInclude,
        orderBy: { createdAt: "asc" },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return orders.map((order: any) => {
    const { subOrders, total: _total, paymentStatus: _ps, depositAmount: _da, ...rest } = order;
    return {
      id: rest.id,
      orderNumber: rest.orderNumber,
      createdAt: rest.createdAt,
      status: rest.status,
      paymentMethod: rest.paymentMethod,
      depositStatus: rest.depositStatus,
      notes: rest.notes,
      shippingAddress: toSupplierAddress(rest.shippingAddress, { phone: true }),
      user: rest.user ? { name: rest.user.name, phone: rest.user.phone } : null,
      subOrders: subOrders.map((so: any) => {
        const { order: _o, ...view } = toTraderSubOrderView({ ...so, order });
        return view;
      }),
    };
  });
}
