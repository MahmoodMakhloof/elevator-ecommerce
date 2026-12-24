import { BadRequestException, Injectable } from '@nestjs/common';
import { PurgeTargetKind } from '@prisma/client';
import { Blocker, PurgeCounts, PurgeTarget, PurgeTx, pruneCounts } from '../purge.types';
import {
  OrderSubtree,
  collectOrderSubtree,
  purgeOrderSubtree,
  snapshotOrderSubtree,
} from './order-subtree';
import { Footprint, collectFootprint, footprintCounts, purgeFootprint, snapshotFootprint } from '../footprint/footprint';

export interface OrderScope {
  orderId: string;
  orderNumber: string;
  subtree: OrderSubtree;
  /** Its usage events (order placed, order paid) and the notices that open it. */
  footprint: Footprint;
}

@Injectable()
export class OrderPurgeTarget implements PurgeTarget<OrderScope> {
  readonly kind = PurgeTargetKind.ORDER;

  async label(tx: PurgeTx, id: string): Promise<string> {
    const order = await tx.order.findUniqueOrThrow({
      where: { id },
      select: { orderNumber: true },
    });
    return order.orderNumber;
  }

  async collect(tx: PurgeTx, id: string): Promise<OrderScope> {
    const order = await tx.order.findUniqueOrThrow({
      where: { id },
      select: { id: true, orderNumber: true },
    });
    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      subtree: await collectOrderSubtree(tx, [order.id]),
      footprint: await collectFootprint(tx, { missing: { Order: [order.id] } }),
    };
  }

  counts(s: OrderScope): PurgeCounts {
    return pruneCounts({
      orders: 1,
      orderItems: s.subtree.orderItemIds.length,
      subOrders: s.subtree.subOrderIds.length,
      invoices: s.subtree.invoiceIds.length,
      commissionRecords: s.subtree.commissionRecordIds.length,
      returnRequests: s.subtree.returnRequestIds.length,
      deliveryNotes: s.subtree.deliveryNoteIds.length,
      ...footprintCounts(s.footprint),
    });
  }

  async blockers(tx: PurgeTx, s: OrderScope): Promise<Blocker[]> {
    const found: Blocker[] = [];

    const order = await tx.order.findUniqueOrThrow({
      where: { id: s.orderId },
      select: { status: true, depositStatus: true, paymentStatus: true },
    });

    if (!['DELIVERED', 'CANCELLED'].includes(order.status)) {
      found.push({
        code: 'ORDERS_IN_FLIGHT',
        severity: 'BLOCK',
        count: 1,
        messageAr: `الطلب ما زال في حالة ${order.status} ولم يُسلَّم أو يُلغَ بعد.`,
        messageEn: `The order is still ${order.status} — neither delivered nor cancelled.`,
      });
    }

    if (['PENDING', 'RECEIPT_SUBMITTED', 'CONFIRMED'].includes(order.depositStatus)) {
      found.push({
        code: 'DEPOSIT_UNSETTLED',
        severity: 'BLOCK',
        count: 1,
        messageAr: 'عربون هذا الطلب لم تتم تسويته — المنصة ما زالت محتفظة بأموال العميل.',
        messageEn: "This order's deposit is unsettled — the platform is still holding the customer's money.",
      });
    }

    const pendingReturns = await tx.returnRequest.count({
      where: {
        id: { in: s.subtree.returnRequestIds },
        status: { notIn: ['COMPLETED', 'REJECTED', 'CANCELLED'] },
      },
    });
    if (pendingReturns > 0) {
      found.push({
        code: 'RETURNS_PENDING',
        severity: 'BLOCK',
        count: pendingReturns,
        messageAr: `${pendingReturns} طلب مرتجع على هذا الطلب ما زال مفتوحًا.`,
        messageEn: `${pendingReturns} return request(s) on this order are still open.`,
      });
    }

    if (s.subtree.commissionRecordIds.length > 0) {
      found.push({
        code: 'FOREIGN_COMMISSION_HISTORY',
        severity: 'WARN',
        count: s.subtree.commissionRecordIds.length,
        messageAr: `سيتم حذف ${s.subtree.commissionRecordIds.length} سجل عمولة يخص التاجر المورّد.`,
        messageEn: `${s.subtree.commissionRecordIds.length} commission record(s) belonging to the supplying trader will be deleted.`,
      });
    }

    return found;
  }

  async snapshot(tx: PurgeTx, s: OrderScope): Promise<Record<string, unknown>> {
    return { ...(await snapshotOrderSubtree(tx, s.subtree)), footprint: await snapshotFootprint(tx, s.footprint) };
  }

  async purge(tx: PurgeTx, s: OrderScope): Promise<PurgeCounts> {
    const counts: PurgeCounts = await purgeFootprint(tx, s.footprint);

    // Ledger entries restrict the commission records this order carries, and
    // they belong to the supplying trader — the blocker above says so.
    counts.commissionLedgerEntries = (
      await tx.commissionLedgerEntry.deleteMany({
        where: { commissionRecordId: { in: s.subtree.commissionRecordIds } },
      })
    ).count;

    for (const [k, v] of Object.entries(await purgeOrderSubtree(tx, s.subtree))) {
      counts[k] = (counts[k] ?? 0) + v;
    }

    return pruneCounts(counts);
  }

  async anonymize(): Promise<PurgeCounts> {
    // There is no identity on an order to scrub: it is owned by a customer and
    // supplied by a trader, and anonymising either of those is their own
    // target's job. Offering a no-op here would only look like it did something.
    throw new BadRequestException(
      'An order cannot be anonymized. Anonymize its customer or its trader instead, ' +
        'or purge the order outright.',
    );
  }
}
