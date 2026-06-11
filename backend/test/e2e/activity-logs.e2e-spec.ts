import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';

describe('ActivityLogs (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  let trader: TestActor;
  let customer: TestActor;
  let orderLogId: string;

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    trader = await createActor(app, 'TRADER');
    customer = await createActor(app, 'CUSTOMER');

    // Seed three logs with explicit, distinct createdAt values so the
    // DESC-order assertion is always meaningful even when all inserts land
    // within the same DB timestamp tick.
    const now = Date.now();

    const orderLog = await prisma.activityLog.create({
      data: {
        userId: customer.id,
        type: 'ORDER_CREATED',
        entityType: 'order',
        entityId: 'order-entity-1',
        action: 'created',
        description: 'Order #1001 created',
        metadata: { orderNumber: '1001' },
        createdAt: new Date(now - 2000),
      },
    });
    orderLogId = orderLog.id;

    await prisma.activityLog.create({
      data: {
        traderId: trader.traderProfileId,
        type: 'LISTING_CREATED',
        entityType: 'listing',
        entityId: 'listing-entity-1',
        action: 'created',
        description: 'Listing created',
        metadata: {},
        createdAt: new Date(now - 1000),
      },
    });

    await prisma.activityLog.create({
      data: {
        userId: admin.id,
        type: 'USER_UPDATED',
        entityType: 'user',
        entityId: customer.id,
        action: 'updated',
        description: 'User updated',
        metadata: {},
        createdAt: new Date(now),
      },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  describe('GET /activity-logs', () => {
    it('401: without token', async () => {
      await http().get(`${P}/activity-logs`).expect(401);
    });

    it('403: TRADER cannot read logs', async () => {
      await http().get(`${P}/activity-logs`).set(auth(trader)).expect(403);
    });

    it('403: CUSTOMER cannot read logs', async () => {
      await http().get(`${P}/activity-logs`).set(auth(customer)).expect(403);
    });

    it('200: admin lists all logs with user/trader relations and totals', async () => {
      const res = await http()
        .get(`${P}/activity-logs`)
        .set(auth(admin))
        .expect(200);

      expect(res.body.total).toBe(3);
      expect(res.body.limit).toBe(100);
      expect(res.body.offset).toBe(0);
      expect(res.body.logs).toHaveLength(3);

      const orderLog = res.body.logs.find((l: any) => l.id === orderLogId);
      expect(orderLog).toMatchObject({
        type: 'ORDER_CREATED',
        entityType: 'order',
        entityId: 'order-entity-1',
        action: 'created',
      });
      // Relations are included with a narrow select.
      expect(orderLog.user).toMatchObject({ id: customer.id, email: customer.email });

      const listingLog = res.body.logs.find((l: any) => l.type === 'LISTING_CREATED');
      expect(listingLog.trader).toMatchObject({ id: trader.traderProfileId });
    });

    it('200: filters by type', async () => {
      const res = await http()
        .get(`${P}/activity-logs?type=ORDER_CREATED`)
        .set(auth(admin))
        .expect(200);

      expect(res.body.total).toBe(1);
      expect(res.body.logs[0].type).toBe('ORDER_CREATED');
    });

    it('200: filters by entityType and entityId', async () => {
      const res = await http()
        .get(`${P}/activity-logs?entityType=user&entityId=${customer.id}`)
        .set(auth(admin))
        .expect(200);

      expect(res.body.total).toBe(1);
      expect(res.body.logs[0].entityType).toBe('user');
      expect(res.body.logs[0].entityId).toBe(customer.id);
    });

    it('200: unmatched filter returns empty page with total 0', async () => {
      const res = await http()
        .get(`${P}/activity-logs?entityType=does-not-exist`)
        .set(auth(admin))
        .expect(200);

      expect(res.body.total).toBe(0);
      expect(res.body.logs).toEqual([]);
    });

    it('200: paginates with limit/offset and keeps total stable', async () => {
      const page1 = await http()
        .get(`${P}/activity-logs?limit=2&offset=0`)
        .set(auth(admin))
        .expect(200);
      const page2 = await http()
        .get(`${P}/activity-logs?limit=2&offset=2`)
        .set(auth(admin))
        .expect(200);

      expect(page1.body.logs).toHaveLength(2);
      expect(page1.body.total).toBe(3);
      expect(page1.body.limit).toBe(2);
      expect(page2.body.logs).toHaveLength(1);
      expect(page2.body.offset).toBe(2);

      // No overlap between pages.
      const ids1 = page1.body.logs.map((l: any) => l.id);
      const ids2 = page2.body.logs.map((l: any) => l.id);
      expect(ids1).not.toEqual(expect.arrayContaining(ids2));
    });

    it('200: logs are ordered newest first', async () => {
      const res = await http()
        .get(`${P}/activity-logs`)
        .set(auth(admin))
        .expect(200);

      const dates = res.body.logs.map((l: any) => new Date(l.createdAt).getTime());
      const sorted = [...dates].sort((a, b) => b - a);
      expect(dates).toEqual(sorted);
    });
  });
});
