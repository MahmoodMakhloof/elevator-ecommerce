import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createItem, createSection } from '../helpers/fixtures';
import { toNumber } from '../../src/common/money.util';
import { formatEGP } from '../../src/common/invoice-template';
import { CommissionService } from '../../src/commissions/commission.service';
import { CommissionInvoiceService } from '../../src/commissions/commission-invoice.service';

jest.mock('../../src/common/pdf.util', () => ({
  htmlToPdf: jest.fn(async () => Buffer.from('%PDF-1.4\n%mock\n')),
}));

const P = '/api/v1';

/**
 * Money a supplier is owed or owes, end to end:
 *  - held money (deposit share / full prepayment) on a delivered sub-order is
 *    booked to the supplier (DEPOSIT_PAYABLE) and netted with the dues once;
 *  - admin supplier payouts (list, record, dues netting, idempotency);
 *  - the ledger chain stays consistent under concurrent deliveries;
 *  - exact dues reversal on returned lines, waivers on invoiced records;
 *  - one balance truth across every supplier-facing balance endpoint;
 *  - supplier-facing responses and documents carry no margin.
 */
describe('Supplier money: held money, payouts, position (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let traderA: TestActor;
  let traderB: TestActor;
  let traderC: TestActor;
  let traderD: TestActor;
  let customer: TestActor;
  /** Shipping is priced at ship time, which needs the customer's governorate. */
  let destinationSectionId: string;

  const http = () => request(app.getHttpServer());

  /** Order + one line + an ASSIGNED sub-order: qty × (price customer / supplierPrice supplier). */
  const seed = async (opts: {
    trader: TestActor;
    qty?: number;
    price?: number;
    supplierPrice?: number;
    order?: Record<string, any>;
    lines?: Array<{ qty: number; price: number; supplierPrice: number }>;
  }) => {
    const lines = opts.lines ?? [
      { qty: opts.qty ?? 10, price: opts.price ?? 103, supplierPrice: opts.supplierPrice ?? 100 },
    ];
    const total = lines.reduce((a, l) => a + l.qty * l.price, 0);
    const internal = lines.reduce((a, l) => a + l.qty * l.supplierPrice, 0);
    const order = await prisma.order.create({
      data: {
        orderNumber: `SM-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        userId: customer.id,
        status: 'PROCESSING',
        paymentStatus: 'PENDING',
        paymentMethod: 'CASH_ON_DELIVERY',
        total,
        destinationSectionId,
        shippingAddress: { name: 'Buyer', street: '1 St', city: 'Cairo', phone: '0100' },
        ...opts.order,
      },
    });
    const orderItems = [];
    for (const l of lines) {
      const item = await createItem(prisma);
      orderItems.push(
        await prisma.orderItem.create({
          data: {
            orderId: order.id,
            itemId: item.id,
            quantity: l.qty,
            price: l.price,
            subtotal: l.qty * l.price,
            internalSupplierPrice: l.supplierPrice,
            adminMargin: l.price - l.supplierPrice,
          },
        }),
      );
    }
    const subOrder = await prisma.subOrder.create({
      data: {
        orderId: order.id,
        traderId: opts.trader.traderProfileId!,
        status: 'ASSIGNED',
        total,
        internalPrice: internal,
        adminMargin: total - internal,
        assignedAt: new Date(),
        subOrderItems: { create: orderItems.map((oi) => ({ orderItemId: oi.id })) },
      },
    });
    return { order, subOrder, orderItems };
  };

  const ship = (trader: TestActor, id: string) =>
    http().patch(`${P}/sub-orders/${id}/status`).set(auth(trader)).send({ status: 'SHIPPED', shippingClass: 'SMALL' }).expect(200);
  const deliver = (trader: TestActor, id: string) =>
    http().patch(`${P}/sub-orders/${id}/status`).set(auth(trader)).send({ status: 'DELIVERED' }).expect(200);
  const deliverFresh = async (trader: TestActor, id: string) => {
    await ship(trader, id);
    await deliver(trader, id);
  };

  const balanceOf = async (t: TestActor) =>
    toNumber(
      (await prisma.traderProfile.findUniqueOrThrow({ where: { id: t.traderProfileId! } })).commissionBalance,
    );

  const verifyLedger = async (t: TestActor) => {
    const res = await http()
      .get(`${P}/admin/commissions/traders/${t.traderProfileId}/ledger/verify`)
      .set(auth(admin))
      .expect(200);
    expect(res.body.discrepancies).toEqual([]);
    expect(res.body.integrity).toBe(true);
  };

  /** Every key anywhere in a JSON payload. */
  const allKeys = (value: any, acc = new Set<string>()): Set<string> => {
    if (Array.isArray(value)) value.forEach((v) => allKeys(v, acc));
    else if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) {
        acc.add(k);
        allKeys(v, acc);
      }
    }
    return acc;
  };
  const MARGIN_KEYS = ['margin', 'priceMargin', 'supplierCommission', 'sellingPrice', 'adminMargin', 'commissionAmount', 'commissionRate', 'defaultCommissionRate', 'customCommissionRate'];

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    destinationSectionId = (await createSection(prisma, { name: 'Cairo' })).id;
    admin = await createActor(app, 'ADMIN');
    traderA = await createActor(app, 'TRADER');
    traderB = await createActor(app, 'TRADER');
    traderC = await createActor(app, 'TRADER');
    traderD = await createActor(app, 'TRADER');
    customer = await createActor(app, 'CUSTOMER');
  });

  afterAll(async () => {
    await app.close();
  });

  // ─────────────────────────── 1. held money ───────────────────────────

  describe('held money on delivered sub-orders reaches the supplier', () => {
    let prepaidOrderNumber: string;
    let partialSubOrderId: string;
    let codRecordId: string;

    it('full prepayment: DEPOSIT_PAYABLE −held then ACCRUED +dues; dues collected on the spot', async () => {
      // 10 × 103 to the customer, 10 × 100 to the supplier → dues 30, held 1030.
      const { order, subOrder } = await seed({
        trader: traderA,
        order: {
          paymentMethod: 'BANK_TRANSFER',
          paymentStatus: 'PAID',
          depositStatus: 'CONFIRMED',
          depositPercent: 1,
          depositAmount: 1030,
        },
      });
      prepaidOrderNumber = order.orderNumber;
      await deliverFresh(traderA, subOrder.id);

      const record = await prisma.commissionRecord.findFirstOrThrow({ where: { subOrderId: subOrder.id } });
      expect(toNumber(record.margin)).toBeCloseTo(30, 6);
      expect(record.status).toBe('PAID'); // never invoiced

      const entries = await prisma.commissionLedgerEntry.findMany({
        where: { commissionRecordId: record.id },
        orderBy: { createdAt: 'asc' },
      });
      // Held money first, then the dues taken out of it: the running balance
      // never shows the supplier owing dues on an order the platform collected.
      expect(entries.map((e) => [e.entryType, toNumber(e.amount), toNumber(e.balanceAfter)])).toEqual([
        ['DEPOSIT_PAYABLE', -1030, -1030],
        ['ACCRUED', 30, -1000],
      ]);
      expect(await balanceOf(traderA)).toBeCloseTo(-1000, 6);
      await verifyLedger(traderA);
    });

    it('delivering again (retry) never books the held money twice', async () => {
      const so = await prisma.subOrder.findFirstOrThrow({
        where: { traderId: traderA.traderProfileId!, order: { orderNumber: prepaidOrderNumber } },
      });
      await app.get(CommissionService).accrueCommission(so.id);
      expect(
        await prisma.commissionLedgerEntry.count({ where: { traderId: traderA.traderProfileId!, entryType: 'DEPOSIT_PAYABLE' } }),
      ).toBe(1);
      expect(await balanceOf(traderA)).toBeCloseTo(-1000, 6);
    });

    it('COD with a confirmed partial deposit: only the deposit share is held for the supplier', async () => {
      const { subOrder } = await seed({
        trader: traderA,
        order: { depositStatus: 'CONFIRMED', depositPercent: 0.25, depositAmount: 250 },
      });
      partialSubOrderId = subOrder.id;
      await deliverFresh(traderA, subOrder.id);
      // −1000 + 30 dues − 250 held = −1220
      expect(await balanceOf(traderA)).toBeCloseTo(-1220, 6);
      const record = await prisma.commissionRecord.findFirstOrThrow({ where: { subOrderId: subOrder.id } });
      expect(record.status).toBe('PAID');
    });

    it('plain COD: dues accrue as before (ACCRUED, no held money)', async () => {
      const { subOrder } = await seed({ trader: traderA });
      await deliverFresh(traderA, subOrder.id);
      const record = await prisma.commissionRecord.findFirstOrThrow({ where: { subOrderId: subOrder.id } });
      codRecordId = record.id;
      expect(record.status).toBe('ACCRUED');
      expect(await balanceOf(traderA)).toBeCloseTo(-1190, 6);
      await verifyLedger(traderA);
    });

    it('supplier position: what they are owed, in neutral wording, no margin anywhere', async () => {
      const res = await http().get(`${P}/trader/commissions/position`).set(auth(traderA)).expect(200);
      expect(res.body).toMatchObject({
        youOwePlatform: 0,
        platformOwesYou: 1190,
        net: -1190,
        netDirection: 'PLATFORM_OWES_YOU',
        creditBlocked: false,
        unpaidInvoices: [],
        nextInvoiceEstimate: 30,
        lastPayment: null,
      });
      // The two halves behind the net: held money the platform still sits on,
      // and dues not settled yet. Without them a netted-out supplier reads
      // «عليك للمنصة ٠» next to a non-zero next invoice and cannot tell why.
      expect(res.body.heldForYou).toBeCloseTo(1220, 6);
      expect(res.body.duesOutstanding).toBeCloseTo(30, 6);
      expect(res.body.duesOutstanding - res.body.heldForYou).toBeCloseTo(res.body.net, 6);
      const types = res.body.recentEntries.map((e: any) => e.type);
      expect(types).toEqual(expect.arrayContaining(['DUES_ADDED', 'HELD_MONEY_CREDITED']));
      const held = res.body.recentEntries.find(
        (e: any) => e.type === 'HELD_MONEY_CREDITED' && e.reference === prepaidOrderNumber,
      );
      expect(held).toMatchObject({ amount: -1030, orderNumber: prepaidOrderNumber });
      // Dues the platform took out of money it held read as a deduction, not a debt.
      const taken = res.body.recentEntries.find(
        (e: any) => e.reference === prepaidOrderNumber && e.amount === 30,
      );
      expect(taken).toMatchObject({ type: 'DUES_TAKEN_FROM_HELD', balanceAfter: -1000 });
      expect(res.body.recentEntries[0].balanceAfter).toBeCloseTo(-1190, 6);
      for (const key of MARGIN_KEYS) expect(allKeys(res.body).has(key)).toBe(false);

      const statement = await http()
        .get(`${P}/trader/commissions/statement?page=1&limit=2`)
        .set(auth(traderA))
        .expect(200);
      expect(statement.body.entries).toHaveLength(2);
      expect(statement.body.total).toBe(5);
    });

    it('order-details HTML for the supplier prints their prices, what they are owed and what to collect — never the customer total', async () => {
      const res = await http()
        .get(`${P}/sub-orders/${partialSubOrderId}/order-details-html`)
        .set(auth(traderA))
        .expect(200);
      // customer total 1030, deposit 250 held → collect 780 + the shipment's
      // shipping fee (the courier collects it too), owed 1000
      const { deliveryFee } = await prisma.subOrder.findUniqueOrThrow({ where: { id: partialSubOrderId } });
      expect(res.body.html).not.toContain(formatEGP(1030));
      expect(res.body.html).toContain(formatEGP(780 + Number(deliveryFee ?? 0)));
      expect(res.body.html).toContain(formatEGP(1000));
      expect(res.body.html).toContain('مستحقك');
      expect(res.body.html).toContain('الدفع عند الاستلام');

      const asAdmin = await http()
        .get(`${P}/sub-orders/${partialSubOrderId}/order-details-html`)
        .set(auth(admin))
        .expect(200);
      expect(asAdmin.body.html).toContain(formatEGP(1030));
    });

    // ─────────────────────────── admin payouts ───────────────────────────

    it('holds prepaid money until the customer acknowledges or the 7-day window passes', async () => {
      // Owner decision (2026-09-25 audit): a supplier self-marking DELIVERED on
      // a prepaid order must not unlock the customer's money on the spot.
      const held = await http().get(`${P}/admin/commissions/supplier-payables`).set(auth(admin)).expect(200);
      const heldRow = held.body.find((r: any) => r.traderId === traderA.traderProfileId);
      expect(heldRow?.payableNow ?? 0).toBeLessThan(1190);
      await http()
        .post(`${P}/admin/commissions/traders/${traderA.traderProfileId}/payouts`)
        .set(auth(admin))
        .send({ reference: 'TRX-TOO-EARLY', method: 'BANK_TRANSFER' })
        .expect(400);

      // The hold window elapses.
      const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
      await prisma.subOrder.updateMany({
        where: { traderId: traderA.traderProfileId!, status: 'DELIVERED' },
        data: { deliveredAt: eightDaysAgo },
      });
    });

    it('admin supplier-payables lists what the platform owes; suppliers cannot see it', async () => {
      await http().get(`${P}/admin/commissions/supplier-payables`).set(auth(traderA)).expect(403);
      const res = await http().get(`${P}/admin/commissions/supplier-payables`).set(auth(admin)).expect(200);
      const row = res.body.find((r: any) => r.traderId === traderA.traderProfileId);
      expect(row).toMatchObject({ payableNow: 1190, balance: -1190, lastPayout: null });
    });

    it('refuses a payout above what is owed', async () => {
      await http()
        .post(`${P}/admin/commissions/traders/${traderA.traderProfileId}/payouts`)
        .set(auth(admin))
        .send({ amount: 1500, reference: 'TRX-TOO-MUCH', method: 'BANK_TRANSFER' })
        .expect(400);
    });

    it('records the payout, nets the open dues and notifies the supplier', async () => {
      const res = await http()
        .post(`${P}/admin/commissions/traders/${traderA.traderProfileId}/payouts`)
        .set(auth(admin))
        .send({ reference: 'TRX-001', method: 'BANK_TRANSFER', notes: 'monthly' })
        .expect(201);
      expect(res.body).toMatchObject({ amount: 1190, balanceAfter: 0, alreadyRecorded: false, nettedRecords: 1 });

      expect(await balanceOf(traderA)).toBeCloseTo(0, 6);
      const cod = await prisma.commissionRecord.findUniqueOrThrow({ where: { id: codRecordId } });
      expect(cod.status).toBe('PAID'); // netted — never invoiced again
      await verifyLedger(traderA);

      const note = await prisma.notification.findFirst({
        where: { traderId: traderA.traderProfileId!, title: 'تم تحويل مستحقاتك' },
      });
      expect(note?.link).toBe('/dashboard/balance');

      // Nothing left to invoice.
      await http()
        .post(`${P}/admin/commissions/invoices/generate-for-trader/${traderA.traderProfileId}`)
        .set(auth(admin))
        .expect(400);
    });

    it('is idempotent on the transfer reference', async () => {
      const again = await http()
        .post(`${P}/admin/commissions/traders/${traderA.traderProfileId}/payouts`)
        .set(auth(admin))
        .send({ reference: 'TRX-001', method: 'BANK_TRANSFER' })
        .expect(201);
      expect(again.body.alreadyRecorded).toBe(true);
      expect(
        await prisma.commissionLedgerEntry.count({ where: { traderId: traderA.traderProfileId!, entryType: 'PAYOUT' } }),
      ).toBe(1);

      await http()
        .post(`${P}/admin/commissions/traders/${traderA.traderProfileId}/payouts`)
        .set(auth(admin))
        .send({ reference: 'TRX-001', amount: 50, method: 'BANK_TRANSFER' })
        .expect(400);

      // Nothing owed any more.
      await http()
        .post(`${P}/admin/commissions/traders/${traderA.traderProfileId}/payouts`)
        .set(auth(admin))
        .send({ reference: 'TRX-002', method: 'BANK_TRANSFER' })
        .expect(400);
      const list = await http().get(`${P}/admin/commissions/supplier-payables`).set(auth(admin)).expect(200);
      expect(list.body.find((r: any) => r.traderId === traderA.traderProfileId)).toBeUndefined();

      const pos = await http().get(`${P}/trader/commissions/position`).set(auth(traderA)).expect(200);
      expect(pos.body.recentEntries[0]).toMatchObject({ type: 'PAYOUT', amount: 1190, balanceAfter: 0, reference: 'TRX-001' });
    });
  });

  // ─────────────── 1b. admin confirms a delivery to release held money ───────────────

  describe('admin sees held money and releases it by confirming the delivery', () => {
    let traderE: TestActor;
    let subOrderId: string;
    let orderNumber: string;

    beforeAll(async () => {
      traderE = await createActor(app, 'TRADER');
    });

    it('lists held prepaid money with the order waiting for confirmation, not as payable', async () => {
      // Fully prepaid: 10 × 103 to the customer, 10 × 100 to the supplier → owed 1000.
      const { order, subOrder } = await seed({
        trader: traderE,
        order: {
          paymentMethod: 'BANK_TRANSFER',
          paymentStatus: 'PAID',
          depositStatus: 'CONFIRMED',
          depositPercent: 1,
          depositAmount: 1030,
        },
      });
      subOrderId = subOrder.id;
      orderNumber = order.orderNumber;
      await deliverFresh(traderE, subOrder.id);
      expect(await balanceOf(traderE)).toBeCloseTo(-1000, 6);

      const res = await http().get(`${P}/admin/commissions/supplier-payables`).set(auth(admin)).expect(200);
      const row = res.body.find((r: any) => r.traderId === traderE.traderProfileId);
      expect(row).toMatchObject({ payableNow: 0, heldPendingDeliveryAck: 1030, balance: -1000 });
      expect(row.pendingRelease).toHaveLength(1);
      expect(row.pendingRelease[0]).toMatchObject({ subOrderId, orderNumber, amount: 1030 });
      expect(new Date(row.pendingRelease[0].releasesAt).getTime()).toBeGreaterThan(Date.now());
    });

    it('only an admin can confirm, and only a delivered sub-order', async () => {
      await http()
        .post(`${P}/delivery-notes/sub-orders/${subOrderId}/admin-confirm`)
        .set(auth(traderE))
        .send({ reason: 'self' })
        .expect(403);
      await http()
        .post(`${P}/delivery-notes/sub-orders/${subOrderId}/admin-confirm`)
        .set(auth(admin))
        .send({})
        .expect(400);
      const { subOrder: notDelivered } = await seed({ trader: traderE });
      await http()
        .post(`${P}/delivery-notes/sub-orders/${notDelivered.id}/admin-confirm`)
        .set(auth(admin))
        .send({ reason: 'called the customer' })
        .expect(400);
    });

    it('admin confirmation (no delivery note issued yet) releases the money for payout', async () => {
      await http()
        .post(`${P}/delivery-notes/sub-orders/${subOrderId}/admin-confirm`)
        .set(auth(admin))
        .send({ reason: 'called the customer' })
        .expect(201);
      const note = await prisma.deliveryNote.findUniqueOrThrow({ where: { subOrderId } });
      expect(note).toMatchObject({ status: 'CONFIRMED', confirmationType: 'ADMIN_OVERRIDE' });
      // Confirming did not book anything twice.
      expect(await balanceOf(traderE)).toBeCloseTo(-1000, 6);
      await verifyLedger(traderE);

      // Idempotent.
      await http()
        .post(`${P}/delivery-notes/sub-orders/${subOrderId}/admin-confirm`)
        .set(auth(admin))
        .send({ reason: 'again' })
        .expect(201);

      const res = await http().get(`${P}/admin/commissions/supplier-payables`).set(auth(admin)).expect(200);
      const row = res.body.find((r: any) => r.traderId === traderE.traderProfileId);
      expect(row).toMatchObject({ payableNow: 1000, heldPendingDeliveryAck: 0, pendingRelease: [] });

      const paid = await http()
        .post(`${P}/admin/commissions/traders/${traderE.traderProfileId}/payouts`)
        .set(auth(admin))
        .send({ reference: 'TRX-E-1', method: 'BANK_TRANSFER' })
        .expect(201);
      expect(paid.body).toMatchObject({ amount: 1000, balanceAfter: 0 });
      await verifyLedger(traderE);
    });

    it('upgrades a delivery note the supplier already confirmed itself', async () => {
      const { subOrder } = await seed({
        trader: traderE,
        order: {
          paymentMethod: 'BANK_TRANSFER',
          paymentStatus: 'PAID',
          depositStatus: 'CONFIRMED',
          depositPercent: 1,
          depositAmount: 1030,
        },
      });
      await deliverFresh(traderE, subOrder.id);
      const created = await http()
        .post(`${P}/delivery-notes/sub-orders/${subOrder.id}/create`)
        .set(auth(traderE))
        .send({})
        .expect(201);
      await http().post(`${P}/delivery-notes/${created.body.id}/confirm`).set(auth(traderE)).send({}).expect(201);
      expect(
        (await prisma.deliveryNote.findUniqueOrThrow({ where: { id: created.body.id } })).confirmationType,
      ).toBe('VENDOR_CLICK');

      await http()
        .post(`${P}/delivery-notes/sub-orders/${subOrder.id}/admin-confirm`)
        .set(auth(admin))
        .send({ reason: 'customer confirmed by phone' })
        .expect(201);
      expect(
        (await prisma.deliveryNote.findUniqueOrThrow({ where: { id: created.body.id } })).confirmationType,
      ).toBe('ADMIN_OVERRIDE');
      const res = await http().get(`${P}/admin/commissions/supplier-payables`).set(auth(admin)).expect(200);
      expect(res.body.find((r: any) => r.traderId === traderE.traderProfileId)).toMatchObject({ payableNow: 1000 });
    });
  });

  // ─────────────────────────── 2. ledger race ───────────────────────────

  describe('concurrent deliveries keep the ledger chain consistent', () => {
    it('five sub-orders delivered at once chain balanceBefore/After without a fork', async () => {
      const seeded = [];
      for (let i = 0; i < 5; i++) {
        const { subOrder } = await seed({ trader: traderB });
        await ship(traderB, subOrder.id);
        seeded.push(subOrder);
      }
      await Promise.all(seeded.map((so) => deliver(traderB, so.id)));

      expect(await balanceOf(traderB)).toBeCloseTo(150, 6);
      const entries = await prisma.commissionLedgerEntry.findMany({
        where: { traderId: traderB.traderProfileId! },
        orderBy: { createdAt: 'asc' },
      });
      expect(entries).toHaveLength(5);
      let running = 0;
      for (const e of entries) {
        expect(toNumber(e.balanceBefore)).toBeCloseTo(running, 6);
        running += toNumber(e.amount);
        expect(toNumber(e.balanceAfter)).toBeCloseTo(running, 6);
      }
      await verifyLedger(traderB);
    });
  });

  // ─────────────────────────── 3. exact reversal ───────────────────────────

  describe('refund reversal reverses the exact dues of the returned lines', () => {
    it('reverses (price − supplier price) × qty per line, never more than what is left', async () => {
      // line1: 2 × 150 / 100 → dues 100; line2: 1 × 110 / 100 → dues 10. Total 410, dues 110.
      const { order, subOrder, orderItems } = await seed({
        trader: traderC,
        lines: [
          { qty: 2, price: 150, supplierPrice: 100 },
          { qty: 1, price: 110, supplierPrice: 100 },
        ],
      });
      await deliverFresh(traderC, subOrder.id);
      expect(await balanceOf(traderC)).toBeCloseTo(110, 6);

      const makeReturn = async (orderItemId: string, quantity: number) =>
        prisma.returnRequest.create({
          data: {
            returnNumber: `RET-SM-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            orderId: order.id,
            traderId: traderC.traderProfileId!,
            userId: customer.id,
            returnType: 'REFUND_ONLY',
            status: 'APPROVED',
            reason: 'test',
            returnItems: { create: [{ orderItemId, quantity }] },
          },
        });
      const service = app.get(CommissionService);

      // Returning line 2 (worth 110 to the customer) used to reverse 110 × 110/410 ≈ 29.5.
      const r1 = await makeReturn(orderItems[1].id, 1);
      const res1 = await service.reverseCommissionForReturn({
        returnRequestId: r1.id,
        returnNumber: r1.returnNumber,
        orderId: order.id,
        traderId: traderC.traderProfileId!,
        refundedValue: 110,
      });
      expect(res1?.reversed).toBeCloseTo(10, 6);
      expect(await balanceOf(traderC)).toBeCloseTo(100, 6);

      const r2 = await makeReturn(orderItems[0].id, 2);
      const res2 = await service.reverseCommissionForReturn({
        returnRequestId: r2.id,
        returnNumber: r2.returnNumber,
        orderId: order.id,
        traderId: traderC.traderProfileId!,
        refundedValue: 300,
      });
      expect(res2?.reversed).toBeCloseTo(100, 6);
      const record = await prisma.commissionRecord.findFirstOrThrow({ where: { subOrderId: subOrder.id } });
      expect(toNumber(record.reversedAmount)).toBeCloseTo(110, 6);
      expect(record.status).toBe('REVERSED');
      expect(await balanceOf(traderC)).toBeCloseTo(0, 6);

      const res3 = await service.reverseCommissionForReturn({
        returnRequestId: r2.id,
        returnNumber: r2.returnNumber,
        orderId: order.id,
        traderId: traderC.traderProfileId!,
        refundedValue: 300,
      });
      expect(res3).toBeNull(); // nothing reversible left

      expect(
        await prisma.notification.count({
          where: { traderId: traderC.traderProfileId!, title: 'تم تخفيض المستحق عليك بسبب مرتجع' },
        }),
      ).toBe(2);
      await verifyLedger(traderC);
    });
  });

  // ─────────────────────────── 4. waive ───────────────────────────

  describe('waiving invoiced dues', () => {
    let invoiceId: string;
    let recordIds: string[];

    it('waiving one INVOICED record lowers the invoice total and the balance', async () => {
      const a = await seed({ trader: traderD });
      const b = await seed({ trader: traderD, qty: 5, price: 120, supplierPrice: 100 }); // dues 100
      await deliverFresh(traderD, a.subOrder.id);
      await deliverFresh(traderD, b.subOrder.id);
      expect(await balanceOf(traderD)).toBeCloseTo(130, 6);

      await http()
        .post(`${P}/admin/commissions/invoices/generate-for-trader/${traderD.traderProfileId}`)
        .set(auth(admin))
        .expect(201);
      const invoice = await prisma.commissionInvoice.findFirstOrThrow({
        where: { traderId: traderD.traderProfileId! },
        include: { commissionRecords: true },
      });
      invoiceId = invoice.id;
      expect(toNumber(invoice.totalCommission)).toBeCloseTo(130, 6);
      expect(
        await prisma.notification.count({ where: { traderId: traderD.traderProfileId!, title: 'تم إصدار فاتورة مستحقات جديدة' } }),
      ).toBe(1);

      const bRecord = invoice.commissionRecords.find((r) => r.subOrderId === b.subOrder.id)!;
      recordIds = invoice.commissionRecords.map((r) => r.id);
      await http()
        .patch(`${P}/admin/commissions/records/${bRecord.id}/waive`)
        .set(auth(admin))
        .send({ reason: 'goodwill' })
        .expect(200);

      const after = await prisma.commissionInvoice.findUniqueOrThrow({ where: { id: invoiceId } });
      expect(toNumber(after.totalCommission)).toBeCloseTo(30, 6);
      expect(after.status).toBe('ISSUED');
      expect(await balanceOf(traderD)).toBeCloseTo(30, 6);
    });

    it('trader invoice list/detail are supplier-safe; PDF is owner-scoped', async () => {
      const list = await http().get(`${P}/trader/commissions/invoices`).set(auth(traderD)).expect(200);
      expect(list.body).toHaveLength(1);
      expect(list.body[0]).toMatchObject({ id: invoiceId, amount: 30, status: 'ISSUED' });
      expect(list.body[0]).not.toHaveProperty('subOrdersSummary');

      const detail = await http().get(`${P}/trader/commissions/invoices/${invoiceId}`).set(auth(traderD)).expect(200);
      for (const key of MARGIN_KEYS) expect(allKeys(detail.body).has(key)).toBe(false);
      expect(detail.body.lines).toHaveLength(2);

      await http().get(`${P}/trader/commissions/invoices/${invoiceId}/pdf`).set(auth(traderD)).expect(200);
      await http().get(`${P}/trader/commissions/invoices/${invoiceId}/pdf`).set(auth(traderC)).expect(404);

      const pos = await http().get(`${P}/trader/commissions/position`).set(auth(traderD)).expect(200);
      expect(pos.body.unpaidInvoices).toEqual([
        expect.objectContaining({ id: invoiceId, amount: 30, status: 'ISSUED' }),
      ]);
    });

    it('marking the invoice paid keeps the waived record WAIVED and settles the balance', async () => {
      await http().patch(`${P}/admin/commissions/invoices/${invoiceId}/mark-paid`).set(auth(admin)).send({}).expect(200);
      const records = await prisma.commissionRecord.findMany({ where: { id: { in: recordIds } } });
      expect(records.map((r) => r.status).sort()).toEqual(['PAID', 'WAIVED']);
      expect(await balanceOf(traderD)).toBeCloseTo(0, 6);
      await verifyLedger(traderD);
      expect(
        await prisma.notification.count({ where: { traderId: traderD.traderProfileId!, title: 'تم تسجيل سداد الفاتورة' } }),
      ).toBe(1);

      const pos = await http().get(`${P}/trader/commissions/position`).set(auth(traderD)).expect(200);
      expect(pos.body.lastPayment).toMatchObject({ amount: 30 });
      expect(pos.body.recentEntries.map((e: any) => e.type)).toEqual(
        expect.arrayContaining(['INVOICE_PAID', 'DUES_WAIVED', 'DUES_ADDED']),
      );
    });

    it('refuses to waive dues on an invoice that is already paid', async () => {
      const paid = recordIds.map((id) => id);
      const paidRecord = await prisma.commissionRecord.findFirstOrThrow({ where: { id: { in: paid }, status: 'PAID' } });
      await http()
        .patch(`${P}/admin/commissions/records/${paidRecord.id}/waive`)
        .set(auth(admin))
        .send({ reason: 'late' })
        .expect(400);
    });

    it('an overdue invoice notifies the supplier', async () => {
      const x = await seed({ trader: traderD });
      await deliverFresh(traderD, x.subOrder.id);
      await http()
        .post(`${P}/admin/commissions/invoices/generate-for-trader/${traderD.traderProfileId}`)
        .set(auth(admin))
        .expect(201);
      await prisma.commissionInvoice.updateMany({
        where: { traderId: traderD.traderProfileId!, status: 'ISSUED' },
        data: { dueDate: new Date(Date.now() - 86_400_000) },
      });
      await app.get(CommissionInvoiceService).checkOverdueInvoices();
      expect(
        await prisma.notification.count({ where: { traderId: traderD.traderProfileId!, title: 'فاتورة مستحقات متأخرة السداد' } }),
      ).toBe(1);
    });
  });

  // ─────────────────────────── 5/6. one balance truth, credit limit ───────────────────────────

  describe('balances and credit limit', () => {
    it('/traders/me/balance, /breakdown, monthly /ledger and analytics all agree with commissionBalance', async () => {
      // traderD owes 30 (overdue invoice); traderB owes 150.
      const bal = await http().get(`${P}/traders/me/balance`).set(auth(traderB)).expect(200);
      expect(bal.body).toEqual({ payable: 0, receivable: 150, netBalance: -150 });

      const breakdown = await http().get(`${P}/traders/me/balance/breakdown`).set(auth(traderB)).expect(200);
      expect(breakdown.body).toHaveLength(5);
      expect(breakdown.body[0]).toMatchObject({ duesAmount: 30 });
      for (const key of ['adminMargin', 'subOrderTotal']) expect(breakdown.body[0]).not.toHaveProperty(key);

      const now = new Date();
      const ledger = await http()
        .get(`${P}/trader/commissions/ledger?year=${now.getFullYear()}&month=${now.getMonth()}`)
        .set(auth(traderC))
        .expect(200);
      // traderC accrued 110 and had all of it reversed: closing 0, not 110.
      expect(toNumber(ledger.body.closingBalance)).toBeCloseTo(0, 6);
      expect(toNumber(ledger.body.commissionAccrued)).toBeCloseTo(110, 6);

      const analytics = await http().get(`${P}/traders/me/analytics`).set(auth(traderB)).expect(200);
      expect(analytics.body.financialSummary.balance.netBalance).toBeCloseTo(150, 6);
      expect(analytics.body.financialSummary.supplierSales).toBeCloseTo(5000, 6);
      expect(analytics.body.financialSummary.totalRevenue).toBeCloseTo(5000, 6);
    });

    it('supplier analytics payload carries no margin, commission or customer totals', async () => {
      const res = await http().get(`${P}/traders/me/analytics?days=30`).set(auth(traderA)).expect(200);
      const keys = allKeys(res.body);
      for (const key of ['adminMargin', 'commissionAmount', 'commissionRate', 'sellingPrice', 'internalPrice', 'email']) {
        expect(keys.has(key)).toBe(false);
      }
      expect(res.body.recentOrders.length).toBeGreaterThan(0);
      for (const order of res.body.recentOrders) {
        expect(order).not.toHaveProperty('total');
        expect(typeof order.supplierAmount).toBe('number');
      }
      // 3 delivered sub-orders × 1000 supplier value (customer value was 1030 each).
      expect(res.body.financialSummary.supplierSales).toBeCloseTo(3000, 6);
      expect(res.body.customers.topCustomers[0].totalSpent).toBeCloseTo(3000, 6);
    });

    it('/traders/me exposes the effective credit limit and no platform rates', async () => {
      await prisma.systemSetting.upsert({
        where: { key: 'credit_limit_default_egp' },
        create: { key: 'credit_limit_default_egp', value: '5000' },
        update: { value: '5000' },
      });
      const me = await http().get(`${P}/traders/me`).set(auth(traderB)).expect(200);
      expect(me.body.effectiveCreditLimit).toBe(5000);
      expect(me.body).not.toHaveProperty('defaultCommissionRate');
      expect(me.body).not.toHaveProperty('customCommissionRate');
    });

    it('an admin lowering the credit limit blocks the trader immediately, and lifting it unblocks', async () => {
      const blocked = await http()
        .patch(`${P}/traders/admin/${traderB.traderProfileId}`)
        .set(auth(admin))
        .send({ creditLimit: 100 })
        .expect(200);
      expect(blocked.body.creditBlocked).toBe(true);
      const pos = await http().get(`${P}/trader/commissions/position`).set(auth(traderB)).expect(200);
      expect(pos.body).toMatchObject({ creditLimit: 100, creditBlocked: true, creditUsedPercent: 150 });

      const lifted = await http()
        .patch(`${P}/traders/admin/${traderB.traderProfileId}`)
        .set(auth(admin))
        .send({ creditLimit: 0 })
        .expect(200);
      expect(lifted.body.creditBlocked).toBe(false);
      const me = await http().get(`${P}/traders/me`).set(auth(traderB)).expect(200);
      expect(me.body.effectiveCreditLimit).toBeNull(); // 0 = unlimited
    });
  });

  // ─────────────────────────── held money on refunds ───────────────────────────

  describe('admin refund of a prepaid/deposit sub-order takes back the held-money credit', () => {
    let traderE: TestActor;
    let traderF: TestActor;
    let traderG: TestActor;

    beforeAll(async () => {
      traderE = await createActor(app, 'TRADER');
      traderF = await createActor(app, 'TRADER');
      traderG = await createActor(app, 'TRADER');
    });

    const TWO_LINES = [
      { qty: 2, price: 150, supplierPrice: 100 },
      { qty: 1, price: 110, supplierPrice: 100 },
    ];

    /** A PROCESSING refund return for one line, completed by the admin through the API. */
    const refundLine = async (trader: TestActor, orderId: string, orderItemId: string, quantity: number) => {
      const ret = await prisma.returnRequest.create({
        data: {
          returnNumber: `RET-HM-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          orderId,
          traderId: trader.traderProfileId!,
          userId: customer.id,
          returnType: 'REFUND_ONLY',
          status: 'PROCESSING',
          reason: 'test',
          returnItems: { create: [{ orderItemId, quantity }] },
        },
      });
      await http()
        .patch(`${P}/returns/admin/${ret.id}/status`)
        .set(auth(admin))
        .send({ status: 'COMPLETED' })
        .expect(200);
      return ret;
    };

    const heldReversals = (t: TestActor) =>
      prisma.commissionLedgerEntry.findMany({
        where: { traderId: t.traderProfileId!, entryType: 'DEPOSIT_PAYABLE_REVERSED' },
        orderBy: { createdAt: 'asc' },
      });

    it('full prepayment: the refunded lines leave the supplier with exactly their price of what was kept', async () => {
      // customer 410 (all held), supplier 300, dues 110 → platform owes 300.
      const { order, subOrder, orderItems } = await seed({
        trader: traderE,
        lines: TWO_LINES,
        order: {
          paymentMethod: 'BANK_TRANSFER',
          paymentStatus: 'PAID',
          depositStatus: 'CONFIRMED',
          depositPercent: 1,
          depositAmount: 410,
        },
      });
      await deliverFresh(traderE, subOrder.id);
      expect(await balanceOf(traderE)).toBeCloseTo(-300, 6);

      // Line 2 (1 × 110 customer / 100 supplier): dues −10, held +110 → owes 200.
      const r1 = await refundLine(traderE, order.id, orderItems[1].id, 1);
      let reversals = await heldReversals(traderE);
      expect(reversals.map((e) => toNumber(e.amount))).toEqual([110]);
      expect((reversals[0].metadata as any).returnRequestId).toBe(r1.id);
      expect(await balanceOf(traderE)).toBeCloseTo(-200, 6);

      // Retrying the completion is refused and books nothing twice.
      await http()
        .patch(`${P}/returns/admin/${r1.id}/status`)
        .set(auth(admin))
        .send({ status: 'COMPLETED' })
        .expect((res) => expect([200, 400]).toContain(res.status));
      await prisma.$transaction((tx) =>
        app.get(CommissionService).reverseHeldCreditForReturn(
          { returnRequestId: r1.id, returnNumber: r1.returnNumber, orderId: order.id, traderId: traderE.traderProfileId! },
          tx,
        ),
      );
      expect(await heldReversals(traderE)).toHaveLength(1);
      expect(await balanceOf(traderE)).toBeCloseTo(-200, 6);

      // The rest (2 × 150 / 100): dues −100, held +300 → nothing left either way.
      await refundLine(traderE, order.id, orderItems[0].id, 2);
      reversals = await heldReversals(traderE);
      expect(reversals.map((e) => toNumber(e.amount))).toEqual([110, 300]);
      expect(await balanceOf(traderE)).toBeCloseTo(0, 6);
      await verifyLedger(traderE);

      const statement = await http().get(`${P}/trader/commissions/statement`).set(auth(traderE)).expect(200);
      const held = statement.body.entries.filter((e: any) => e.type === 'HELD_MONEY_REVERSED');
      expect(held).toHaveLength(2);
      expect(held.every((e: any) => e.amount > 0 && e.orderNumber === order.orderNumber)).toBe(true);
      for (const key of MARGIN_KEYS) expect(allKeys(statement.body).has(key)).toBe(false);
    });

    it('never takes back more than was credited', async () => {
      const { order, subOrder, orderItems } = await seed({
        trader: traderF,
        lines: TWO_LINES,
        order: {
          paymentMethod: 'BANK_TRANSFER',
          paymentStatus: 'PAID',
          depositStatus: 'CONFIRMED',
          depositPercent: 1,
          depositAmount: 410,
        },
      });
      await deliverFresh(traderF, subOrder.id);
      const record = await prisma.commissionRecord.findFirstOrThrow({ where: { subOrderId: subOrder.id } });
      // Pretend an earlier correction already took back 400 of the 410 held.
      await prisma.commissionLedgerEntry.create({
        data: {
          traderId: traderF.traderProfileId!,
          entryType: 'DEPOSIT_PAYABLE_REVERSED',
          amount: 400,
          balanceBefore: -300,
          balanceAfter: 100,
          commissionRecordId: record.id,
          metadata: { returnRequestId: 'manual' },
          createdAt: new Date(Date.now() + 5),
        },
      });
      await prisma.traderProfile.update({
        where: { id: traderF.traderProfileId! },
        data: { commissionBalance: { increment: 400 } },
      });
      await new Promise((r) => setTimeout(r, 10));

      await refundLine(traderF, order.id, orderItems[0].id, 2);
      const reversals = await heldReversals(traderF);
      expect(reversals.map((e) => toNumber(e.amount))).toEqual([400, 10]);
      await verifyLedger(traderF);
    });

    it('COD with a partial deposit: only the returned share of the deposit is taken back; plain COD books nothing', async () => {
      // 25% deposit (102.5) held on a 410 order; returning 110 of it → 27.5.
      const withDeposit = await seed({
        trader: traderG,
        lines: TWO_LINES,
        order: { depositStatus: 'CONFIRMED', depositPercent: 0.25, depositAmount: 102.5 },
      });
      await deliverFresh(traderG, withDeposit.subOrder.id);
      // COD orders turn PAID once delivered.
      expect((await prisma.order.findUniqueOrThrow({ where: { id: withDeposit.order.id } })).paymentStatus).toBe('PAID');
      const before = await balanceOf(traderG); // 110 − 102.5 = 7.5
      expect(before).toBeCloseTo(7.5, 6);
      await refundLine(traderG, withDeposit.order.id, withDeposit.orderItems[1].id, 1);
      expect((await heldReversals(traderG)).map((e) => toNumber(e.amount))).toEqual([27.5]);
      expect(await balanceOf(traderG)).toBeCloseTo(7.5 - 10 + 27.5, 6);

      const plain = await seed({ trader: traderG, lines: TWO_LINES });
      await deliverFresh(traderG, plain.subOrder.id);
      await refundLine(traderG, plain.order.id, plain.orderItems[1].id, 1);
      expect(await heldReversals(traderG)).toHaveLength(1);
      await verifyLedger(traderG);
    });
  });

  // ─────────────────────────── 8/9. margin never reaches suppliers ───────────────────────────

  describe('supplier-facing responses carry no margin', () => {
    it('the dual-model quote endpoint is gone', async () => {
      await http().get(`${P}/trader/commissions/quote?price=1000`).set(auth(traderA)).expect(404);
    });

    it('delivery notes: TRADER gets supplierView and no margin/customer email; ADMIN keeps the full note', async () => {
      const { subOrder } = await seed({ trader: traderB });
      await ship(traderB, subOrder.id);
      const created = await http()
        .post(`${P}/delivery-notes/sub-orders/${subOrder.id}/create`)
        .set(auth(traderB))
        .send({})
        .expect(201);
      for (const key of MARGIN_KEYS) expect(allKeys(created.body).has(key)).toBe(false);

      const confirmed = await http()
        .post(`${P}/delivery-notes/${created.body.id}/confirm`)
        .set(auth(traderB))
        .send({})
        .expect(201);
      expect(confirmed.body.commissionRecord).not.toHaveProperty('margin');

      // COD-style collection: the customer total plus this shipment's shipping fee.
      const fee = Number((await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } })).deliveryFee ?? 0);
      for (const url of [`${P}/delivery-notes/sub-orders/${subOrder.id}`, `${P}/delivery-notes/${created.body.id}`, `${P}/sub-orders/${subOrder.id}/delivery-note`]) {
        const res = await http().get(url).set(auth(traderB)).expect(200);
        const keys = allKeys(res.body);
        for (const key of [...MARGIN_KEYS, 'email']) expect(keys.has(key)).toBe(false);
        expect(res.body.subOrder).not.toHaveProperty('total');
        expect(res.body.subOrder.order).not.toHaveProperty('total');
        expect(res.body.subOrder.supplierView).toMatchObject({ amountOwedToSupplier: 1000, amountToCollectFromCustomer: 1030 + fee, deliveryFee: fee });
      }

      const asAdmin = await http().get(`${P}/delivery-notes/${created.body.id}`).set(auth(admin)).expect(200);
      expect(toNumber(asAdmin.body.commissionRecord.margin)).toBeCloseTo(30, 6);
      expect(toNumber(asAdmin.body.subOrder.adminMargin)).toBeCloseTo(30, 6);
    });
  });
});
