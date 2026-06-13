import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createItem, createOrder, createSection } from '../helpers/fixtures';

const P = '/api/v1';

/**
 * BREAK-THE-SYSTEM case 7 remainder — e2e.
 *
 * (1) The public shipping-estimate endpoint the checkout page relies on returns
 *     a real numeric cost for a destination section (no supplier assigned yet).
 * (2) When a SHIPPED sub-order is cancelled because of the customer (after a
 *     reschedule), the supplier is compensated for the wasted shipping cost via
 *     a negative ACCRUED CommissionRecord + a SHIPPING_COMPENSATION ledger entry,
 *     and his commission balance drops. OTHER (non-customer) faults do not.
 */
describe('Shipping estimate + supplier compensation (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let customer: TestActor;
  let trader: TestActor;

  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await truncateAll(prisma);
    customer = await createActor(app, 'CUSTOMER');
    trader = await createActor(app, 'TRADER');
  });

  // Seeds a SHIPPED sub-order owned by `trader`, already rescheduled once, so the
  // next delivery-failure report routes into the customer-fault cancel branch.
  const seedShippedReassignedSubOrder = async (shippingCost = 120) => {
    const item = await createItem(prisma);
    const order = await createOrder(prisma, {
      userId: customer.id,
      status: 'PROCESSING',
      paymentMethod: 'CASH_ON_DELIVERY',
    });
    const orderItem = await prisma.orderItem.create({
      data: {
        orderId: order.id,
        itemId: item.id,
        quantity: 1,
        price: 1000,
        subtotal: 1000,
      },
    });
    const subOrder = await prisma.subOrder.create({
      data: {
        orderId: order.id,
        traderId: trader.traderProfileId!,
        status: 'SHIPPED',
        reScheduledAt: new Date(),
        shippingCost,
        total: 1000,
        subOrderItems: { create: [{ orderItemId: orderItem.id }] },
      },
    });
    return { order, subOrder };
  };

  describe('estimate endpoint (checkout)', () => {
    it('returns a numeric shipping cost for a destination section', async () => {
      const section = await createSection(prisma);
      const item = await createItem(prisma, {
        length: 50,
        width: 40,
        height: 30,
        weight: 12,
      });

      const res = await http()
        .post(`${P}/shipping/calculate`)
        .send({
          items: [{ itemId: item.id, quantity: 2 }],
          destinationSectionId: section.id,
        })
        .expect(201);

      expect(typeof res.body.cost).toBe('number');
      // At least the base cost (default 20 EGP) plus volume/weight contributions.
      expect(res.body.cost).toBeGreaterThan(0);
    });

    it('returns a min–max shipping band for the order estimate endpoint', async () => {
      const section = await createSection(prisma);
      const item = await createItem(prisma, {
        length: 50,
        width: 40,
        height: 30,
        weight: 12,
      });

      const res = await http()
        .post(`${P}/orders/shipping-cost`)
        .set(auth(customer))
        .send({
          items: [{ itemId: item.id, quantity: 1 }],
          destinationSectionId: section.id,
        })
        .expect(201);

      expect(typeof res.body.min).toBe('number');
      expect(typeof res.body.max).toBe('number');
      expect(res.body.max).toBeGreaterThanOrEqual(res.body.min);
    });
  });

  describe('supplier compensation on customer-fault cancel', () => {
    it('credits the supplier and cancels the sub-order for CLIENT_REFUSED', async () => {
      const { subOrder } = await seedShippedReassignedSubOrder(120);
      await prisma.traderProfile.update({
        where: { id: trader.traderProfileId! },
        data: { commissionBalance: 500 },
      });

      const res = await http()
        .post(`${P}/sub-orders/${subOrder.id}/delivery-failed`)
        .set(auth(trader))
        .send({ reason: 'CLIENT_REFUSED' });
      expect([200, 201]).toContain(res.status);

      const updated = await prisma.subOrder.findUnique({ where: { id: subOrder.id } });
      expect(updated?.status).toBe('CANCELLED');

      const credit = await prisma.commissionRecord.findFirst({
        where: { subOrderId: subOrder.id, margin: { lt: 0 } },
      });
      expect(credit).not.toBeNull();
      expect(credit?.margin).toBe(-120);

      const ledger = await prisma.commissionLedgerEntry.findFirst({
        where: { traderId: trader.traderProfileId!, entryType: 'SHIPPING_COMPENSATION' },
      });
      expect(ledger).not.toBeNull();
      expect(ledger?.amount).toBe(-120);

      const profile = await prisma.traderProfile.findUnique({
        where: { id: trader.traderProfileId! },
      });
      expect(profile?.commissionBalance).toBe(380); // 500 - 120
    });

    it('does NOT credit the supplier for OTHER (non-customer fault)', async () => {
      const { subOrder } = await seedShippedReassignedSubOrder(120);

      const res = await http()
        .post(`${P}/sub-orders/${subOrder.id}/delivery-failed`)
        .set(auth(trader))
        .send({ reason: 'OTHER', notes: 'truck broke down' });
      expect([200, 201]).toContain(res.status);

      const updated = await prisma.subOrder.findUnique({ where: { id: subOrder.id } });
      expect(updated?.status).toBe('CANCELLED');

      const credit = await prisma.commissionRecord.findFirst({
        where: { subOrderId: subOrder.id, margin: { lt: 0 } },
      });
      expect(credit).toBeNull();
    });
  });
});
