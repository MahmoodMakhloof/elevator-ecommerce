import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';

describe('Notifications (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  let customerA: TestActor;
  let customerB: TestActor;
  let trader: TestActor;

  // Seeded notification ids
  let aUnreadId: string;
  let aReadId: string;
  let bUnreadId: string;
  let traderUnreadId: string;
  let adminUnreadId: string;

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);

    admin = await createActor(app, 'ADMIN');
    customerA = await createActor(app, 'CUSTOMER');
    customerB = await createActor(app, 'CUSTOMER');
    trader = await createActor(app, 'TRADER');

    // Seed notifications directly via prisma.
    const mk = (data: any) =>
      prisma.notification.create({
        data: {
          type: 'ORDER_CREATED',
          title: 'T',
          message: 'M',
          metadata: {},
          ...data,
        },
      });

    aUnreadId = (await mk({ userId: customerA.id, title: 'A unread' })).id;
    aReadId = (
      await mk({ userId: customerA.id, title: 'A read', read: true, readAt: new Date() })
    ).id;
    bUnreadId = (await mk({ userId: customerB.id, title: 'B unread' })).id;
    traderUnreadId = (
      await mk({ traderId: trader.traderProfileId, title: 'Trader unread' })
    ).id;
    adminUnreadId = (await mk({ title: 'Admin unread' })).id; // userId/traderId null
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  it('admin receives personal alerts without seeing customer alerts', async () => {
    const notice = await getPrisma(app).notification.create({ data: {
      userId: admin.id, type: 'SYSTEM_ALERT', title: 'Admin deposit', message: 'Review receipt',
    } });
    const response = await http().get(`${P}/notifications`).set(auth(admin)).expect(200);
    expect(response.body.map((n: any) => n.id)).toContain(notice.id);
    const read = await http().patch(`${P}/notifications/${aUnreadId}/read`).set(auth(admin)).expect(200);
    expect(read.body.count).toBe(0);
    expect((await getPrisma(app).notification.findUniqueOrThrow({ where: { id: aUnreadId } })).read).toBe(false);
    await getPrisma(app).notification.delete({ where: { id: notice.id } });
  });

  // ---------------------------------------------------------------
  // GET /notifications
  // ---------------------------------------------------------------
  describe('GET /notifications', () => {
    it('401: without token', async () => {
      await http().get(`${P}/notifications`).expect(401);
    });

    it('200: customer sees only own notifications', async () => {
      const res = await http()
        .get(`${P}/notifications`)
        .set(auth(customerA))
        .expect(200);

      const ids = res.body.map((n: any) => n.id);
      expect(ids.sort()).toEqual([aUnreadId, aReadId].sort());
      // Not B's, not the trader's, not admin's.
      expect(ids).not.toContain(bUnreadId);
      expect(ids).not.toContain(traderUnreadId);
      expect(ids).not.toContain(adminUnreadId);
    });

    it('200: unreadOnly=true filters out read notifications', async () => {
      const res = await http()
        .get(`${P}/notifications?unreadOnly=true`)
        .set(auth(customerA))
        .expect(200);
      // Containment, not exact equality: later tests mutate read-state.
      const ids = res.body.map((n: any) => n.id);
      expect(ids).toContain(aUnreadId);
      expect(ids).not.toContain(aReadId);
    });

    it('200: trader sees only notifications addressed to their trader profile', async () => {
      const res = await http()
        .get(`${P}/notifications`)
        .set(auth(trader))
        .expect(200);
      expect(res.body.map((n: any) => n.id)).toEqual([traderUnreadId]);
    });

    it('200: admin sees only admin (unaddressed) notifications', async () => {
      const res = await http()
        .get(`${P}/notifications`)
        .set(auth(admin))
        .expect(200);
      const ids = res.body.map((n: any) => n.id);
      expect(ids).toContain(adminUnreadId);
      expect(ids).not.toContain(aUnreadId);
      expect(ids).not.toContain(traderUnreadId);
    });
  });

  // ---------------------------------------------------------------
  // GET /notifications/unread-count
  // ---------------------------------------------------------------
  describe('GET /notifications/unread-count', () => {
    it('401: without token', async () => {
      await http().get(`${P}/notifications/unread-count`).expect(401);
    });

    it('200: counts only own unread notifications', async () => {
      const res = await http()
        .get(`${P}/notifications/unread-count`)
        .set(auth(customerA))
        .expect(200);
      expect(res.body.count).toBe(1);
    });
  });

  // ---------------------------------------------------------------
  // PATCH /notifications/:id/read
  // ---------------------------------------------------------------
  describe('PATCH /notifications/:id/read', () => {
    it('401: without token', async () => {
      await http().patch(`${P}/notifications/${aUnreadId}/read`).expect(401);
    });

    it('cannot mark another user notification as read (IDOR)', async () => {
      const res = await http()
        .patch(`${P}/notifications/${bUnreadId}/read`)
        .set(auth(customerA))
        .expect(200);
      expect(res.body.count).toBe(0);

      const row = await getPrisma(app).notification.findUnique({
        where: { id: bUnreadId },
      });
      expect(row!.read).toBe(false);
    });

    it('200: owner marks own notification as read (sets readAt)', async () => {
      const res = await http()
        .patch(`${P}/notifications/${aUnreadId}/read`)
        .set(auth(customerA))
        .expect(200);
      expect(res.body.count).toBe(1);

      const row = await getPrisma(app).notification.findUnique({
        where: { id: aUnreadId },
      });
      expect(row!.read).toBe(true);
      expect(row!.readAt).not.toBeNull();

      const count = await http()
        .get(`${P}/notifications/unread-count`)
        .set(auth(customerA))
        .expect(200);
      expect(count.body.count).toBe(0);
    });

    it('trader cannot mark a customer notification as read', async () => {
      const res = await http()
        .patch(`${P}/notifications/${bUnreadId}/read`)
        .set(auth(trader))
        .expect(200);
      expect(res.body.count).toBe(0);

      const row = await getPrisma(app).notification.findUnique({
        where: { id: bUnreadId },
      });
      expect(row!.read).toBe(false);
    });
  });

  // ---------------------------------------------------------------
  // PATCH /notifications/mark-all-read
  // ---------------------------------------------------------------
  describe('PATCH /notifications/mark-all-read', () => {
    it('401: without token', async () => {
      await http().patch(`${P}/notifications/mark-all-read`).expect(401);
    });

    it("200: marks all of B's notifications read without touching others", async () => {
      const prisma = getPrisma(app);
      // Give B a second unread notification.
      const extra = await prisma.notification.create({
        data: {
          userId: customerB.id,
          type: 'ORDER_STATUS_CHANGED',
          title: 'B extra',
          message: 'M',
          metadata: {},
        },
      });

      const res = await http()
        .patch(`${P}/notifications/mark-all-read`)
        .set(auth(customerB))
        .expect(200);
      expect(res.body.count).toBe(2);

      const bRows = await prisma.notification.findMany({
        where: { userId: customerB.id },
      });
      expect(bRows.every((n) => n.read)).toBe(true);

      // Trader's and admin's notifications were not touched.
      const traderRow = await prisma.notification.findUnique({
        where: { id: traderUnreadId },
      });
      expect(traderRow!.read).toBe(false);
      const adminRow = await prisma.notification.findUnique({
        where: { id: adminUnreadId },
      });
      expect(adminRow!.read).toBe(false);

      await prisma.notification.delete({ where: { id: extra.id } });
    });
  });
});
