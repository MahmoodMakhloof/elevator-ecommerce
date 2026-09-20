import { PurgeTx, PurgeCounts } from '../purge.types';

/**
 * Everything reachable from a set of orders. Shared by the trader, user and
 * order targets so the three cannot drift apart: the ordering below is the one
 * place the FK graph is encoded.
 */
export interface OrderSubtree {
  orderIds: string[];
  orderItemIds: string[];
  subOrderIds: string[];
  invoiceIds: string[];
  commissionRecordIds: string[];
  returnRequestIds: string[];
  deliveryNoteIds: string[];
}

export const EMPTY_ORDER_SUBTREE: OrderSubtree = {
  orderIds: [],
  orderItemIds: [],
  subOrderIds: [],
  invoiceIds: [],
  commissionRecordIds: [],
  returnRequestIds: [],
  deliveryNoteIds: [],
};

const ids = (rows: Array<{ id: string }>) => rows.map((r) => r.id);

export async function collectOrderSubtree(
  tx: PurgeTx,
  orderIds: string[],
): Promise<OrderSubtree> {
  if (orderIds.length === 0) return { ...EMPTY_ORDER_SUBTREE };

  const orderItemIds = ids(
    await tx.orderItem.findMany({ where: { orderId: { in: orderIds } }, select: { id: true } }),
  );
  const subOrderIds = ids(
    await tx.subOrder.findMany({ where: { orderId: { in: orderIds } }, select: { id: true } }),
  );
  const invoiceIds = ids(
    await tx.invoice.findMany({
      where: { OR: [{ orderId: { in: orderIds } }, { subOrderId: { in: subOrderIds } }] },
      select: { id: true },
    }),
  );
  const commissionRecordIds = ids(
    await tx.commissionRecord.findMany({
      where: { OR: [{ orderId: { in: orderIds } }, { subOrderId: { in: subOrderIds } }] },
      select: { id: true },
    }),
  );
  const returnRequestIds = ids(
    await tx.returnRequest.findMany({
      where: { OR: [{ orderId: { in: orderIds } }, { exchangeOrderId: { in: orderIds } }] },
      select: { id: true },
    }),
  );
  const deliveryNoteIds = ids(
    await tx.deliveryNote.findMany({
      where: {
        OR: [
          { orderId: { in: orderIds } },
          { subOrderId: { in: subOrderIds } },
          { commissionRecordId: { in: commissionRecordIds } },
        ],
      },
      select: { id: true },
    }),
  );

  return {
    orderIds,
    orderItemIds,
    subOrderIds,
    invoiceIds,
    commissionRecordIds,
    returnRequestIds,
    deliveryNoteIds,
  };
}

export function mergeOrderSubtrees(a: OrderSubtree, b: OrderSubtree): OrderSubtree {
  const u = (x: string[], y: string[]) => Array.from(new Set([...x, ...y]));
  return {
    orderIds: u(a.orderIds, b.orderIds),
    orderItemIds: u(a.orderItemIds, b.orderItemIds),
    subOrderIds: u(a.subOrderIds, b.subOrderIds),
    invoiceIds: u(a.invoiceIds, b.invoiceIds),
    commissionRecordIds: u(a.commissionRecordIds, b.commissionRecordIds),
    returnRequestIds: u(a.returnRequestIds, b.returnRequestIds),
    deliveryNoteIds: u(a.deliveryNoteIds, b.deliveryNoteIds),
  };
}

export async function snapshotOrderSubtree(
  tx: PurgeTx,
  s: OrderSubtree,
): Promise<Record<string, unknown>> {
  const inOrders = { in: s.orderIds };
  return {
    orders: await tx.order.findMany({ where: { id: inOrders } }),
    orderItems: await tx.orderItem.findMany({ where: { id: { in: s.orderItemIds } } }),
    subOrders: await tx.subOrder.findMany({ where: { id: { in: s.subOrderIds } } }),
    subOrderItems: await tx.subOrderItem.findMany({ where: { subOrderId: { in: s.subOrderIds } } }),
    invoices: await tx.invoice.findMany({ where: { id: { in: s.invoiceIds } } }),
    commissionRecords: await tx.commissionRecord.findMany({
      where: { id: { in: s.commissionRecordIds } },
    }),
    returnRequests: await tx.returnRequest.findMany({ where: { id: { in: s.returnRequestIds } } }),
    deliveryNotes: await tx.deliveryNote.findMany({ where: { id: { in: s.deliveryNoteIds } } }),
    paymentTransactions: await tx.paymentTransaction.findMany({ where: { orderId: inOrders } }),
  };
}

/**
 * Deletes an order subtree leaf-first. Callers must have already removed
 * CommissionLedgerEntry rows pointing at these commission records, since those
 * restrict the delete.
 */
export async function purgeOrderSubtree(tx: PurgeTx, s: OrderSubtree): Promise<PurgeCounts> {
  const counts: PurgeCounts = {};
  if (s.orderIds.length === 0 && s.subOrderIds.length === 0) return counts;

  counts.deliveryNotes = (
    await tx.deliveryNote.deleteMany({ where: { id: { in: s.deliveryNoteIds } } })
  ).count;

  counts.returnRequestItems = (
    await tx.returnRequestItem.deleteMany({
      where: { returnRequestId: { in: s.returnRequestIds } },
    })
  ).count;
  counts.returnRequests = (
    await tx.returnRequest.deleteMany({ where: { id: { in: s.returnRequestIds } } })
  ).count;

  counts.commissionRecords = (
    await tx.commissionRecord.deleteMany({ where: { id: { in: s.commissionRecordIds } } })
  ).count;

  counts.invoices = (await tx.invoice.deleteMany({ where: { id: { in: s.invoiceIds } } })).count;

  counts.paymentTransactions = (
    await tx.paymentTransaction.deleteMany({ where: { orderId: { in: s.orderIds } } })
  ).count;

  counts.reviews = (await tx.review.deleteMany({ where: { orderId: { in: s.orderIds } } })).count;

  counts.subOrderItems = (
    await tx.subOrderItem.deleteMany({ where: { subOrderId: { in: s.subOrderIds } } })
  ).count;
  counts.subOrderAssignments = (
    await tx.subOrderAssignment.deleteMany({ where: { subOrderId: { in: s.subOrderIds } } })
  ).count;
  counts.subOrders = (await tx.subOrder.deleteMany({ where: { id: { in: s.subOrderIds } } })).count;

  counts.orderAssignments = (
    await tx.orderAssignment.deleteMany({ where: { orderId: { in: s.orderIds } } })
  ).count;
  counts.orderItems = (
    await tx.orderItem.deleteMany({ where: { id: { in: s.orderItemIds } } })
  ).count;
  counts.orders = (await tx.order.deleteMany({ where: { id: { in: s.orderIds } } })).count;

  return counts;
}
