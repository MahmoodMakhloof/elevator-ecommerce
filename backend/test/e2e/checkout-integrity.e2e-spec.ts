import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createItem, createListing, createSection, createTrader } from '../helpers/fixtures';
import { TEST_SHIPPING_ADDRESS, postOrder } from '../helpers/orders.helper';
import { PricingEngineService } from '../../src/pricing-engine/pricing-engine.service';

const P = '/api/v1';

/**
 * Checkout against a real MySQL: retries that must not place a second order,
 * the delivery address contract, and prices that moved since the customer
 * looked.
 */
describe('Checkout integrity (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let customer: TestActor;
  let trader: TestActor;

  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    await createSection(prisma, { name: 'Cairo' });
    customer = await createActor(app, 'CUSTOMER');
    trader = await createActor(app, 'TRADER');
  });

  afterAll(async () => {
    await app.close();
  });

  const listed = async (stock = 10, supplierPrice = 1000) => {
    const item = await createItem(prisma);
    await createListing(prisma, { itemId: item.id, supplierId: trader.traderProfileId!, supplierPrice, stock });
    return item;
  };
  const reserved = async (itemId: string) =>
    (await prisma.supplierListing.findFirstOrThrow({ where: { itemId } })).reservedStock;
  const orderCount = () => prisma.order.count({ where: { userId: customer.id } });
  const key = () => `chk-${Math.random().toString(36).slice(2)}-${Date.now()}`;

  // ─────────────────────────── B1 idempotency ───────────────────────────

  describe('a checkout key places one order', () => {
    it('concurrent identical requests create one order and one reservation', async () => {
      const item = await listed();
      const idem = key();
      const before = await orderCount();
      const results = await Promise.all(
        [0, 1, 2].map(() =>
          postOrder(app, customer, [{ itemId: item.id, quantity: 2 }], { extra: { idempotencyKey: idem } }),
        ),
      );
      expect(results.every((r) => r.status === 201)).toBe(true);
      const ids = new Set(results.map((r) => r.body.order.id));
      expect(ids.size).toBe(1);
      expect((await orderCount()) - before).toBe(1);
      expect(await reserved(item.id)).toBe(2);
      expect(await prisma.invoice.count({ where: { orderId: [...ids][0] } })).toBe(1);
    });

    it('a retry after a lost response returns the order already placed', async () => {
      const item = await listed();
      const idem = key();
      const first = await postOrder(app, customer, [{ itemId: item.id, quantity: 1 }], { extra: { idempotencyKey: idem } }).expect(201);
      // The response never reached the browser; it retries the same request.
      const retry = await postOrder(app, customer, [{ itemId: item.id, quantity: 1 }], { extra: { idempotencyKey: idem } }).expect(201);
      expect(retry.body.order.id).toBe(first.body.order.id);
      expect(retry.body.replayed).toBe(true);
      expect(retry.body.order.orderNumber).toBe(first.body.order.orderNumber);
      expect(await reserved(item.id)).toBe(1);
      // The replay is the customer view too: no supplier identity or cost.
      expect(retry.body.order.traderId).toBeUndefined();
      expect(retry.body.order.internalSupplierPrice).toBeUndefined();
    });

    it('the Idempotency-Key header works the same way', async () => {
      const item = await listed();
      const idem = key();
      const send = () =>
        http()
          .post(`${P}/orders`)
          .set(auth(customer))
          .set('Idempotency-Key', idem)
          .send({ items: [{ itemId: item.id, quantity: 1 }], paymentMethod: 'BANK_TRANSFER', bankTransferAmount: 'FULL', shippingAddress: TEST_SHIPPING_ADDRESS });
      const a = await send().expect(201);
      const b = await send().expect(201);
      expect(b.body.order.id).toBe(a.body.order.id);
    });

    it('the same key with a changed cart is refused, not replayed', async () => {
      const item = await listed();
      const idem = key();
      await postOrder(app, customer, [{ itemId: item.id, quantity: 1 }], { extra: { idempotencyKey: idem } }).expect(201);
      const res = await postOrder(app, customer, [{ itemId: item.id, quantity: 3 }], { extra: { idempotencyKey: idem } }).expect(409);
      expect(res.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
      expect(await reserved(item.id)).toBe(1);
    });

    it("keys are per customer: another customer's key never returns someone else's order", async () => {
      const item = await listed();
      const idem = key();
      const mine = await postOrder(app, customer, [{ itemId: item.id, quantity: 1 }], { extra: { idempotencyKey: idem } }).expect(201);
      const stranger = await createActor(app, 'CUSTOMER');
      const theirs = await postOrder(app, stranger, [{ itemId: item.id, quantity: 1 }], { extra: { idempotencyKey: idem } }).expect(201);
      expect(theirs.body.order.id).not.toBe(mine.body.order.id);
    });

    it('a malformed key is a 400', async () => {
      const item = await listed();
      await postOrder(app, customer, [{ itemId: item.id, quantity: 1 }], { extra: { idempotencyKey: 'short' } }).expect(400);
    });
  });

  // ─────────────────────────── B2 address contract ───────────────────────────

  describe('delivery address validation', () => {
    let itemId: string;
    beforeAll(async () => {
      itemId = (await listed(100)).id;
    });
    const place = (shippingAddress: unknown) =>
      http()
        .post(`${P}/orders`)
        .set(auth(customer))
        .send({ items: [{ itemId, quantity: 1 }], paymentMethod: 'BANK_TRANSFER', bankTransferAmount: 'FULL', shippingAddress });

    it.each([
      ['an empty address', {}],
      ['an object governorate', { ...TEST_SHIPPING_ADDRESS, governorate: { name: 'Cairo' } }],
      ['a number governorate', { ...TEST_SHIPPING_ADDRESS, governorate: 7 }],
      ['no phone', { name: 'B', street: 'S', city: 'Cairo', governorate: 'Cairo' }],
      ['no recipient name', { street: 'S', city: 'Cairo', governorate: 'Cairo', phone: '01000000000' }],
      ['a garbage phone', { ...TEST_SHIPPING_ADDRESS, phone: 'call me' }],
      ['an oversized street', { ...TEST_SHIPPING_ADDRESS, street: 'x'.repeat(301) }],
      ['an unexpected nested field', { ...TEST_SHIPPING_ADDRESS, isAdmin: true }],
      ['a non-object', 'Cairo'],
    ])('400 for %s (never a 500, nothing reserved)', async (_label, address) => {
      const before = await reserved(itemId);
      await place(address).expect(400);
      expect(await reserved(itemId)).toBe(before);
    });

    it('an explicit destination section does not bypass the address contract', async () => {
      const section = await prisma.section.findFirstOrThrow({ where: { name: 'Cairo' } });
      await http()
        .post(`${P}/orders`)
        .set(auth(customer))
        .send({
          items: [{ itemId, quantity: 1 }],
          paymentMethod: 'BANK_TRANSFER',
          bankTransferAmount: 'FULL',
          destinationSectionId: section.id,
          shippingAddress: { governorate: { x: 1 }, street: 'x'.repeat(50_000), isAdmin: true },
        })
        .expect(400);
    });

    it('accepts the checkout form as the client sends it, in Arabic, with blank optional fields', async () => {
      const res = await place({
        fullName: 'أحمد علي',
        phone: '01012345678',
        email: '',
        street: '١٢ شارع التحرير، الدور الثالث',
        city: 'مدينة نصر',
        governorate: 'Cairo',
        postalCode: '',
        destinationSectionId: '',
      }).expect(201);
      expect(res.body.order.shippingAddress.street).toBe('١٢ شارع التحرير، الدور الثالث');
    });
  });

  // ─────────────────────────── B3 price binding ───────────────────────────

  describe('the price the customer saw', () => {
    it('a price that moved since the cart check is a 409 PRICE_CHANGED, and nothing is placed', async () => {
      const item = await listed(10, 1000);
      const pricing = app.get(PricingEngineService);
      const shown = (await pricing.getItemPrice(item.id, customer.id)).finalPrice;
      // The supplier reprices between the customer's cart check and submit.
      await prisma.supplierListing.updateMany({ where: { itemId: item.id }, data: { supplierPrice: 1500 } });
      const before = await orderCount();
      const res = await postOrder(app, customer, [{ itemId: item.id, quantity: 1, expectedPrice: shown }]).expect(409);
      expect(res.body.code).toBe('PRICE_CHANGED');
      expect(res.body.items[0]).toMatchObject({ itemId: item.id, expectedPrice: shown });
      expect(res.body.items[0].currentPrice).toBeGreaterThan(shown);
      expect(await orderCount()).toBe(before);
      expect(await reserved(item.id)).toBe(0);
    });

    it('the unchanged price goes through and is what the order charges', async () => {
      const item = await listed(10, 1000);
      const shown = (await app.get(PricingEngineService).getItemPrice(item.id, customer.id)).finalPrice;
      const res = await postOrder(app, customer, [{ itemId: item.id, quantity: 2, expectedPrice: shown }]).expect(201);
      expect(Number(res.body.order.total)).toBe(shown * 2);
    });
  });

  // ─────────────────────────── F2 reserved stock in pricing ───────────────────────────

  it('a listing whose stock is all reserved does not set the price or the selected supplier', async () => {
    const item = await createItem(prisma);
    const cheap = await createTrader(prisma);
    const fulfiller = await createTrader(prisma);
    await createListing(prisma, { itemId: item.id, supplierId: cheap.id, supplierPrice: 100, stock: 5, reservedStock: 5 });
    await createListing(prisma, { itemId: item.id, supplierId: fulfiller.id, supplierPrice: 200, stock: 5 });

    const pricing = app.get(PricingEngineService);
    const withReserved = await pricing.getItemPrice(item.id, customer.id);

    // Same item with the reserved listing gone entirely: what a fulfillable
    // quote is.
    const control = await createItem(prisma);
    await createListing(prisma, { itemId: control.id, supplierId: fulfiller.id, supplierPrice: 200, stock: 5 });
    const onlyFulfiller = await pricing.getItemPrice(control.id, customer.id);

    expect(withReserved.finalPrice).toBe(onlyFulfiller.finalPrice);
    expect(withReserved.stockAvailability.totalStock).toBe(5);
  });
});
