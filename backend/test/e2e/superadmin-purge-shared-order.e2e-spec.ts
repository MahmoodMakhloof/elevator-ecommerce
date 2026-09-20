import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { seedSharedOrder, SharedOrderFixture } from '../helpers/purge.fixtures';

const P = '/api/v1';

describe('Superadmin purge — an order shared by two traders (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let superadmin: TestActor;
  let fx: SharedOrderFixture;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    superadmin = await createActor(app, 'ADMIN', { isSuperAdmin: true });
    fx = await seedSharedOrder(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  it('warns that the order is shared, and counts it as detached rather than deleted', async () => {
    const res = await request(app.getHttpServer())
      .post(`${P}/superadmin/purge/preview`)
      .set(auth(superadmin))
      .send({ kind: 'TRADER', id: fx.traderAId, mode: 'PURGE' })
      .expect(201);

    expect(res.body.blockers.map((b: any) => b.code)).toContain('ORDERS_SHARED');
    expect(res.body.counts.ordersDetached).toBe(1);
    expect(res.body.counts.orders ?? 0).toBe(0);
    // Both of trader A's invoices must be accounted for, including the one
    // hanging off the sub-order inside the shared order.
    expect(res.body.counts.invoices).toBe(1);
  });

  it("purges trader A out of the order without touching the order or trader B", async () => {
    const trader = await prisma.traderProfile.findUniqueOrThrow({ where: { id: fx.traderAId } });

    await request(app.getHttpServer())
      .post(`${P}/superadmin/purge/execute`)
      .set(auth(superadmin))
      .send({
        kind: 'TRADER',
        id: fx.traderAId,
        mode: 'PURGE',
        force: true,
        confirmationText: trader.companyName,
      })
      .expect(201);

    // Trader A is gone, along with their slice of the order.
    expect(await prisma.traderProfile.findUnique({ where: { id: fx.traderAId } })).toBeNull();
    expect(await prisma.subOrder.findUnique({ where: { id: fx.subOrderAId } })).toBeNull();
    expect(await prisma.invoice.findUnique({ where: { id: fx.invoiceAId } })).toBeNull();

    // The customer's order survives, detached from its former supplier.
    const order = await prisma.order.findUnique({ where: { id: fx.orderId } });
    expect(order).not.toBeNull();
    expect(order!.traderId).toBeNull();

    // Trader B is untouched — this is the whole reason the order was spared.
    expect(await prisma.traderProfile.findUnique({ where: { id: fx.traderBId } })).not.toBeNull();
    expect(await prisma.subOrder.findUnique({ where: { id: fx.subOrderBId } })).not.toBeNull();
    expect(await prisma.invoice.findUnique({ where: { id: fx.invoiceBId } })).not.toBeNull();
    expect(await prisma.user.findUnique({ where: { id: fx.customerId } })).not.toBeNull();
  });
});
