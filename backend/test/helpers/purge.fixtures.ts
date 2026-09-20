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
