import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createItem, createReturnableOrder } from '../helpers/fixtures';

const P = '/api/v1';
const URL = `${P}/admin/analytics/operations`;

/**
 * Operations analytics runs real Prisma queries across returns, cabins,
 * services and projects — the unit spec covers the maths, this proves the
 * queries themselves execute against MySQL and are admin-only.
 */
describe('Admin operations analytics (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  let customer: TestActor;

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER');
    const trader = await createActor(app, 'TRADER');

    const item = await createItem(prisma, { name: 'Door Motor', nameAr: 'موتور باب' });
    const returned = await createReturnableOrder(prisma, {
      userId: customer.id,
      traderId: trader.traderProfileId!,
      itemId: item.id,
    });
    await createReturnableOrder(prisma, { userId: customer.id, traderId: trader.traderProfileId! });

    await prisma.returnRequest.create({
      data: {
        returnNumber: 'RET-E2E-000001',
        orderId: returned.order.id,
        traderId: trader.traderProfileId!,
        userId: customer.id,
        reason: 'المقاس غلط',
        isShippingError: true,
        returnItems: { create: [{ orderItemId: returned.orderItem.id, quantity: 2 }] },
      },
    });

    await prisma.project.create({
      data: {
        installerId: customer.id,
        name: 'Tower A',
        buildingsCount: 1,
        floorsPerBuilding: 10,
        elevatorsCount: 2,
        bomConfirmedAt: new Date(),
      },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('is admin-only', async () => {
    await request(app.getHttpServer()).get(URL).set(auth(customer)).expect(403);
    await request(app.getHttpServer()).get(URL).expect(401);
  });

  it('aggregates returns per order against delivered orders', async () => {
    const res = await request(app.getHttpServer()).get(URL).set(auth(admin)).expect(200);

    expect(res.body.window.days).toBe(30);
    expect(res.body.returns.total.current).toBe(1);
    expect(res.body.returns.returnRatePct).toBe(50); // 1 of 2 delivered orders
    expect(res.body.returns.shippingErrors).toBe(1);
    expect(res.body.returns.topItems).toEqual([{ label: 'موتور باب', count: 2 }]);
    expect(res.body.returns.topReasons[0]).toEqual({ label: 'المقاس غلط', count: 1 });
  });

  it('builds the project funnel and returns empty-but-valid cabin and service sections', async () => {
    const res = await request(app.getHttpServer()).get(URL).set(auth(admin)).expect(200);

    expect(res.body.projects.total.current).toBe(1);
    expect(res.body.projects.funnel.map((f: any) => f.count)).toEqual([1, 1, 0, 0]);
    expect(res.body.projects.elevators).toBe(2);
    expect(res.body.cabins.orders.current).toBe(0);
    expect(res.body.cabins.designToOrderPct).toBeNull();
    expect(res.body.services.total.current).toBe(0);
    expect(res.body.services.quoteAcceptancePct).toBeNull();
  });

  it('falls back to 30 days for an unsupported window', async () => {
    const res = await request(app.getHttpServer()).get(`${URL}?days=9999`).set(auth(admin)).expect(200);
    expect(res.body.window.days).toBe(30);
    const week = await request(app.getHttpServer()).get(`${URL}?days=7`).set(auth(admin)).expect(200);
    expect(week.body.window.days).toBe(7);
  });
});
