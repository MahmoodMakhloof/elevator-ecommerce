import { Injectable } from '@nestjs/common';
import { PurgeTargetKind } from '@prisma/client';
import { Blocker, PurgeCounts, PurgeTarget, PurgeTx, pruneCounts } from '../purge.types';
import {
  OrderSubtree,
  collectOrderSubtree,
  purgeOrderSubtree,
  snapshotOrderSubtree,
} from './order-subtree';
import { UserOwned, collectUserOwned, purgeUserOwned, snapshotUserOwned } from './user-owned';

export interface TraderScope {
  traderId: string;
  companyName: string;
  userId: string;
  userOwned: UserOwned;

  /** Orders this trader is the SOLE supplier of — deleted outright. */
  soleOrders: OrderSubtree;
  /** Orders shared with another trader — detached, never deleted. */
  sharedOrderIds: string[];
  /** This trader's sub-orders inside those shared orders. */
  sharedSubOrderIds: string[];
  /**
   * Invoices hanging off those sub-orders. They are unreachable through the
   * order subtree (a per-trader invoice carries subOrderId, not orderId,
   * because invoices are unique on (orderId, invoiceType)), so without this
   * the preview would under-report what the purge deletes.
   */
  sharedInvoiceIds: string[];

  commissionRecordIds: string[];
  commissionInvoiceIds: string[];
  traderLedgerIds: string[];
  returnRequestIds: string[];
  listingIds: string[];
  supplierOfferIds: string[];
  projectOrderIds: string[];
  cabinOrderIds: string[];
  cabinDesignIds: string[];
  itemRequestIds: string[];
  traderSectionIds: string[];
  reviewIds: string[];
  /** Projects that merely reference this trader — nulled, never deleted. */
  foreignProjectIds: string[];
}

const ids = (rows: Array<{ id: string }>) => rows.map((r) => r.id);

@Injectable()
export class TraderPurgeTarget implements PurgeTarget<TraderScope> {
  readonly kind = PurgeTargetKind.TRADER;

  async label(tx: PurgeTx, id: string): Promise<string> {
    const trader = await tx.traderProfile.findUniqueOrThrow({
      where: { id },
      select: { companyName: true },
    });
    return trader.companyName;
  }

  async collect(tx: PurgeTx, id: string): Promise<TraderScope> {
    const trader = await tx.traderProfile.findUniqueOrThrow({
      where: { id },
      select: { id: true, companyName: true, userId: true },
    });

    // An Order names one supplier, but may carry sub-orders from several. An
    // order shared with another trader is that trader's business too, so it is
    // detached rather than deleted — otherwise purging A silently destroys B's
    // fulfilment record and the customer's purchase.
    const candidateOrders = await tx.order.findMany({
      where: { traderId: id },
      select: { id: true, subOrders: { select: { id: true, traderId: true } } },
    });
    const soleOrderIds: string[] = [];
    const sharedOrderIds: string[] = [];
    const sharedSubOrderIds: string[] = [];
    for (const order of candidateOrders) {
      const foreign = order.subOrders.filter((s) => s.traderId && s.traderId !== id);
      if (foreign.length > 0) {
        sharedOrderIds.push(order.id);
        sharedSubOrderIds.push(
          ...order.subOrders.filter((s) => s.traderId === id).map((s) => s.id),
        );
      } else {
        soleOrderIds.push(order.id);
      }
    }
    const soleOrders = await collectOrderSubtree(tx, soleOrderIds);
    const sharedInvoiceIds = ids(
      await tx.invoice.findMany({
        where: { subOrderId: { in: sharedSubOrderIds } },
        select: { id: true },
      }),
    );

    const commissionRecordIds = ids(
      await tx.commissionRecord.findMany({ where: { traderId: id }, select: { id: true } }),
    );
    const cabinDesignIds = ids(
      await tx.cabinDesign.findMany({ where: { manufacturerId: id }, select: { id: true } }),
    );

    return {
      traderId: trader.id,
      companyName: trader.companyName,
      userId: trader.userId,
      userOwned: await collectUserOwned(tx, trader.userId),
      soleOrders,
      sharedOrderIds,
      sharedSubOrderIds,
      sharedInvoiceIds,
      commissionRecordIds,
      commissionInvoiceIds: ids(
        await tx.commissionInvoice.findMany({ where: { traderId: id }, select: { id: true } }),
      ),
      traderLedgerIds: ids(
        await tx.traderLedger.findMany({ where: { traderId: id }, select: { id: true } }),
      ),
      returnRequestIds: ids(
        await tx.returnRequest.findMany({ where: { traderId: id }, select: { id: true } }),
      ),
      listingIds: ids(
        await tx.supplierListing.findMany({ where: { supplierId: id }, select: { id: true } }),
      ),
      supplierOfferIds: ids(
        await tx.supplierOffer.findMany({ where: { supplierId: id }, select: { id: true } }),
      ),
      projectOrderIds: ids(
        await tx.projectOrder.findMany({ where: { traderId: id }, select: { id: true } }),
      ),
      cabinOrderIds: ids(
        await tx.cabinOrder.findMany({ where: { manufacturerId: id }, select: { id: true } }),
      ),
      cabinDesignIds,
      itemRequestIds: ids(
        await tx.itemRequest.findMany({ where: { supplierId: id }, select: { id: true } }),
      ),
      traderSectionIds: ids(
        await tx.traderSection.findMany({ where: { traderId: id }, select: { id: true } }),
      ),
      reviewIds: ids(await tx.review.findMany({ where: { traderId: id }, select: { id: true } })),
      foreignProjectIds: ids(
        await tx.project.findMany({ where: { assignedTraderId: id }, select: { id: true } }),
      ),
    };
  }

  counts(s: TraderScope): PurgeCounts {
    return pruneCounts({
      traderProfiles: 1,
      users: 1,
      orders: s.soleOrders.orderIds.length,
      ordersDetached: s.sharedOrderIds.length,
      subOrders: s.soleOrders.subOrderIds.length + s.sharedSubOrderIds.length,
      invoices:
        s.soleOrders.invoiceIds.length +
        s.sharedInvoiceIds.length +
        s.userOwned.invoiceIds.length,
      commissionRecords: s.commissionRecordIds.length,
      commissionInvoices: s.commissionInvoiceIds.length,
      traderLedgers: s.traderLedgerIds.length,
      returnRequests: s.returnRequestIds.length,
      deliveryNotes: s.soleOrders.deliveryNoteIds.length,
      supplierListings: s.listingIds.length,
      supplierOffers: s.supplierOfferIds.length,
      projectOrders: s.projectOrderIds.length,
      cabinOrders: s.cabinOrderIds.length,
      cabinDesigns: s.cabinDesignIds.length,
      itemRequests: s.itemRequestIds.length,
      traderSections: s.traderSectionIds.length,
      reviews: s.reviewIds.length,
      projectsDetached: s.foreignProjectIds.length,
    });
  }

  async blockers(tx: PurgeTx, s: TraderScope): Promise<Blocker[]> {
    const found: Blocker[] = [];

    const inFlight = await tx.order.count({
      where: { traderId: s.traderId, status: { notIn: ['DELIVERED', 'CANCELLED'] } },
    });
    if (inFlight > 0) {
      found.push({
        code: 'ORDERS_IN_FLIGHT',
        severity: 'BLOCK',
        count: inFlight,
        messageAr: `${inFlight} طلب ما زال قيد التنفيذ ولم يُسلَّم أو يُلغَ بعد.`,
        messageEn: `${inFlight} order(s) are still in flight — neither delivered nor cancelled.`,
      });
    }

    // The platform is physically holding this money in escrow.
    const heldDeposits = await tx.cabinOrder.count({
      where: {
        manufacturerId: s.traderId,
        depositStatus: { in: ['PENDING', 'RECEIPT_SUBMITTED', 'CONFIRMED'] },
      },
    });
    if (heldDeposits > 0) {
      found.push({
        code: 'DEPOSIT_UNSETTLED',
        severity: 'BLOCK',
        count: heldDeposits,
        messageAr: `${heldDeposits} عربون لم تتم تسويته بعد — المنصة ما زالت محتفظة بأموال العميل.`,
        messageEn: `${heldDeposits} deposit(s) are unsettled — the platform is still holding customer money.`,
      });
    }

    const ledger = await tx.traderProfile.findUniqueOrThrow({
      where: { id: s.traderId },
      select: { commissionBalance: true },
    });
    if (!ledger.commissionBalance.equals(0)) {
      found.push({
        code: 'LEDGER_NONZERO',
        severity: 'BLOCK',
        count: 1,
        messageAr: `رصيد العمولات غير مُصفَّى: ${ledger.commissionBalance.toString()} جنيه.`,
        messageEn: `Commission balance is not settled: ${ledger.commissionBalance.toString()} EGP.`,
      });
    }

    const unpaid = await tx.commissionInvoice.count({
      where: { traderId: s.traderId, status: { in: ['ISSUED', 'OVERDUE'] } },
    });
    if (unpaid > 0) {
      found.push({
        code: 'COMMISSION_UNPAID',
        severity: 'BLOCK',
        count: unpaid,
        messageAr: `${unpaid} فاتورة عمولة غير مدفوعة.`,
        messageEn: `${unpaid} commission invoice(s) remain unpaid.`,
      });
    }

    const pendingReturns = await tx.returnRequest.count({
      where: { traderId: s.traderId, status: { notIn: ['COMPLETED', 'REJECTED', 'CANCELLED'] } },
    });
    if (pendingReturns > 0) {
      found.push({
        code: 'RETURNS_PENDING',
        severity: 'BLOCK',
        count: pendingReturns,
        messageAr: `${pendingReturns} طلب مرتجع ما زال مفتوحًا.`,
        messageEn: `${pendingReturns} return request(s) are still open.`,
      });
    }

    if (s.sharedOrderIds.length > 0) {
      found.push({
        code: 'ORDERS_SHARED',
        severity: 'WARN',
        count: s.sharedOrderIds.length,
        messageAr: `${s.sharedOrderIds.length} طلب يشارك فيه تاجر آخر — سيتم فصله بدلًا من حذفه.`,
        messageEn: `${s.sharedOrderIds.length} order(s) also involve another trader — they will be detached, not deleted.`,
      });
    }

    return found;
  }

  async snapshot(tx: PurgeTx, s: TraderScope): Promise<Record<string, unknown>> {
    return {
      traderProfile: await tx.traderProfile.findUnique({ where: { id: s.traderId } }),
      ...(await snapshotOrderSubtree(tx, s.soleOrders)),
      detachedOrderIds: s.sharedOrderIds,
      commissionRecords: await tx.commissionRecord.findMany({
        where: { id: { in: s.commissionRecordIds } },
      }),
      commissionInvoices: await tx.commissionInvoice.findMany({
        where: { id: { in: s.commissionInvoiceIds } },
      }),
      commissionLedgerEntries: await tx.commissionLedgerEntry.findMany({
        where: { traderId: s.traderId },
      }),
      traderLedgers: await tx.traderLedger.findMany({ where: { id: { in: s.traderLedgerIds } } }),
      supplierListings: await tx.supplierListing.findMany({ where: { id: { in: s.listingIds } } }),
      cabinOrders: await tx.cabinOrder.findMany({ where: { id: { in: s.cabinOrderIds } } }),
      owner: await snapshotUserOwned(tx, s.userOwned),
    };
  }

  async purge(tx: PurgeTx, s: TraderScope): Promise<PurgeCounts> {
    const counts: PurgeCounts = {};
    const add = (key: string, n: number) => {
      counts[key] = (counts[key] ?? 0) + n;
    };
    const trader = s.traderId;

    // CommissionLedgerEntry restricts both CommissionRecord and
    // CommissionInvoice, so it has to go before either of them.
    add(
      'commissionLedgerEntries',
      (await tx.commissionLedgerEntry.deleteMany({
        where: {
          OR: [
            { traderId: trader },
            { commissionRecordId: { in: s.commissionRecordIds } },
            { invoiceId: { in: s.commissionInvoiceIds } },
          ],
        },
      })).count,
    );

    // Delivery notes reference commission records one-to-one.
    add(
      'deliveryNotes',
      (await tx.deliveryNote.deleteMany({
        where: { commissionRecordId: { in: s.commissionRecordIds } },
      })).count,
    );

    add(
      'commissionRecords',
      (await tx.commissionRecord.deleteMany({ where: { traderId: trader } })).count,
    );
    add(
      'commissionInvoices',
      (await tx.commissionInvoice.deleteMany({ where: { traderId: trader } })).count,
    );
    add('traderLedgers', (await tx.traderLedger.deleteMany({ where: { traderId: trader } })).count);

    // Returns restrict Order, so they precede the order subtree.
    add(
      'returnRequestItems',
      (await tx.returnRequestItem.deleteMany({
        where: { returnRequestId: { in: s.returnRequestIds } },
      })).count,
    );
    add(
      'returnRequests',
      (await tx.returnRequest.deleteMany({ where: { id: { in: s.returnRequestIds } } })).count,
    );

    add('reviews', (await tx.review.deleteMany({ where: { traderId: trader } })).count);

    // Shared orders: remove only this trader's slice, then let go of the order.
    if (s.sharedSubOrderIds.length > 0) {
      add(
        'subOrderItems',
        (await tx.subOrderItem.deleteMany({ where: { subOrderId: { in: s.sharedSubOrderIds } } }))
          .count,
      );
      add(
        'subOrderAssignments',
        (await tx.subOrderAssignment.deleteMany({
          where: { subOrderId: { in: s.sharedSubOrderIds } },
        })).count,
      );
      add(
        'invoices',
        (await tx.invoice.deleteMany({ where: { subOrderId: { in: s.sharedSubOrderIds } } })).count,
      );
      add(
        'subOrders',
        (await tx.subOrder.deleteMany({ where: { id: { in: s.sharedSubOrderIds } } })).count,
      );
    }
    if (s.sharedOrderIds.length > 0) {
      add(
        'ordersDetached',
        (await tx.order.updateMany({
          where: { id: { in: s.sharedOrderIds } },
          data: { traderId: null },
        })).count,
      );
    }

    // Belt and braces: a sole order could still carry a commission record
    // attributed to a different trader, and CommissionLedgerEntry restricts
    // the delete. Clearing by record id covers that without assuming ownership.
    add(
      'commissionLedgerEntries',
      (await tx.commissionLedgerEntry.deleteMany({
        where: { commissionRecordId: { in: s.soleOrders.commissionRecordIds } },
      })).count,
    );

    for (const [k, v] of Object.entries(await purgeOrderSubtree(tx, s.soleOrders))) add(k, v);

    // Project orders this trader supplied.
    add(
      'deliveryNotes',
      (await tx.deliveryNote.deleteMany({ where: { projectOrderId: { in: s.projectOrderIds } } }))
        .count,
    );
    add(
      'projectOrderItems',
      (await tx.projectOrderItem.deleteMany({
        where: { projectOrderId: { in: s.projectOrderIds } },
      })).count,
    );
    add(
      'projectOrders',
      (await tx.projectOrder.deleteMany({ where: { id: { in: s.projectOrderIds } } })).count,
    );

    // A published Montra quotation points at the offer it was built from
    // (no cascade), so it has to go before the offer does.
    add(
      'projectQuotes',
      (await tx.projectQuote.deleteMany({ where: { offerId: { in: s.supplierOfferIds } } })).count,
    );
    add(
      'supplierOfferItems',
      (await tx.supplierOfferItem.deleteMany({ where: { offerId: { in: s.supplierOfferIds } } }))
        .count,
    );
    add(
      'supplierOffers',
      (await tx.supplierOffer.deleteMany({ where: { id: { in: s.supplierOfferIds } } })).count,
    );

    // ListingPriceHistory.listingId is SetNull, so history detaches by itself.
    add(
      'supplierListings',
      (await tx.supplierListing.deleteMany({ where: { supplierId: trader } })).count,
    );

    // Cabin manufacturing side.
    add(
      'cabinOrderAssignments',
      (await tx.cabinOrderAssignment.deleteMany({
        where: { OR: [{ manufacturerId: trader }, { cabinOrderId: { in: s.cabinOrderIds } }] },
      })).count,
    );
    add(
      'depositTransactions',
      (await tx.depositTransaction.deleteMany({ where: { cabinOrderId: { in: s.cabinOrderIds } } }))
        .count,
    );
    add(
      'cabinOrders',
      (await tx.cabinOrder.deleteMany({ where: { id: { in: s.cabinOrderIds } } })).count,
    );
    add(
      'cabinDesignSelections',
      (await tx.cabinDesignSelection.deleteMany({ where: { designId: { in: s.cabinDesignIds } } }))
        .count,
    );
    add(
      'cabinDesigns',
      (await tx.cabinDesign.deleteMany({ where: { id: { in: s.cabinDesignIds } } })).count,
    );
    add(
      'cabinManufacturerOptionPrices',
      (await tx.cabinManufacturerOptionPrice.deleteMany({ where: { manufacturerId: trader } }))
        .count,
    );
    add(
      'cabinMaterials',
      (await tx.cabinMaterial.deleteMany({ where: { manufacturerId: trader } })).count,
    );
    add(
      'cabinFloorOptions',
      (await tx.cabinFloorOption.deleteMany({ where: { manufacturerId: trader } })).count,
    );
    add(
      'cabinDoorStyles',
      (await tx.cabinDoorStyle.deleteMany({ where: { manufacturerId: trader } })).count,
    );
    add(
      'cabinPricingProfiles',
      (await tx.cabinPricingProfile.deleteMany({ where: { manufacturerId: trader } })).count,
    );

    add('itemRequests', (await tx.itemRequest.deleteMany({ where: { supplierId: trader } })).count);
    add(
      'traderSections',
      (await tx.traderSection.deleteMany({ where: { traderId: trader } })).count,
    );
    add('notifications', (await tx.notification.deleteMany({ where: { traderId: trader } })).count);

    // Assignments that restrict TraderProfile directly.
    add(
      'orderAssignments',
      (await tx.orderAssignment.deleteMany({ where: { supplierId: trader } })).count,
    );
    add(
      'subOrderAssignments',
      (await tx.subOrderAssignment.deleteMany({ where: { traderId: trader } })).count,
    );
    // Any sub-order of this trader left on an order outside the scope above.
    add(
      'subOrders',
      (await tx.subOrder.updateMany({ where: { traderId: trader }, data: { traderId: null } }))
        .count,
    );

    // An installer's RFQ merely references this trader. Deleting it would
    // destroy a third party's work, so the reference is released instead.
    add(
      'projectsDetached',
      (await tx.project.updateMany({
        where: { assignedTraderId: trader },
        data: { assignedTraderId: null },
      })).count,
    );

    add('traderProfiles', (await tx.traderProfile.deleteMany({ where: { id: trader } })).count);

    for (const [k, v] of Object.entries(await purgeUserOwned(tx, s.userOwned))) add(k, v);

    return pruneCounts(counts);
  }

  async anonymize(tx: PurgeTx, s: TraderScope): Promise<PurgeCounts> {
    const counts: PurgeCounts = {};
    const short = s.traderId.slice(0, 8);

    // Supply-side presence disappears; financial history stays attached to the
    // tombstoned profile, because the commission and ledger foreign keys are
    // non-null and have nowhere else to point.
    counts.supplierListings = (
      await tx.supplierListing.deleteMany({ where: { supplierId: s.traderId } })
    ).count;
    counts.itemRequests = (
      await tx.itemRequest.deleteMany({ where: { supplierId: s.traderId } })
    ).count;
    counts.traderSections = (
      await tx.traderSection.deleteMany({ where: { traderId: s.traderId } })
    ).count;
    counts.notifications = (
      await tx.notification.deleteMany({ where: { traderId: s.traderId } })
    ).count;
    counts.cabinMaterials = (
      await tx.cabinMaterial.deleteMany({ where: { manufacturerId: s.traderId } })
    ).count;
    counts.cabinFloorOptions = (
      await tx.cabinFloorOption.deleteMany({ where: { manufacturerId: s.traderId } })
    ).count;
    counts.cabinDoorStyles = (
      await tx.cabinDoorStyle.deleteMany({ where: { manufacturerId: s.traderId } })
    ).count;

    await tx.traderProfile.update({
      where: { id: s.traderId },
      data: {
        companyName: `حساب محذوف #${short}`,
        description: null,
        descriptionAr: null,
        commercialRecord: null,
        taxId: null,
        logo: null,
        coverImage: null,
        phone: null,
        address: null,
        city: null,
        governorate: null,
        isActive: false,
        isVerified: false,
        anonymizedAt: new Date(),
      },
    });
    counts.traderProfiles = 1;

    // The User row survives too: Order.userId is non-null, so the login is
    // killed rather than the row removed. tokenVersion++ invalidates any JWT
    // already in circulation, which expiry alone would not.
    await tx.user.update({
      where: { id: s.userId },
      data: {
        email: `deleted-${s.userId}@montralift.invalid`,
        name: 'حساب محذوف',
        phone: null,
        // Phone sign-in identity: personal data, and kept it would lock the number out.
        loginPhone: null,
        loginPhoneVerifiedAt: null,
        password: `!anonymized-${s.userId}`,
        isActive: false,
        anonymizedAt: new Date(),
        tokenVersion: { increment: 1 },
      },
    });
    counts.users = 1;
    counts.deviceTokens = (await tx.deviceToken.deleteMany({ where: { userId: s.userId } })).count;

    return pruneCounts(counts);
  }
}
