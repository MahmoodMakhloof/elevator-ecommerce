import { PurgeTx, PurgeCounts } from '../purge.types';
import {
  OrderSubtree,
  collectOrderSubtree,
  purgeOrderSubtree,
  snapshotOrderSubtree,
} from './order-subtree';

/** Everything a User owns as a customer/installer, independent of any trader role. */
export interface UserOwned {
  userId: string;
  email: string;
  name: string;
  orders: OrderSubtree;
  projectIds: string[];
  projectOrderIds: string[];
  supplierOfferIds: string[];
  cabinDesignIds: string[];
  cabinOrderIds: string[];
  walletId: string | null;
  invoiceIds: string[];
  reviewIds: string[];
  returnRequestIds: string[];
  serviceRequestIds: string[];
  /** Maintenance contracts; their invoices and visits cascade with them. */
  maintenanceSubscriptionIds: string[];
  /**
   * Commission records reachable from this user's orders. They belong to the
   * SUPPLYING trader, not to this user — deleting the user's orders destroys
   * them, which is why the user target reports it as a blocker first.
   */
  foreignCommissionRecordIds: string[];
  /**
   * Rows on OTHER people's records that name this user as the actor, through a
   * column with no foreign key: who created a wallet movement, who performed a
   * deposit movement. Those columns are non-null, so the trace cannot be
   * released — the user target warns about it instead.
   */
  actorAuditTrailCount: number;
}

const ids = (rows: Array<{ id: string }>) => rows.map((r) => r.id);

export async function collectUserOwned(tx: PurgeTx, userId: string): Promise<UserOwned> {
  const user = await tx.user.findUniqueOrThrow({
    where: { id: userId },
    select: { id: true, email: true, name: true },
  });

  const orderIds = ids(
    await tx.order.findMany({ where: { userId }, select: { id: true } }),
  );
  const orders = await collectOrderSubtree(tx, orderIds);

  const projectIds = ids(
    await tx.project.findMany({ where: { installerId: userId }, select: { id: true } }),
  );
  const projectOrderIds = ids(
    await tx.projectOrder.findMany({
      where: { OR: [{ userId }, { projectId: { in: projectIds } }] },
      select: { id: true },
    }),
  );
  const supplierOfferIds = ids(
    await tx.supplierOffer.findMany({
      where: { projectId: { in: projectIds } },
      select: { id: true },
    }),
  );

  const cabinDesignIds = ids(
    await tx.cabinDesign.findMany({ where: { userId }, select: { id: true } }),
  );
  const cabinOrderIds = ids(
    await tx.cabinOrder.findMany({
      where: { OR: [{ userId }, { cabinDesignId: { in: cabinDesignIds } }] },
      select: { id: true },
    }),
  );

  const wallet = await tx.customerWallet.findUnique({ where: { userId }, select: { id: true } });

  return {
    userId: user.id,
    email: user.email,
    name: user.name,
    orders,
    projectIds,
    projectOrderIds,
    supplierOfferIds,
    cabinDesignIds,
    cabinOrderIds,
    walletId: wallet?.id ?? null,
    invoiceIds: ids(await tx.invoice.findMany({ where: { userId }, select: { id: true } })),
    reviewIds: ids(await tx.review.findMany({ where: { userId }, select: { id: true } })),
    returnRequestIds: ids(
      await tx.returnRequest.findMany({ where: { userId }, select: { id: true } }),
    ),
    serviceRequestIds: ids(
      await tx.serviceRequest.findMany({ where: { customerId: userId }, select: { id: true } }),
    ),
    maintenanceSubscriptionIds: ids(
      await tx.maintenanceSubscription.findMany({ where: { customerId: userId }, select: { id: true } }),
    ),
    actorAuditTrailCount:
      (await tx.walletTransaction.count({ where: { createdById: userId } })) +
      (await tx.depositTransaction.count({ where: { performedById: userId } })),
    foreignCommissionRecordIds: ids(
      await tx.commissionRecord.findMany({
        where: {
          OR: [
            { orderId: { in: orderIds } },
            { subOrderId: { in: orders.subOrderIds } },
            { cabinOrderId: { in: cabinOrderIds } },
            { projectOrderId: { in: projectOrderIds } },
          ],
        },
        select: { id: true },
      }),
    ),
  };
}

export async function snapshotUserOwned(
  tx: PurgeTx,
  o: UserOwned,
): Promise<Record<string, unknown>> {
  return {
    user: await tx.user.findUnique({ where: { id: o.userId } }),
    ...(await snapshotOrderSubtree(tx, o.orders)),
    projects: await tx.project.findMany({ where: { id: { in: o.projectIds } } }),
    projectOrders: await tx.projectOrder.findMany({ where: { id: { in: o.projectOrderIds } } }),
    cabinDesigns: await tx.cabinDesign.findMany({ where: { id: { in: o.cabinDesignIds } } }),
    cabinOrders: await tx.cabinOrder.findMany({ where: { id: { in: o.cabinOrderIds } } }),
    wallet: o.walletId
      ? await tx.customerWallet.findUnique({
          where: { id: o.walletId },
          include: { transactions: true, topups: true },
        })
      : null,
    addresses: await tx.address.findMany({ where: { userId: o.userId } }),
    supportTickets: await tx.supportTicket.findMany({ where: { userId: o.userId } }),
    serviceRequests: await tx.serviceRequest.findMany({
      where: { id: { in: o.serviceRequestIds } },
      include: { quote: true },
    }),
    maintenanceSubscriptions: await tx.maintenanceSubscription.findMany({
      where: { id: { in: o.maintenanceSubscriptionIds } },
      include: { invoices: true, visits: true },
    }),
  };
}

/**
 * Deletes everything a user owns, then the user row.
 *
 * Ordering note: CommissionLedgerEntry rows restrict CommissionRecord, so the
 * caller must clear any that point into this user's orders first. The trader
 * target does that before delegating here.
 */
export async function purgeUserOwned(tx: PurgeTx, o: UserOwned): Promise<PurgeCounts> {
  const counts: PurgeCounts = {};
  const add = (key: string, n: number) => {
    counts[key] = (counts[key] ?? 0) + n;
  };

  // CommissionLedgerEntry restricts CommissionRecord, and the records reachable
  // from this user's orders belong to the traders who supplied them. Nothing
  // else can delete these, so they go first — the user target reports the loss
  // as a blocker before it happens.
  add(
    'commissionLedgerEntries',
    (await tx.commissionLedgerEntry.deleteMany({
      where: { commissionRecordId: { in: o.foreignCommissionRecordIds } },
    })).count,
  );

  // Cabin orders before designs (CabinOrder.cabinDesignId restricts).
  add(
    'cabinOrderAssignments',
    (await tx.cabinOrderAssignment.deleteMany({ where: { cabinOrderId: { in: o.cabinOrderIds } } }))
      .count,
  );
  add(
    'depositTransactions',
    (await tx.depositTransaction.deleteMany({ where: { cabinOrderId: { in: o.cabinOrderIds } } }))
      .count,
  );
  add(
    'commissionRecords',
    (await tx.commissionRecord.deleteMany({ where: { cabinOrderId: { in: o.cabinOrderIds } } }))
      .count,
  );
  add('cabinOrders', (await tx.cabinOrder.deleteMany({ where: { id: { in: o.cabinOrderIds } } })).count);
  add(
    'cabinDesignSelections',
    (await tx.cabinDesignSelection.deleteMany({ where: { designId: { in: o.cabinDesignIds } } }))
      .count,
  );
  add(
    'cabinDesigns',
    (await tx.cabinDesign.deleteMany({ where: { id: { in: o.cabinDesignIds } } })).count,
  );

  // Project orders before projects (ProjectOrder.projectId restricts).
  add(
    'deliveryNotes',
    (await tx.deliveryNote.deleteMany({ where: { projectOrderId: { in: o.projectOrderIds } } }))
      .count,
  );
  add(
    'commissionRecords',
    (await tx.commissionRecord.deleteMany({ where: { projectOrderId: { in: o.projectOrderIds } } }))
      .count,
  );
  add(
    'projectOrderItems',
    (await tx.projectOrderItem.deleteMany({ where: { projectOrderId: { in: o.projectOrderIds } } }))
      .count,
  );
  add(
    'projectOrders',
    (await tx.projectOrder.deleteMany({ where: { id: { in: o.projectOrderIds } } })).count,
  );
  // A published Montra quotation points at the offer it was built from
  // (no cascade), so it has to go before the offer does.
  add(
    'projectQuotes',
    (await tx.projectQuote.deleteMany({ where: { offerId: { in: o.supplierOfferIds } } })).count,
  );
  add(
    'supplierOfferItems',
    (await tx.supplierOfferItem.deleteMany({ where: { offerId: { in: o.supplierOfferIds } } }))
      .count,
  );
  add(
    'supplierOffers',
    (await tx.supplierOffer.deleteMany({ where: { id: { in: o.supplierOfferIds } } })).count,
  );
  add(
    'billOfMaterialItems',
    (await tx.billOfMaterialItem.deleteMany({ where: { projectId: { in: o.projectIds } } })).count,
  );
  add(
    'projectSpecifications',
    (await tx.projectSpecification.deleteMany({ where: { projectId: { in: o.projectIds } } })).count,
  );
  add('projects', (await tx.project.deleteMany({ where: { id: { in: o.projectIds } } })).count);

  // The user's own orders and everything hanging off them.
  for (const [k, v] of Object.entries(await purgeOrderSubtree(tx, o.orders))) add(k, v);

  // Rows that restrict User directly and were not reached above.
  add(
    'returnRequestItems',
    (await tx.returnRequestItem.deleteMany({ where: { returnRequestId: { in: o.returnRequestIds } } }))
      .count,
  );
  add(
    'returnRequests',
    (await tx.returnRequest.deleteMany({ where: { id: { in: o.returnRequestIds } } })).count,
  );
  add('reviews', (await tx.review.deleteMany({ where: { id: { in: o.reviewIds } } })).count);
  add('invoices', (await tx.invoice.deleteMany({ where: { id: { in: o.invoiceIds } } })).count);
  // MaintenanceSubscription restricts both ServiceRequest and User.
  add(
    'maintenanceSubscriptions',
    (await tx.maintenanceSubscription.deleteMany({ where: { id: { in: o.maintenanceSubscriptionIds } } }))
      .count,
  );
  add(
    'serviceQuotes',
    (await tx.serviceQuote.deleteMany({ where: { requestId: { in: o.serviceRequestIds } } })).count,
  );
  add(
    'serviceRequests',
    (await tx.serviceRequest.deleteMany({ where: { id: { in: o.serviceRequestIds } } })).count,
  );

  if (o.walletId) {
    add(
      'walletTransactions',
      (await tx.walletTransaction.deleteMany({ where: { walletId: o.walletId } })).count,
    );
    add('walletTopups', (await tx.walletTopup.deleteMany({ where: { walletId: o.walletId } })).count);
    add('wallets', (await tx.customerWallet.deleteMany({ where: { id: o.walletId } })).count);
  }

  // Columns that name a user but carry no foreign key, so nothing would stop
  // them pointing at a row that no longer exists. Both hold an ADMIN's id on
  // somebody else's order, which is why they are nulled rather than followed.
  add(
    'ordersDepositConfirmerCleared',
    (await tx.order.updateMany({
      where: { depositConfirmedBy: o.userId },
      data: { depositConfirmedBy: null },
    })).count,
  );
  add(
    'walletTopupReviewerCleared',
    (await tx.walletTopup.updateMany({
      where: { reviewedById: o.userId },
      data: { reviewedById: null },
    })).count,
  );
  add(
    'serviceRequestConfirmerCleared',
    (await tx.serviceRequest.updateMany({
      where: { OR: [{ paidConfirmedById: o.userId }, { depositConfirmedById: o.userId }] },
      data: { paidConfirmedById: null, depositConfirmedById: null },
    })).count,
  );
  // Quote requests are the platform's own order records (with their own
  // contact snapshot): unlinked from the customer or the pricing admin, kept.
  add(
    'quoteRequestsUnlinked',
    (await tx.quoteRequest.updateMany({ where: { userId: o.userId }, data: { userId: null } })).count,
  );
  add(
    'quoteRequestPricerCleared',
    (await tx.quoteRequest.updateMany({ where: { quotedById: o.userId }, data: { quotedById: null } })).count,
  );

  // Cascades handle addresses, favorites, support tickets, notifications and
  // chat conversations; counted here so the preview reports them.
  add('addresses', await tx.address.count({ where: { userId: o.userId } }));
  add('favorites', await tx.favorite.count({ where: { userId: o.userId } }));
  add('supportTickets', await tx.supportTicket.count({ where: { userId: o.userId } }));
  add('chatConversations', await tx.chatConversation.count({ where: { userId: o.userId } }));

  add('users', (await tx.user.deleteMany({ where: { id: o.userId } })).count);

  return counts;
}
