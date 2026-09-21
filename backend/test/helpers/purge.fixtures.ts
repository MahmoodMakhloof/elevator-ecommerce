import { PrismaClient } from '@prisma/client';
import { createCategory, createSubCategory, createItem, createListing, createSection } from './fixtures';

let n = 0;
const uniq = () => `${Date.now()}-${++n}-${process.pid}`;

export interface TraderSubtree {
  traderId: string;
  traderUserId: string;
  customerId: string;
  orderId: string;
  orderItemId: string;
  subOrderId: string;
  invoiceId: string;
  commissionRecordId: string;
  commissionInvoiceId: string;
  ledgerEntryId: string;
  traderLedgerId: string;
  returnRequestId: string;
  deliveryNoteId: string;
  listingId: string;
  reviewId: string;
  itemRequestId: string;
  cabinMaterialId: string;
  traderSectionId: string;
  /** A project owned by a DIFFERENT installer that merely references the trader. */
  foreignProjectId: string;
  foreignInstallerId: string;
  /** Every id belonging to the trader, for the dangling-reference sweep. */
  ownedIds: string[];
}

/**
 * Seeds a trader carrying one of everything the purge has to traverse: an
 * order with items and an assignment, a sub-order, an invoice, a commission
 * record, a commission invoice, a ledger entry and a ledger period, a return,
 * a delivery note, a listing, a review, an item request, a cabin material and
 * a section link.
 *
 * It also seeds a project owned by a SEPARATE installer that merely references
 * the trader via assignedTraderId. That row is the trap: it is reachable from
 * the trader but belongs to someone else, and a purge that follows the edge
 * destroys a third party's RFQ.
 */
export async function seedTraderSubtree(prisma: PrismaClient): Promise<TraderSubtree> {
  const u = uniq();

  const traderUser = await prisma.user.create({
    data: {
      email: `purge-trader-${u}@test.local`,
      password: 'not-a-real-hash',
      name: `Purge Trader ${u}`,
      role: 'TRADER',
    },
  });
  const trader = await prisma.traderProfile.create({
    data: {
      userId: traderUser.id,
      companyName: `Purge Co ${u}`,
      companySlug: `purge-co-${u}`,
      isActive: true,
      isVerified: true,
    },
  });

  const customer = await prisma.user.create({
    data: {
      email: `purge-customer-${u}@test.local`,
      password: 'not-a-real-hash',
      name: `Purge Customer ${u}`,
      role: 'CUSTOMER',
    },
  });

  const parent = await createCategory(prisma);
  const category = await createSubCategory(prisma, parent.id);
  const item = await createItem(prisma, { categoryId: category.id });
  const listing = await createListing(prisma, { itemId: item.id, supplierId: trader.id });

  const order = await prisma.order.create({
    data: {
      orderNumber: `PURGE-ORD-${u}`,
      userId: customer.id,
      traderId: trader.id,
      total: 5000,
      status: 'DELIVERED',
      paymentStatus: 'PAID',
    },
  });
  const orderItem = await prisma.orderItem.create({
    data: { orderId: order.id, itemId: item.id, quantity: 2, price: 2500, subtotal: 5000 },
  });
  await prisma.orderAssignment.create({
    data: {
      orderId: order.id,
      supplierId: trader.id,
      timeoutAt: new Date(Date.now() + 86_400_000),
    },
  });

  const subOrder = await prisma.subOrder.create({
    data: { orderId: order.id, traderId: trader.id, total: 5000, status: 'DELIVERED' },
  });
  await prisma.subOrderItem.create({
    data: { subOrderId: subOrder.id, orderItemId: orderItem.id },
  });
  await prisma.subOrderAssignment.create({
    data: { subOrderId: subOrder.id, traderId: trader.id },
  });

  const commissionRecord = await prisma.commissionRecord.create({
    data: {
      traderId: trader.id,
      orderId: order.id,
      subOrderId: subOrder.id,
      supplierPrice: 4000,
      sellingPrice: 5000,
      margin: 1000,
    },
  });

  const deliveryNote = await prisma.deliveryNote.create({
    data: {
      deliveryNoteNumber: `PURGE-DN-${u}`,
      orderId: order.id,
      subOrderId: subOrder.id,
      commissionRecordId: commissionRecord.id,
      deliveredBy: trader.id,
      items: [{ name: 'x', quantity: 2 }],
      customerDetails: { name: 'Purge Customer' },
    },
  });

  const invoice = await prisma.invoice.create({
    data: {
      invoiceNumber: `PURGE-INV-${u}`,
      orderId: order.id,
      subOrderId: subOrder.id,
      userId: customer.id,
      subtotal: 4386,
      total: 5000,
      items: [{ name: 'x', quantity: 2 }],
    },
  });

  const commissionInvoice = await prisma.commissionInvoice.create({
    data: {
      invoiceNumber: `PURGE-CINV-${u}`,
      traderId: trader.id,
      periodStart: new Date('2026-09-01'),
      periodEnd: new Date('2026-09-30'),
      totalCommission: 1000,
    },
  });

  const ledgerEntry = await prisma.commissionLedgerEntry.create({
    data: {
      traderId: trader.id,
      commissionRecordId: commissionRecord.id,
      invoiceId: commissionInvoice.id,
      entryType: 'ACCRUAL',
      amount: 1000,
      balanceBefore: 0,
      balanceAfter: 1000,
    },
  });

  const traderLedger = await prisma.traderLedger.create({
    data: {
      traderId: trader.id,
      periodStart: new Date('2026-09-01'),
      periodEnd: new Date('2026-09-30'),
      periodLabel: `2026-09-${u}`,
    },
  });

  const returnRequest = await prisma.returnRequest.create({
    data: {
      returnNumber: `PURGE-RET-${u}`,
      orderId: order.id,
      traderId: trader.id,
      userId: customer.id,
      reason: 'damaged',
    },
  });
  await prisma.returnRequestItem.create({
    data: { returnRequestId: returnRequest.id, orderItemId: orderItem.id, quantity: 1 },
  });

  const review = await prisma.review.create({
    data: { userId: customer.id, traderId: trader.id, orderId: order.id, rating: 5 },
  });

  const itemRequest = await prisma.itemRequest.create({
    data: { supplierId: trader.id, name: `Purge Request ${u}`, categoryId: category.id },
  });

  const cabinMaterial = await prisma.cabinMaterial.create({
    data: { manufacturerId: trader.id, kind: 'WALL', name: `Purge Material ${u}` },
  });

  const section = await createSection(prisma);
  const traderSection = await prisma.traderSection.create({
    data: { traderId: trader.id, sectionId: section.id },
  });

  await prisma.notification.create({
    data: {
      traderId: trader.id,
      type: 'SYSTEM_ALERT',
      title: 'Purge notification',
      message: 'belongs to the trader',
    },
  });

  // The trap: another installer's RFQ that merely references this trader.
  const foreignInstaller = await prisma.user.create({
    data: {
      email: `purge-installer-${u}@test.local`,
      password: 'not-a-real-hash',
      name: `Foreign Installer ${u}`,
      role: 'CUSTOMER',
    },
  });
  const foreignProject = await prisma.project.create({
    data: {
      installerId: foreignInstaller.id,
      assignedTraderId: trader.id,
      name: `Foreign Project ${u}`,
      buildingsCount: 1,
      floorsPerBuilding: 5,
      elevatorsCount: 1,
    },
  });

  return {
    traderId: trader.id,
    traderUserId: traderUser.id,
    customerId: customer.id,
    orderId: order.id,
    orderItemId: orderItem.id,
    subOrderId: subOrder.id,
    invoiceId: invoice.id,
    commissionRecordId: commissionRecord.id,
    commissionInvoiceId: commissionInvoice.id,
    ledgerEntryId: ledgerEntry.id,
    traderLedgerId: traderLedger.id,
    returnRequestId: returnRequest.id,
    deliveryNoteId: deliveryNote.id,
    listingId: listing.id,
    reviewId: review.id,
    itemRequestId: itemRequest.id,
    cabinMaterialId: cabinMaterial.id,
    traderSectionId: traderSection.id,
    foreignProjectId: foreignProject.id,
    foreignInstallerId: foreignInstaller.id,
    ownedIds: [
      trader.id,
      traderUser.id,
      order.id,
      orderItem.id,
      subOrder.id,
      invoice.id,
      commissionRecord.id,
      commissionInvoice.id,
      ledgerEntry.id,
      traderLedger.id,
      returnRequest.id,
      deliveryNote.id,
      listing.id,
      review.id,
      itemRequest.id,
      cabinMaterial.id,
      traderSection.id,
    ],
  };
}

export interface CustomerSubtree {
  customerId: string;
  /** The trader who supplied the customer's order — must survive the purge. */
  supplierTraderId: string;
  /** The admin who confirmed the deposit — must survive the purge. */
  adminId: string;
  orderId: string;
  invoiceId: string;
  commissionRecordId: string;
  ledgerEntryId: string;
  walletId: string;
  cabinOrderId: string;
  cabinDesignId: string;
  projectId: string;
  ownedIds: string[];
}

/**
 * Seeds a customer carrying one of everything a person accumulates: an order
 * supplied by a trader (whose commission record and ledger entry hang off it),
 * a wallet with a transaction and a top-up, an RFQ project, a cabin design and
 * a cabin order with a deposit movement, plus the addresses, favorites,
 * tickets, notifications and chat history that cascade.
 *
 * The supplying trader and the confirming admin are separate accounts on
 * purpose: purging the customer must not touch either.
 */
export async function seedCustomerSubtree(prisma: PrismaClient): Promise<CustomerSubtree> {
  const u = uniq();

  const admin = await prisma.user.create({
    data: {
      email: `purge-admin-${u}@test.local`,
      password: 'not-a-real-hash',
      name: `Purge Admin ${u}`,
      role: 'ADMIN',
    },
  });

  const traderUser = await prisma.user.create({
    data: {
      email: `purge-supplier-${u}@test.local`,
      password: 'not-a-real-hash',
      name: `Purge Supplier ${u}`,
      role: 'TRADER',
    },
  });
  const trader = await prisma.traderProfile.create({
    data: {
      userId: traderUser.id,
      companyName: `Supplier Co ${u}`,
      companySlug: `supplier-co-${u}`,
    },
  });

  const customer = await prisma.user.create({
    data: {
      email: `purge-buyer-${u}@test.local`,
      password: 'not-a-real-hash',
      name: `Purge Buyer ${u}`,
      role: 'CUSTOMER',
    },
  });

  const parent = await createCategory(prisma);
  const category = await createSubCategory(prisma, parent.id);
  const item = await createItem(prisma, { categoryId: category.id });

  const order = await prisma.order.create({
    data: {
      orderNumber: `BUYER-ORD-${u}`,
      userId: customer.id,
      traderId: trader.id,
      total: 3000,
      status: 'DELIVERED',
      paymentStatus: 'PAID',
      // Audit columns naming an admin on somebody else's order.
      depositConfirmedBy: admin.id,
    },
  });
  const orderItem = await prisma.orderItem.create({
    data: { orderId: order.id, itemId: item.id, quantity: 1, price: 3000, subtotal: 3000 },
  });
  const subOrder = await prisma.subOrder.create({
    data: { orderId: order.id, traderId: trader.id, total: 3000, status: 'DELIVERED' },
  });
  await prisma.subOrderItem.create({
    data: { subOrderId: subOrder.id, orderItemId: orderItem.id },
  });

  const invoice = await prisma.invoice.create({
    data: {
      invoiceNumber: `BUYER-INV-${u}`,
      orderId: order.id,
      userId: customer.id,
      subtotal: 2632,
      total: 3000,
      items: [{ name: 'x', quantity: 1 }],
    },
  });

  // The commission belongs to the TRADER, but hangs off the customer's order.
  const commissionRecord = await prisma.commissionRecord.create({
    data: {
      traderId: trader.id,
      orderId: order.id,
      subOrderId: subOrder.id,
      supplierPrice: 2500,
      sellingPrice: 3000,
      margin: 500,
    },
  });
  const ledgerEntry = await prisma.commissionLedgerEntry.create({
    data: {
      traderId: trader.id,
      commissionRecordId: commissionRecord.id,
      entryType: 'ACCRUAL',
      amount: 500,
      balanceBefore: 0,
      balanceAfter: 500,
    },
  });

  const wallet = await prisma.customerWallet.create({
    data: { userId: customer.id, balance: 0 },
  });
  await prisma.walletTransaction.create({
    data: {
      walletId: wallet.id,
      type: 'CREDIT',
      reason: 'TOPUP',
      amount: 100,
      balanceBefore: 0,
      balanceAfter: 100,
      createdById: admin.id,
    },
  });
  await prisma.walletTopup.create({
    data: {
      walletId: wallet.id,
      amount: 100,
      referenceCode: `TOP-${u}`,
      reviewedById: admin.id,
    },
  });

  const project = await prisma.project.create({
    data: {
      installerId: customer.id,
      name: `Buyer Project ${u}`,
      buildingsCount: 1,
      floorsPerBuilding: 4,
      elevatorsCount: 1,
    },
  });
  await prisma.projectSpecification.create({
    data: {
      projectId: project.id,
      elevatorIndex: 0,
      capacityKg: 630,
      speedMps: 1,
      stops: 4,
      doorType: 'AUTOMATIC',
      machineType: 'GEARLESS',
      controlType: 'MICROPROCESSOR',
    },
  });

  const cabinDesign = await prisma.cabinDesign.create({
    data: {
      userId: customer.id,
      manufacturerId: trader.id,
      widthMm: 1100,
      depthMm: 1400,
      heightMm: 2200,
      doorPlacements: [],
    },
  });
  const cabinOrder = await prisma.cabinOrder.create({
    data: {
      orderNumber: `BUYER-CAB-${u}`,
      cabinDesignId: cabinDesign.id,
      userId: customer.id,
      manufacturerId: trader.id,
      total: 40000,
      configSnapshot: {},
      depositStatus: 'SETTLED',
    },
  });
  await prisma.depositTransaction.create({
    data: {
      cabinOrderId: cabinOrder.id,
      type: 'RECEIVED',
      amount: 10000,
      performedById: admin.id,
    },
  });

  await prisma.address.create({
    data: {
      userId: customer.id,
      label: 'Home',
      street: '1 Test St',
      city: 'Cairo',
      governorate: 'Cairo',
    },
  });
  await prisma.favorite.create({ data: { userId: customer.id, itemId: item.id } });
  await prisma.supportTicket.create({
    data: { userId: customer.id, title: 'Help', message: 'Please help' },
  });
  await prisma.notification.create({
    data: { userId: customer.id, type: 'SYSTEM_ALERT', title: 'Hi', message: 'Hello' },
  });
  const conversation = await prisma.chatConversation.create({ data: { userId: customer.id } });
  await prisma.chatMessage.create({
    data: { conversationId: conversation.id, role: 'user', content: 'hi' },
  });
  await prisma.review.create({
    data: { userId: customer.id, traderId: trader.id, orderId: order.id, rating: 4 },
  });

  const serviceRequest = await prisma.serviceRequest.create({
    data: {
      referenceCode: `SRV-PURGE${Date.now().toString(36).slice(-4).toUpperCase()}`,
      customerId: customer.id,
      type: 'REPAIR',
      status: 'QUOTED',
      buildingType: 'RESIDENTIAL',
      floors: 5,
      governorate: 'Cairo',
      city: 'Cairo',
      street: '1 Test St',
      contactName: 'Purge Me',
      contactPhone: '01000000000',
      inspectionFee: 500,
    },
  });
  await prisma.serviceQuote.create({
    data: {
      requestId: serviceRequest.id,
      lines: [],
      subtotal: 1000,
      inspectionCredit: 500,
      total: 500,
      depositPercent: 30,
      depositAmount: 150,
      validUntil: new Date(Date.now() + 86400000),
    },
  });

  return {
    customerId: customer.id,
    supplierTraderId: trader.id,
    adminId: admin.id,
    orderId: order.id,
    invoiceId: invoice.id,
    commissionRecordId: commissionRecord.id,
    ledgerEntryId: ledgerEntry.id,
    walletId: wallet.id,
    cabinOrderId: cabinOrder.id,
    cabinDesignId: cabinDesign.id,
    projectId: project.id,
    ownedIds: [
      customer.id,
      order.id,
      orderItem.id,
      subOrder.id,
      invoice.id,
      commissionRecord.id,
      ledgerEntry.id,
      wallet.id,
      cabinOrder.id,
      cabinDesign.id,
      project.id,
      conversation.id,
    ],
  };
}

export interface SharedOrderFixture {
  orderId: string;
  customerId: string;
  traderAId: string;
  traderBId: string;
  subOrderAId: string;
  subOrderBId: string;
  invoiceAId: string;
  invoiceBId: string;
}

/**
 * One customer order fulfilled by TWO traders, each with their own sub-order
 * and sub-order invoice.
 *
 * This is the case that decides whether an order is deletable at all: purging
 * trader A by deleting the order would take trader B's fulfilment record and
 * the customer's purchase with it.
 */
export async function seedSharedOrder(prisma: PrismaClient): Promise<SharedOrderFixture> {
  const u = uniq();

  const mkTrader = async (tag: string) => {
    const user = await prisma.user.create({
      data: {
        email: `shared-${tag}-${u}@test.local`,
        password: 'not-a-real-hash',
        name: `Shared ${tag} ${u}`,
        role: 'TRADER',
      },
    });
    return prisma.traderProfile.create({
      data: {
        userId: user.id,
        companyName: `Shared ${tag} Co ${u}`,
        companySlug: `shared-${tag}-co-${u}`,
      },
    });
  };

  const traderA = await mkTrader('a');
  const traderB = await mkTrader('b');

  const customer = await prisma.user.create({
    data: {
      email: `shared-buyer-${u}@test.local`,
      password: 'not-a-real-hash',
      name: `Shared Buyer ${u}`,
      role: 'CUSTOMER',
    },
  });

  const order = await prisma.order.create({
    data: {
      orderNumber: `SHARED-ORD-${u}`,
      userId: customer.id,
      traderId: traderA.id,
      total: 8000,
      status: 'DELIVERED',
      paymentStatus: 'PAID',
    },
  });

  const mkSub = async (traderId: string, tag: string) => {
    const sub = await prisma.subOrder.create({
      data: { orderId: order.id, traderId, total: 4000, status: 'DELIVERED' },
    });
    // Per-trader invoices hang off the SUB-order, not the parent order:
    // invoices are unique on (orderId, invoiceType), so two traders on one
    // order cannot both issue a CLIENT invoice against it.
    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber: `SHARED-INV-${tag}-${u}`,
        subOrderId: sub.id,
        invoiceType: 'SUPPLIER_INTERNAL',
        userId: customer.id,
        subtotal: 3509,
        total: 4000,
        items: [{ name: tag, quantity: 1 }],
      },
    });
    return { sub, invoice };
  };

  const a = await mkSub(traderA.id, 'a');
  const b = await mkSub(traderB.id, 'b');

  return {
    orderId: order.id,
    customerId: customer.id,
    traderAId: traderA.id,
    traderBId: traderB.id,
    subOrderAId: a.sub.id,
    subOrderBId: b.sub.id,
    invoiceAId: a.invoice.id,
    invoiceBId: b.invoice.id,
  };
}
