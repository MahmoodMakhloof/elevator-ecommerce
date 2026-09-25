import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import {
  createItem,
  createListing,
  createOrder,
  createSection,
} from '../helpers/fixtures';
import { round2, toDecimal, toNumber } from '../../src/common/money.util';

const P = '/api/v1';

/**
 * Cross-module conservation laws, checked against the real database.
 *
 * Unit specs mock Prisma and so can only prove each service calls the right
 * helper; they cannot prove that the ledgers those services share (physical
 * stock, checkout reservations, the customer's invoice, the supplier's
 * commission balance, the customer's wallet) stay balanced when several of
 * them touch the same row in one journey. These tests drive real journeys
 * through the HTTP layer and then audit the rows.
 *
 * Invariants pinned here:
 *  1. A checkout reservation is either converted at assignment or released at
 *     cancellation — never both, and never another order's reservation.
 *  2. What the customer is billed reconciles: line subtotals + shipping =
 *     order total = invoice total = invoice net + VAT.
 *  3. A delivered sub-order accrues platform dues exactly once, even when the
 *     DELIVERED transition is raced.
 *  4. A confirmed deposit is refunded to the wallet exactly once on
 *     cancellation, whatever the caller retries.
 */
describe('Stock & money conservation invariants (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let customerA: TestActor;
  let customerB: TestActor;
  let trader: TestActor;

  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    // Orders must resolve a destination section (governorate coverage).
    await createSection(prisma, { name: 'Cairo' });
    admin = await createActor(app, 'ADMIN');
    customerA = await createActor(app, 'CUSTOMER');
    customerB = await createActor(app, 'CUSTOMER');
    trader = await createActor(app, 'TRADER');
  });

  afterAll(async () => {
    await app.close();
  });

  const setPolicy = (key: string, value: number) =>
    prisma.systemSetting.upsert({
      where: { key },
      create: { key, value: String(value) },
      update: { value: String(value) },
    });

  /** Every order below the cap ships immediately; nothing is held. */
  const noDepositHolds = () => setPolicy('cod_cap_base_egp', 10_000_000);
  /** Every order is held for a 25% deposit; no supplier is committed. */
  const holdEveryOrder = async () => {
    await setPolicy('cod_cap_base_egp', 1);
    await setPolicy('order_deposit_percent', 0.25);
  };

  const shippingAddress = {
    name: 'Buyer',
    street: '1 Test St',
    city: 'Cairo',
    governorate: 'Cairo',
    phone: '01000000000',
  };

  const placeOrder = (
    customer: TestActor,
    items: Array<{ itemId: string; quantity: number }>,
  ) =>
    http()
      .post(`${P}/orders`)
      .set(auth(customer))
      .send({ items, shippingAddress });

  /** An item listed by `trader` with the given stock and supplier price. */
  const listedItem = async (stock: number, supplierPrice = 100) => {
    const item = await createItem(prisma);
    const listing = await createListing(prisma, {
      itemId: item.id,
      supplierId: trader.traderProfileId!,
      stock,
      supplierPrice,
    });
    return { item, listing };
  };

  const listingState = (listingId: string) =>
    prisma.supplierListing.findUniqueOrThrow({
      where: { id: listingId },
      select: { stock: true, reservedStock: true },
    });

  // ─────────────────────────────────────────────────────────────────────────
  // 1. Reservations
  // ─────────────────────────────────────────────────────────────────────────

  describe('checkout reservations are converted or released, never both', () => {
    it('cancelling an assigned order returns its stock without eating a held order’s reservation', async () => {
      const { item, listing } = await listedItem(10);

      // Order A ships immediately: the sub-order is auto-assigned to the only
      // lister, which decrements physical stock and CONVERTS the checkout
      // reservation (reservedStock back down, reservedSupplierId cleared).
      await noDepositHolds();
      const resA = await placeOrder(customerA, [{ itemId: item.id, quantity: 3 }]);
      expect(resA.status).toBe(201);
      const orderAId: string = resA.body.order.id;

      const subOrderA = await prisma.subOrder.findFirstOrThrow({
        where: { orderId: orderAId },
      });
      expect(subOrderA.status).toBe('ASSIGNED');
      expect(subOrderA.stockDecremented).toBe(true);
      expect(await listingState(listing.id)).toEqual({ stock: 7, reservedStock: 0 });
      const itemsA = await prisma.orderItem.findMany({ where: { orderId: orderAId } });
      expect(itemsA.map((i) => i.reservedSupplierId)).toEqual([null]);

      // Order B is held for a deposit: no sub-order, but its 4 units stay
      // reserved on the same listing so nobody else can sell them meanwhile.
      await holdEveryOrder();
      const resB = await placeOrder(customerB, [{ itemId: item.id, quantity: 4 }]);
      expect(resB.status).toBe(201);
      expect(resB.body.depositRequired).toBe(true);
      const orderBId: string = resB.body.order.id;
      expect(await prisma.subOrder.count({ where: { orderId: orderBId } })).toBe(0);
      expect(await listingState(listing.id)).toEqual({ stock: 7, reservedStock: 4 });

      // Admin cancels A. Its converted reservation must NOT be "released"
      // again — that would decrement reservedStock below what B is holding.
      await http()
        .patch(`${P}/orders/${orderAId}/status`)
        .set(auth(admin))
        .send({ status: 'CANCELLED' })
        .expect(200);

      expect(await listingState(listing.id)).toEqual({ stock: 10, reservedStock: 4 });
      const cancelledA = await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrderA.id } });
      expect(cancelledA.status).toBe('CANCELLED');
      expect(cancelledA.stockDecremented).toBe(false);

      // B walks away from the held order: only now is its reservation freed.
      await http()
        .patch(`${P}/orders/${orderBId}/cancel`)
        .set(auth(customerB))
        .expect(200);

      expect(await listingState(listing.id)).toEqual({ stock: 10, reservedStock: 0 });
      const dbB = await prisma.order.findUniqueOrThrow({ where: { id: orderBId } });
      expect(dbB.status).toBe('CANCELLED');
      expect(dbB.stockReservedAtCheckout).toBe(false);

      // Proof the ledger is whole: the full 10 units are sellable again.
      await noDepositHolds();
      const resC = await placeOrder(customerA, [{ itemId: item.id, quantity: 10 }]);
      expect(resC.status).toBe(201);
      expect(await listingState(listing.id)).toEqual({ stock: 0, reservedStock: 0 });
    });

    it('a held order cancelled twice releases its reservation once and never drives reservedStock negative', async () => {
      const { item, listing } = await listedItem(5);
      await holdEveryOrder();
      const res = await placeOrder(customerA, [{ itemId: item.id, quantity: 2 }]);
      expect(res.status).toBe(201);
      const orderId: string = res.body.order.id;
      expect(await listingState(listing.id)).toEqual({ stock: 5, reservedStock: 2 });

      await http().patch(`${P}/orders/${orderId}/cancel`).set(auth(customerA)).expect(200);
      expect(await listingState(listing.id)).toEqual({ stock: 5, reservedStock: 0 });

      // The customer route refuses a second cancel; the admin route treats
      // CANCELLED → CANCELLED as a no-op. Either way nothing moves again.
      await http().patch(`${P}/orders/${orderId}/cancel`).set(auth(customerA)).expect(400);
      const again = await http()
        .patch(`${P}/orders/${orderId}/status`)
        .set(auth(admin))
        .send({ status: 'CANCELLED' });
      expect(again.status).toBe(400);
      expect(await listingState(listing.id)).toEqual({ stock: 5, reservedStock: 0 });
    });
  });

  describe('the checkout planner never picks a supplier priced above the customer price', () => {
    it('routes around a mis-keyed outlier listing instead of refusing the cart', async () => {
      await noDepositHolds();
      // X lists both items, so the planner's single-supplier preference
      // would pick X for everything — but X mis-keyed item B at 50× the
      // market. The pricing engine ignores X as an outlier for B's price,
      // so buying B from X would sell below cost.
      const x = await createActor(app, 'TRADER');
      const y = await createActor(app, 'TRADER');
      const itemA = await createItem(prisma);
      const itemB = await createItem(prisma);
      await createListing(prisma, { itemId: itemA.id, supplierId: x.traderProfileId!, supplierPrice: 100, stock: 10 });
      await createListing(prisma, { itemId: itemB.id, supplierId: x.traderProfileId!, supplierPrice: 5000, stock: 10 });
      await createListing(prisma, { itemId: itemB.id, supplierId: y.traderProfileId!, supplierPrice: 100, stock: 10 });

      const res = await placeOrder(customerA, [
        { itemId: itemA.id, quantity: 1 },
        { itemId: itemB.id, quantity: 1 },
      ]);
      expect(res.status).toBe(201);

      const lines = await prisma.orderItem.findMany({ where: { orderId: res.body.order.id } });
      const lineB = lines.find((l) => l.itemId === itemB.id)!;
      expect(lineB.reservedSupplierId ?? null).not.toBe(x.traderProfileId);
      expect(toNumber(lineB.internalSupplierPrice!)).toBe(100);
      for (const line of lines) {
        expect(toNumber(line.adminMargin!)).toBeGreaterThanOrEqual(0);
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // 2. Billing
  // ─────────────────────────────────────────────────────────────────────────

  describe('what the customer is billed reconciles end to end', () => {
    it('line subtotals + shipping = order total = invoice total = invoice net + VAT', async () => {
      await noDepositHolds();
      const a = await listedItem(20, 100);
      const b = await listedItem(20, 249.5);

      const res = await placeOrder(customerA, [
        { itemId: a.item.id, quantity: 2 },
        { itemId: b.item.id, quantity: 3 },
      ]);
      expect(res.status).toBe(201);
      const orderId: string = res.body.order.id;

      const order = await prisma.order.findUniqueOrThrow({
        where: { id: orderId },
        include: { orderItems: true, subOrders: true, invoices: true },
      });

      // Every line: subtotal is price × qty, the price clears the supplier's
      // cost (we never sell below what we pay), and the recorded margin is
      // exactly the spread.
      for (const line of order.orderItems) {
        expect(toNumber(line.subtotal)).toBeCloseTo(
          toNumber(round2(toDecimal(line.price).times(line.quantity))),
          2,
        );
        expect(toNumber(line.price)).toBeGreaterThanOrEqual(toNumber(line.internalSupplierPrice!));
        expect(toNumber(line.adminMargin!)).toBeCloseTo(
          toNumber(line.price) - toNumber(line.internalSupplierPrice!),
          2,
        );
      }

      const linesTotal = order.orderItems.reduce((acc, l) => acc + toNumber(l.subtotal), 0);
      expect(linesTotal + toNumber(order.shippingCost)).toBeCloseTo(toNumber(order.total), 2);

      // Supplier side: sub-order money is the item money; shipping sits on the order.
      const subOrderTotal = order.subOrders.reduce((acc, s) => acc + toNumber(s.total), 0);
      expect(subOrderTotal).toBeCloseTo(linesTotal, 2);
      const subOrderMargin = order.subOrders.reduce((acc, s) => acc + toNumber(s.adminMargin ?? 0), 0);
      const subOrderCost = order.subOrders.reduce((acc, s) => acc + toNumber(s.internalPrice ?? 0), 0);
      expect(subOrderCost + subOrderMargin).toBeCloseTo(subOrderTotal, 2);

      // Invoice: issued at checkout, VAT backed out of the gross (never added
      // on top), and the gross is exactly what the order says.
      const invoice = order.invoices.find((i) => i.orderId === orderId);
      expect(invoice).toBeDefined();
      expect(toNumber(invoice!.total)).toBeCloseTo(toNumber(order.total), 2);
      expect(toNumber(invoice!.subtotal) + toNumber(invoice!.vatAmount)).toBeCloseTo(
        toNumber(invoice!.total),
        2,
      );
      const expectedVat = toNumber(
        round2(toDecimal(order.total).times(invoice!.vatPercentage).div(100 + invoice!.vatPercentage)),
      );
      expect(toNumber(invoice!.vatAmount)).toBeCloseTo(expectedVat, 2);
      expect(toNumber(invoice!.vatAmount)).toBeLessThan(toNumber(order.total));
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // 3. Commission accrual
  // ─────────────────────────────────────────────────────────────────────────

  describe('platform dues accrue exactly once per delivered sub-order', () => {
    /** A SHIPPED sub-order owned by `trader`: 2 units at 103 over a cost of 100. */
    const seedShipped = async (qty = 2) => {
      const item = await createItem(prisma);
      const order = await createOrder(prisma, {
        userId: customerA.id,
        status: 'PROCESSING',
        paymentMethod: 'CASH_ON_DELIVERY',
        total: 103 * qty,
        shippingAddress,
        orderItems: {
          create: [{ itemId: item.id, quantity: qty, price: 103, subtotal: 103 * qty }],
        },
      });
      const orderItem = await prisma.orderItem.findFirstOrThrow({ where: { orderId: order.id } });
      const subOrder = await prisma.subOrder.create({
        data: {
          orderId: order.id,
          traderId: trader.traderProfileId!,
          status: 'SHIPPED',
          total: 103 * qty,
          internalPrice: 100 * qty,
          adminMargin: 3 * qty,
          assignedAt: new Date(),
          shippedAt: new Date(),
          subOrderItems: { create: [{ orderItemId: orderItem.id }] },
        },
      });
      return { order, subOrder, expectedDues: 3 * qty };
    };

    const traderBalance = async () =>
      toNumber(
        (
          await prisma.traderProfile.findUniqueOrThrow({
            where: { id: trader.traderProfileId! },
          })
        ).commissionBalance,
      );

    it('two concurrent DELIVERED transitions book one commission record and move the balance once', async () => {
      const { subOrder, expectedDues } = await seedShipped();
      const before = await traderBalance();

      const deliver = () =>
        http()
          .patch(`${P}/sub-orders/${subOrder.id}/status`)
          .set(auth(trader))
          .send({ status: 'DELIVERED' });
      const [r1, r2] = await Promise.all([deliver(), deliver()]);

      // At least one succeeds; neither blows up with a 500.
      const statuses = [r1.status, r2.status].sort();
      expect(statuses[0]).toBe(200);
      expect(statuses.every((s) => s < 500)).toBe(true);

      const db = await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } });
      expect(db.status).toBe('DELIVERED');
      expect(db.commissionAccrued).toBe(true);

      const records = await prisma.commissionRecord.findMany({ where: { subOrderId: subOrder.id } });
      expect(records).toHaveLength(1);
      expect(toNumber(records[0].margin)).toBeCloseTo(expectedDues, 2);
      expect(toNumber(records[0].supplierCommission)).toBe(0);

      const accruals = await prisma.commissionLedgerEntry.findMany({
        where: { commissionRecordId: records[0].id, entryType: 'ACCRUED' },
      });
      expect(accruals).toHaveLength(1);
      expect(toNumber(accruals[0].amount)).toBeCloseTo(expectedDues, 2);

      expect((await traderBalance()) - before).toBeCloseTo(expectedDues, 2);
    });

    it('a repeated DELIVERED after the fact is refused and books nothing more', async () => {
      const { subOrder, expectedDues } = await seedShipped(5);
      const before = await traderBalance();

      await http()
        .patch(`${P}/sub-orders/${subOrder.id}/status`)
        .set(auth(trader))
        .send({ status: 'DELIVERED' })
        .expect(200);
      await http()
        .patch(`${P}/sub-orders/${subOrder.id}/status`)
        .set(auth(trader))
        .send({ status: 'DELIVERED' })
        .expect(400);

      expect(await prisma.commissionRecord.count({ where: { subOrderId: subOrder.id } })).toBe(1);
      expect((await traderBalance()) - before).toBeCloseTo(expectedDues, 2);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // 4. Deposit refunds
  // ─────────────────────────────────────────────────────────────────────────

  describe('a confirmed deposit is refunded exactly once on cancellation', () => {
    const walletOf = async (userId: string) => {
      const wallet = await prisma.customerWallet.findUnique({
        where: { userId },
        include: { transactions: true },
      });
      return {
        balance: wallet ? toNumber(wallet.balance) : 0,
        refunds: wallet ? wallet.transactions.filter((t) => t.reason === 'REFUND') : [],
      };
    };

    it('credits the buyer’s wallet once; retried cancels credit nothing more', async () => {
      const buyer = await createActor(app, 'CUSTOMER');
      const order = await createOrder(prisma, {
        userId: buyer.id,
        status: 'CONFIRMED',
        paymentMethod: 'CASH_ON_DELIVERY',
        total: 4000,
        depositStatus: 'CONFIRMED',
        depositPercent: 0.25,
        depositAmount: 1000,
        depositConfirmedAt: new Date(),
      });
      expect((await walletOf(buyer.id)).balance).toBe(0);

      await http()
        .patch(`${P}/orders/${order.id}/status`)
        .set(auth(admin))
        .send({ status: 'CANCELLED' })
        .expect(200);

      let wallet = await walletOf(buyer.id);
      expect(wallet.balance).toBe(1000);
      expect(wallet.refunds).toHaveLength(1);
      expect(wallet.refunds[0].idempotencyKey).toBe(`order-deposit-refund:${order.id}`);
      const db = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
      expect(db.depositStatus).toBe('REFUNDED');
      // A 25% deposit never marked the order paid, so there is nothing to un-pay.
      expect(db.paymentStatus).toBe('PENDING');

      // Retries from either side must not pay the customer a second time.
      await http().patch(`${P}/orders/${order.id}/cancel`).set(auth(buyer)).expect(400);
      const again = await http()
        .patch(`${P}/orders/${order.id}/status`)
        .set(auth(admin))
        .send({ status: 'CANCELLED' });
      expect(again.status).toBe(400);

      wallet = await walletOf(buyer.id);
      expect(wallet.balance).toBe(1000);
      expect(wallet.refunds).toHaveLength(1);
    });

    it('a full bank-transfer prepayment is refunded in full and the order is un-paid', async () => {
      const buyer = await createActor(app, 'CUSTOMER');
      const order = await createOrder(prisma, {
        userId: buyer.id,
        status: 'CONFIRMED',
        paymentStatus: 'PAID',
        paymentMethod: 'BANK_TRANSFER',
        total: 2500,
        depositStatus: 'CONFIRMED',
        depositPercent: 1,
        depositAmount: 2500,
        depositConfirmedAt: new Date(),
      });

      await http()
        .patch(`${P}/orders/${order.id}/cancel`)
        .set(auth(buyer))
        .expect(200);

      const wallet = await walletOf(buyer.id);
      expect(wallet.balance).toBe(2500);
      expect(wallet.refunds).toHaveLength(1);
      const db = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
      expect(db.depositStatus).toBe('REFUNDED');
      expect(db.paymentStatus).toBe('REFUNDED');
    });

    it('an unverified deposit (PENDING / RECEIPT_SUBMITTED) refunds nothing — the platform never held the money', async () => {
      for (const depositStatus of ['PENDING', 'RECEIPT_SUBMITTED'] as const) {
        const buyer = await createActor(app, 'CUSTOMER');
        const order = await createOrder(prisma, {
          userId: buyer.id,
          status: 'PENDING',
          paymentMethod: 'BANK_TRANSFER',
          total: 4000,
          depositStatus,
          depositPercent: 0.25,
          depositAmount: 1000,
        });
        await http()
          .patch(`${P}/orders/${order.id}/cancel`)
          .set(auth(buyer))
          .expect(200);
        const wallet = await walletOf(buyer.id);
        expect(wallet.balance).toBe(0);
        expect(wallet.refunds).toHaveLength(0);
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // 5. Parent-order overrides must not strand stock
  // ─────────────────────────────────────────────────────────────────────────

  describe('an admin override on the parent order cannot strand a checkout reservation', () => {
    /**
     * Seeds the row state checkout leaves when no supplier could be assigned
     * yet: reservation held on the planner's pick, sub-order waiting.
     * `subOrderStatus` lets a test put the sub-order in any unfinished state.
     */
    const seedWaitingOrder = async (subOrderStatus = 'CONFIRMED') => {
      const { item, listing } = await listedItem(10);
      const order = await createOrder(prisma, {
        userId: customerA.id,
        status: 'CONFIRMED',
        paymentMethod: 'CASH_ON_DELIVERY',
        total: 309,
        stockReservedAtCheckout: true,
        orderItems: {
          create: [
            {
              itemId: item.id,
              quantity: 3,
              price: 103,
              subtotal: 309,
              internalSupplierPrice: 100,
              adminMargin: 3,
              reservedSupplierId: trader.traderProfileId!,
            },
          ],
        },
      });
      await prisma.supplierListing.update({
        where: { id: listing.id },
        data: { reservedStock: { increment: 3 } },
      });
      const orderItem = await prisma.orderItem.findFirstOrThrow({ where: { orderId: order.id } });
      const assigned = !['PENDING', 'CONFIRMED'].includes(subOrderStatus);
      const subOrder = await prisma.subOrder.create({
        data: {
          orderId: order.id,
          traderId: assigned ? trader.traderProfileId! : null,
          status: subOrderStatus as any,
          total: 309,
          subOrderItems: { create: [{ orderItemId: orderItem.id }] },
        },
      });
      return { order, listing, subOrder };
    };

    it.each(['PENDING', 'CONFIRMED', 'ASSIGNED', 'ACCEPTED', 'SHIPPED', 'DELIVERY_FAILED', 'RE_SCHEDULED'])(
      'refuses DELIVERED while a sub-order is %s, and changes nothing',
      async (subOrderStatus) => {
        const { order, listing, subOrder } = await seedWaitingOrder(subOrderStatus);

        await http()
          .patch(`${P}/orders/${order.id}/status`)
          .set(auth(admin))
          .send({ status: 'DELIVERED' })
          .expect(400);

        const dbOrder = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
        expect(dbOrder.status).toBe('CONFIRMED');
        const dbSub = await prisma.subOrder.findUniqueOrThrow({ where: { id: subOrder.id } });
        expect(dbSub.status).toBe(subOrderStatus);
        expect(await listingState(listing.id)).toEqual({ stock: 10, reservedStock: 3 });
      },
    );

    it('refuses DELIVERED on a held order that still holds its checkout reservation', async () => {
      const { item, listing } = await listedItem(5);
      await holdEveryOrder();
      // A fresh buyer: earlier tests deliver orders for customerA, and each
      // delivery raises the COD cap enough to let this order through unheld.
      const buyer = await createActor(app, 'CUSTOMER');
      const res = await placeOrder(buyer, [{ itemId: item.id, quantity: 2 }]);
      expect(res.status).toBe(201);
      expect(res.body.depositRequired).toBe(true);
      const orderId: string = res.body.order.id;
      expect(await prisma.subOrder.count({ where: { orderId } })).toBe(0);

      await http()
        .patch(`${P}/orders/${orderId}/status`)
        .set(auth(admin))
        .send({ status: 'DELIVERED' })
        .expect(400);

      expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe('PENDING');
      expect(await listingState(listing.id)).toEqual({ stock: 5, reservedStock: 2 });
    });

    it('allows DELIVERED when a leftover sub-order was REJECTED and nothing is reserved', async () => {
      // Every trader refused; the admin sourced the part another way and is
      // closing the order. REJECTED is inactive everywhere else (roll-up,
      // repricing) and admins cannot cancel it, so it must not block here.
      const order = await createOrder(prisma, {
        userId: customerA.id,
        status: 'SHIPPED',
        paymentMethod: 'CASH_ON_DELIVERY',
        total: 500,
      });
      await prisma.subOrder.create({
        data: { orderId: order.id, traderId: trader.traderProfileId!, status: 'DELIVERED', total: 300 },
      });
      await prisma.subOrder.create({
        data: { orderId: order.id, traderId: null, status: 'REJECTED', total: 200 },
      });

      await http()
        .patch(`${P}/orders/${order.id}/status`)
        .set(auth(admin))
        .send({ status: 'DELIVERED' })
        .expect(200);
    });

    it('allows DELIVERED once every sub-order is delivered or cancelled and nothing is reserved', async () => {
      const order = await createOrder(prisma, {
        userId: customerA.id,
        status: 'SHIPPED',
        paymentMethod: 'CASH_ON_DELIVERY',
        total: 500,
      });
      await prisma.subOrder.create({
        data: { orderId: order.id, traderId: trader.traderProfileId!, status: 'DELIVERED', total: 300 },
      });
      await prisma.subOrder.create({
        data: { orderId: order.id, traderId: null, status: 'CANCELLED', total: 200 },
      });

      await http()
        .patch(`${P}/orders/${order.id}/status`)
        .set(auth(admin))
        .send({ status: 'DELIVERED' })
        .expect(200);

      expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('DELIVERED');
    });
  });
});
