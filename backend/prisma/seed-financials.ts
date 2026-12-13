/**
 * seed-financials.ts
 * ------------------
 * Seeds a realistic, internally-consistent set of demo data for screenshots:
 *   - Orders (across statuses) + OrderItems + SubOrders + SubOrderItems + SubOrderAssignments
 *   - Client Invoices (INV-...)
 *   - Delivery Notes (DN-...) for delivered sub-orders
 *   - Commission Records (ACCRUED / INVOICED / PAID)
 *   - Commission Ledger Entries (running balance per trader)
 *   - Commission Invoices (COMM-...) + Trader Ledgers (monthly)
 *   - Return Requests (RET-...) across statuses + items
 *
 * Numbers are kept consistent: sellingPrice = round(supplierPrice * 1.12),
 * margin = sellingPrice - supplierPrice, sub-order/commission/ledger all derive from these.
 *
 * Safe to re-run: it first deletes the rows it owns (these tables are demo-only).
 *
 * Run:  npx ts-node --transpile-only prisma/seed-financials.ts
 */
import { PrismaClient } from "@prisma/client";
import * as bcrypt from "bcrypt";
import { assertNotProductionSeed, assertNoDefaultPasswordsInProduction } from './seed-guard';

const MARKUP = 1.12; // platform margin: client price = supplierPrice * 1.12
const round = (n: number) => Math.round(n);

// Padded sequential number generators (readable for screenshots)
const counter = (prefix: string, pad: number, start = 1) => {
  let n = start;
  return () => `${prefix}${String(n++).padStart(pad, "0")}`;
};
const nextOrderNo = counter("ORD-2026-", 4, 1001);
const nextInvNo = counter("INV-2026-", 6, 1);
const nextDnNo = counter("DN-2026-", 6, 1);
const nextCommNo = counter("COMM-2026-", 4, 1);
const nextRetNo = counter("RET-2026-", 6, 1);

// Date helpers (today is 2026-06-09 in this environment)
const day = 86400000;
const daysAgo = (d: number) => new Date(Date.now() - d * day);
// A day in June 2026 (current month) so commissions land in one ledger period
const juneDay = (d: number) => new Date(2026, 5, d, 11, 0, 0);
const JUNE_START = new Date(2026, 5, 1, 0, 0, 0);
const JUNE_END = new Date(2026, 5, 30, 23, 59, 59);

async function clean(prisma: PrismaClient) {
  console.log("🧹 Clearing existing demo financial/order data...");
  await prisma.commissionLedgerEntry.deleteMany({});
  await prisma.traderLedger.deleteMany({});
  await prisma.deliveryNote.deleteMany({});
  await prisma.commissionRecord.deleteMany({});
  await prisma.commissionInvoice.deleteMany({});
  await prisma.returnRequestItem.deleteMany({});
  await prisma.returnRequest.deleteMany({});
  await prisma.invoice.deleteMany({});
  await prisma.subOrderAssignment.deleteMany({});
  await prisma.subOrderItem.deleteMany({});
  await prisma.subOrder.deleteMany({});
  await prisma.orderItem.deleteMany({});
  await prisma.order.deleteMany({});
  await prisma.traderProfile.updateMany({ data: { commissionBalance: 0, totalOrders: 0, totalSales: 0 } });
}

async function ensureCustomers(prisma: PrismaClient) {
  const pwd = await bcrypt.hash("customer123", 10);
  const defs = [
    { email: "mostafa.kamel@example.com", name: "Mostafa Kamel", phone: "+201001112233", city: "Cairo", governorate: "Cairo", street: "14 El-Nasr St, Nasr City" },
    { email: "sara.ibrahim@example.com", name: "Sara Ibrahim", phone: "+201002223344", city: "Giza", governorate: "Giza", street: "8 El-Haram St" },
    { email: "khaled.hassan@example.com", name: "Khaled Hassan", phone: "+201003334455", city: "Alexandria", governorate: "Alexandria", street: "22 El-Geish Rd, Sidi Gaber" },
    { email: "mona.adel@example.com", name: "Mona Adel", phone: "+201004445566", city: "Mansoura", governorate: "Dakahlia", street: "5 Gehan St" },
  ];
  const customers: any[] = [];
  for (const d of defs) {
    const u = await prisma.user.upsert({
      where: { email: d.email },
      update: { name: d.name, phone: d.phone, isActive: true },
      create: { email: d.email, password: pwd, name: d.name, phone: d.phone, role: "CUSTOMER", isActive: true },
    });
    customers.push({ ...u, ...d });
  }
  return customers;
}

type Listing = { id: string; itemId: string; supplierPrice: number; item: { id: string; name: string } };

export async function seedFinancials(prisma: PrismaClient) {
  assertNoDefaultPasswordsInProduction('prisma/seed-financials.ts');
  assertNotProductionSeed(
    'prisma/seed-financials.ts',
    'deletes all orders, invoices, commission records and ledger entries, and creates demo customers with a known password',
  );

  console.log("💰 Seeding orders, invoices, returns & commission ledger...\n");
  await clean(prisma);

  const customers = await ensureCustomers(prisma);
  console.log(`✅ Customers ready: ${customers.length}`);

  const traders = await prisma.traderProfile.findMany({ include: { user: true } });
  const traderBySlug = new Map(traders.map((t) => [t.companySlug, t]));

  // Load listings grouped by trader
  const allListings = await prisma.supplierListing.findMany({
    include: { item: { select: { id: true, name: true } } },
  });
  const listingsByTrader = new Map<string, Listing[]>();
  for (const l of allListings as any[]) {
    const arr = listingsByTrader.get(l.supplierId) || [];
    arr.push(l);
    listingsByTrader.set(l.supplierId, arr);
  }

  // Scenario per trader: list of order statuses + financial behaviour
  // financial: "PAID" = invoice issued & paid, "ISSUED" = invoiced unpaid, "ACCRUED" = no invoice yet
  const scenarios: { slug: string; orders: string[]; financial: "PAID" | "ISSUED" | "ACCRUED" }[] = [
    { slug: "ahmed-elevator-supplies", orders: ["DELIVERED", "DELIVERED", "SHIPPED", "CONFIRMED"], financial: "PAID" },
    { slug: "mohamed-elevator-solutions", orders: ["DELIVERED", "DELIVERED", "CONFIRMED"], financial: "ISSUED" },
    { slug: "nile-elevator-parts", orders: ["DELIVERED", "PROCESSING", "CANCELLED"], financial: "ACCRUED" },
    { slug: "delta-lift-components", orders: ["DELIVERED", "DELIVERED"], financial: "PAID" },
    { slug: "pharaoh-elevators-trading", orders: ["DELIVERED", "CONFIRMED"], financial: "ACCRUED" },
  ];

  let custIdx = 0;
  let orderAgeIdx = 0;
  let deliveredDay = 1;
  const createdOrders: any[] = [];
  // Track delivered sub-orders per trader for the financial chain
  const deliveredByTrader = new Map<string, any[]>();

  for (const sc of scenarios) {
    const trader = traderBySlug.get(sc.slug);
    if (!trader) {
      console.warn(`⚠️  trader ${sc.slug} not found, skipping`);
      continue;
    }
    const listings = listingsByTrader.get(trader.id) || [];
    if (listings.length === 0) {
      console.warn(`⚠️  trader ${sc.slug} has no listings, skipping`);
      continue;
    }

    for (const statusKey of sc.orders) {
      const customer = customers[custIdx % customers.length];
      custIdx++;
      const createdAt = daysAgo(55 - orderAgeIdx * 2);
      orderAgeIdx++;

      // pick 1-3 distinct listings
      const n = 1 + (orderAgeIdx % 3);
      const picks: Listing[] = [];
      for (let i = 0; i < n && i < listings.length; i++) {
        picks.push(listings[(orderAgeIdx + i * 3) % listings.length]);
      }

      // Build line items
      const lines = picks.map((l, i) => {
        const qty = 1 + ((orderAgeIdx + i) % 3);
        const supplierUnit = round(l.supplierPrice);
        const sellUnit = round(supplierUnit * MARKUP);
        return {
          listing: l,
          itemId: l.itemId,
          itemName: l.item.name,
          quantity: qty,
          supplierUnit,
          sellUnit,
          subtotal: round(sellUnit * qty),
          internal: round(supplierUnit * qty),
          marginUnit: sellUnit - supplierUnit,
        };
      });
      const total = lines.reduce((s, l) => s + l.subtotal, 0);
      const internalTotal = lines.reduce((s, l) => s + l.internal, 0);
      const adminMargin = total - internalTotal;

      // Map status -> order/suborder state
      const isDelivered = statusKey === "DELIVERED";
      const isShippedLike = statusKey === "SHIPPED" || statusKey === "PROCESSING";
      const isCancelled = statusKey === "CANCELLED";
      const orderStatus = statusKey === "PROCESSING" ? "PROCESSING" : statusKey;
      const subStatus = isDelivered ? "DELIVERED" : isShippedLike ? "SHIPPED" : isCancelled ? "CANCELLED" : "ASSIGNED";
      const paymentStatus = isDelivered ? "PAID" : "PENDING";

      const shippedAt = isDelivered || isShippedLike ? new Date(createdAt.getTime() + 2 * day) : null;
      const deliveredAt = isDelivered ? juneDay(Math.min(28, deliveredDay++)) : null;
      const assignedAt = new Date(createdAt.getTime() + 1 * day);

      const shippingAddress = {
        name: customer.name,
        street: customer.street,
        city: customer.city,
        governorate: customer.governorate,
        country: "Egypt",
        phone: customer.phone,
      };

      // Create order + items
      const order = await prisma.order.create({
        data: {
          orderNumber: nextOrderNo(),
          userId: customer.id,
          traderId: trader.id,
          status: orderStatus as any,
          paymentStatus: paymentStatus as any,
          paymentMethod: "CASH_ON_DELIVERY",
          total,
          shippingCost: 0,
          tax: 0,
          internalSupplierPrice: internalTotal,
          adminMargin,
          notes: isCancelled ? "Cancelled by customer before shipping." : null,
          shippingAddress,
          billingAddress: shippingAddress,
          createdAt,
          updatedAt: deliveredAt || shippedAt || createdAt,
        },
      });

      const orderItems: any[] = [];
      for (const l of lines) {
        const oi = await prisma.orderItem.create({
          data: {
            orderId: order.id,
            itemId: l.itemId,
            quantity: l.quantity,
            price: l.sellUnit,
            subtotal: l.subtotal,
            internalSupplierPrice: l.supplierUnit,
            adminMargin: l.marginUnit,
            createdAt,
          },
        });
        orderItems.push({ ...oi, line: l });
      }

      // Single sub-order (all items from one trader)
      const subOrder = await prisma.subOrder.create({
        data: {
          orderId: order.id,
          traderId: isCancelled ? trader.id : trader.id,
          status: subStatus as any,
          total,
          internalPrice: internalTotal,
          adminMargin,
          shippingCost: 0,
          assignedAt,
          shippedAt,
          deliveredAt,
          commissionRate: 12,
          commissionAmount: isDelivered ? adminMargin : null,
          commissionAccrued: isDelivered,
          cancellationReason: isCancelled ? "Customer cancelled" : null,
          createdAt,
          updatedAt: deliveredAt || shippedAt || createdAt,
        },
      });

      for (const oi of orderItems) {
        await prisma.subOrderItem.create({ data: { subOrderId: subOrder.id, orderItemId: oi.id, createdAt } });
      }

      if (!isCancelled) {
        await prisma.subOrderAssignment.create({
          data: {
            subOrderId: subOrder.id,
            traderId: trader.id,
            supplierScore: 85,
            attemptOrder: 1,
            status: "ACCEPTED",
            assignedAt,
            respondedAt: assignedAt,
            createdAt: assignedAt,
            updatedAt: assignedAt,
          },
        });
      }

      // Client invoice (skip cancelled)
      if (!isCancelled) {
        const subtotal = total;
        const vatPercentage = 14;
        const vatAmount = round(subtotal * (vatPercentage / 100));
        await prisma.invoice.create({
          data: {
            invoiceNumber: nextInvNo(),
            invoiceType: "CLIENT",
            orderId: order.id,
            userId: customer.id,
            subtotal,
            platformFee: 0,
            vatAmount,
            vatPercentage,
            total: subtotal + vatAmount,
            items: lines.map((l) => ({
              name: l.itemName,
              sku: `EL-${l.itemId.slice(0, 6).toUpperCase()}`,
              quantity: l.quantity,
              unitPrice: l.sellUnit,
              subtotal: l.subtotal,
            })),
            clientName: customer.name,
            clientPhone: customer.phone,
            clientAddress: `${customer.street}, ${customer.city}, ${customer.governorate}, Egypt`,
            status: isDelivered ? "PAID" : "ISSUED",
            issuedAt: createdAt,
            paidAt: isDelivered ? deliveredAt : null,
            dueDate: new Date(createdAt.getTime() + 30 * day),
            createdAt,
            updatedAt: deliveredAt || createdAt,
          },
        });
      }

      // Delivery note + commission accrual for delivered
      if (isDelivered) {
        const commissionRecord = await prisma.commissionRecord.create({
          data: {
            subOrderId: subOrder.id,
            traderId: trader.id,
            orderId: order.id,
            supplierPrice: internalTotal,
            sellingPrice: total,
            margin: adminMargin,
            status: "ACCRUED",
            accruedAt: deliveredAt!,
            createdAt: deliveredAt!,
            updatedAt: deliveredAt!,
          },
        });

        await prisma.deliveryNote.create({
          data: {
            deliveryNoteNumber: nextDnNo(),
            subOrderId: subOrder.id,
            orderId: order.id,
            deliveredBy: trader.id,
            deliveredAt: deliveredAt!,
            status: "CONFIRMED",
            confirmationType: "VENDOR_CLICK",
            confirmedAt: deliveredAt!,
            confirmedBy: trader.userId,
            items: lines.map((l) => ({ itemId: l.itemId, itemName: l.itemName, quantity: l.quantity, unit: "PCS" })),
            customerDetails: {
              name: customer.name,
              address: `${customer.street}, ${customer.city}, ${customer.governorate}`,
              phone: customer.phone,
              email: customer.email,
              notes: null,
            },
            commissionRecordId: commissionRecord.id,
            createdAt: deliveredAt!,
            updatedAt: deliveredAt!,
          },
        });

        const arr = deliveredByTrader.get(trader.id) || [];
        arr.push({ order, subOrder, commissionRecord, deliveredAt, total, internalTotal, adminMargin, orderNumber: order.orderNumber });
        deliveredByTrader.set(trader.id, arr);

        // bump trader stats
        await prisma.traderProfile.update({
          where: { id: trader.id },
          data: { totalOrders: { increment: 1 }, totalSales: { increment: total } },
        });
      }

      createdOrders.push({ order, subOrder, statusKey, trader, customer, lines, isDelivered });
    }
  }

  console.log(`✅ Orders created: ${createdOrders.length}`);

  // ── Financial chain per trader: ledger entries, commission invoices, trader ledgers ──
  for (const sc of scenarios) {
    const trader = traderBySlug.get(sc.slug);
    if (!trader) continue;
    const delivered = deliveredByTrader.get(trader.id) || [];
    if (delivered.length === 0) continue;

    delivered.sort((a, b) => a.deliveredAt.getTime() - b.deliveredAt.getTime());

    let balance = 0;
    const accrued = delivered.reduce((s, d) => s + d.adminMargin, 0);

    // ACCRUED ledger entries (running balance)
    for (const d of delivered) {
      const before = balance;
      balance += d.adminMargin;
      await prisma.commissionLedgerEntry.create({
        data: {
          traderId: trader.id,
          entryType: "ACCRUED",
          amount: d.adminMargin,
          balanceBefore: before,
          balanceAfter: balance,
          commissionRecordId: d.commissionRecord.id,
          description: `Commission accrued for SubOrder ${d.subOrder.id.slice(0, 8)} (order ${d.orderNumber})`,
          createdAt: d.deliveredAt,
        },
      });
    }

    let commissionPaid = 0;
    let commissionInvoiceId: string | null = null;
    let commissionInvoiceNumber: string | null = null;

    if (sc.financial === "ISSUED" || sc.financial === "PAID") {
      const issuedAt = juneDay(8);
      const paid = sc.financial === "PAID";
      const invoice = await prisma.commissionInvoice.create({
        data: {
          invoiceNumber: nextCommNo(),
          traderId: trader.id,
          periodStart: delivered[0].deliveredAt,
          periodEnd: delivered[delivered.length - 1].deliveredAt,
          totalCommission: accrued,
          subOrdersSummary: delivered.map((d) => ({
            subOrderId: d.subOrder.id,
            projectOrderId: null,
            orderId: d.order.id,
            orderNumber: d.orderNumber,
            supplierPrice: d.internalTotal,
            sellingPrice: d.total,
            margin: d.adminMargin,
            deliveredAt: d.deliveredAt.toISOString(),
          })),
          status: paid ? "PAID" : "ISSUED",
          issuedAt,
          dueDate: new Date(issuedAt.getTime() + 30 * day),
          paidAt: paid ? juneDay(8) : null,
          createdAt: issuedAt,
          updatedAt: issuedAt,
        },
      });
      commissionInvoiceId = invoice.id;
      commissionInvoiceNumber = invoice.invoiceNumber;

      // Mark records INVOICED (or PAID)
      for (const d of delivered) {
        await prisma.commissionRecord.update({
          where: { id: d.commissionRecord.id },
          data: {
            status: paid ? "PAID" : "INVOICED",
            invoiceId: invoice.id,
            invoicedAt: issuedAt,
            paidAt: paid ? juneDay(8) : null,
          },
        });
      }

      if (paid) {
        const before = balance;
        balance -= accrued;
        commissionPaid = accrued;
        await prisma.commissionLedgerEntry.create({
          data: {
            traderId: trader.id,
            entryType: "PAID",
            amount: -accrued,
            balanceBefore: before,
            balanceAfter: balance,
            invoiceId: invoice.id,
            description: `Payment for invoice ${invoice.invoiceNumber}`,
            createdAt: juneDay(8),
          },
        });
      }
    }

    // Trader monthly ledger (June 2026)
    await prisma.traderLedger.create({
      data: {
        traderId: trader.id,
        periodStart: JUNE_START,
        periodEnd: JUNE_END,
        periodLabel: "June 2026",
        openingBalance: 0,
        commissionAccrued: accrued,
        commissionPaid,
        closingBalance: balance,
        details: {
          subOrderCount: delivered.length,
          invoiceIds: commissionInvoiceId ? [commissionInvoiceId] : [],
          invoiceNumbers: commissionInvoiceNumber ? [commissionInvoiceNumber] : [],
          calculatedAt: juneDay(9).toISOString(),
        },
        createdAt: juneDay(9),
        updatedAt: juneDay(9),
      },
    });

    // Final outstanding balance on the trader profile
    await prisma.traderProfile.update({
      where: { id: trader.id },
      data: { commissionBalance: balance },
    });
  }
  console.log("✅ Commission records, ledger entries, commission invoices & trader ledgers created");

  // ── Returns across statuses (only on delivered orders) ──
  const deliveredOrders = createdOrders.filter((o) => o.isDelivered);
  const returnPlan: { status: string; reason: string; type: string; exchange?: boolean }[] = [
    { status: "COMPLETED", reason: "Wrong size delivered, replaced with correct unit", type: "EXCHANGE", exchange: true },
    { status: "APPROVED", reason: "Item arrived with a dented casing", type: "EXCHANGE" },
    { status: "UNDER_REVIEW", reason: "Customer reports intermittent fault", type: "EXCHANGE" },
    { status: "REQUESTED", reason: "Ordered wrong capacity model", type: "EXCHANGE" },
    { status: "REJECTED", reason: "Return window exceeded / no defect found", type: "EXCHANGE" },
  ];

  let retCount = 0;
  for (let i = 0; i < returnPlan.length && i < deliveredOrders.length; i++) {
    const plan = returnPlan[i];
    const src = deliveredOrders[i];
    const oi = await prisma.orderItem.findFirst({ where: { orderId: src.order.id } });
    if (!oi) continue;

    const requestedAt = juneDay(2 + i);
    const reviewedAt = ["UNDER_REVIEW", "APPROVED", "REJECTED", "PROCESSING", "COMPLETED"].includes(plan.status)
      ? juneDay(3 + i)
      : null;
    const approvedAt = ["APPROVED", "PROCESSING", "COMPLETED"].includes(plan.status) ? juneDay(4 + i) : null;
    const completedAt = plan.status === "COMPLETED" ? juneDay(5 + i) : null;

    const rr = await prisma.returnRequest.create({
      data: {
        returnNumber: nextRetNo(),
        orderId: src.order.id,
        traderId: src.trader.id,
        userId: src.customer.id,
        returnType: plan.type as any,
        status: plan.status as any,
        reason: plan.reason,
        isShippingError: false,
        notes: plan.status === "REJECTED" ? "Inspected — unit functions within spec." : null,
        requestedAt,
        reviewedAt,
        approvedAt,
        completedAt,
      },
    });

    await prisma.returnRequestItem.create({
      data: {
        returnRequestId: rr.id,
        orderItemId: oi.id,
        quantity: 1,
        reason: plan.reason,
        exchangeItemId: plan.exchange ? oi.itemId : null,
        exchangeQuantity: plan.exchange ? 1 : null,
      },
    });
    retCount++;
  }
  console.log(`✅ Return requests created: ${retCount}`);

  // ── Summary ──
  const counts = {
    orders: await prisma.order.count(),
    orderItems: await prisma.orderItem.count(),
    subOrders: await prisma.subOrder.count(),
    invoices: await prisma.invoice.count(),
    deliveryNotes: await prisma.deliveryNote.count(),
    commissionRecords: await prisma.commissionRecord.count(),
    commissionLedgerEntries: await prisma.commissionLedgerEntry.count(),
    commissionInvoices: await prisma.commissionInvoice.count(),
    traderLedgers: await prisma.traderLedger.count(),
    returnRequests: await prisma.returnRequest.count(),
  };
  console.log("\n📊 Summary:", JSON.stringify(counts, null, 2));
  console.log("\n🎉 Financial / order demo data seeded.");
}

// Allow running standalone:  npx ts-node --transpile-only prisma/seed-financials.ts
if (require.main === module) {
  const prisma = new PrismaClient();
  seedFinancials(prisma)
    .catch((e) => {
      console.error("❌ Seed error:", e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
