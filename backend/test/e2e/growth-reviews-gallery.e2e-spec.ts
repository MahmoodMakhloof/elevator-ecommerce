import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createOrder, createSubOrder, createTrader } from '../helpers/fixtures';
import { ReviewRequestService } from '../../src/reviews/review-request.service';

const P = '/api/v1';

/**
 * Growth P1 / Part 3: public Montra rating, review moderation, automatic
 * review requests, completed-projects gallery.
 */
describe('Reviews summary, review requests & projects gallery (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let admin: TestActor;
  let customers: TestActor[];
  let traderCompany: string;
  let traderId: string;
  const orderIds: string[] = [];

  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    customers = [
      await createActor(app, 'CUSTOMER'),
      await createActor(app, 'CUSTOMER'),
      await createActor(app, 'CUSTOMER'),
    ];
    const trader = await createTrader(prisma);
    traderId = trader.id;
    traderCompany = trader.companyName;
    const traderB = await createTrader(prisma);
    for (const c of customers) {
      const o = await createOrder(prisma, {
        userId: c.id,
        status: 'DELIVERED',
        shippingAddress: { governorate: 'الجيزة', city: 'x', street: 'y' },
      });
      await createSubOrder(prisma, { orderId: o.id, traderId, status: 'DELIVERED' });
      await createSubOrder(prisma, { orderId: o.id, traderId: traderB.id, status: 'DELIVERED' });
      orderIds.push(o.id);
    }
  });

  afterAll(async () => {
    await app.close();
  });

  describe('public Montra rating', () => {
    it('is public and empty with no reviews', async () => {
      const res = await http().get(`${P}/client/reviews/summary`).expect(200);
      expect(res.body).toEqual({ average: 0, count: 0, recent: [] });
    });

    it('counts one entry per order (fan-out collapsed) and leaks no supplier identity', async () => {
      const ratings = [5, 4, 3];
      for (let i = 0; i < 3; i++) {
        await http()
          .post(`${P}/reviews`)
          .set(auth(customers[i]))
          .send({ orderId: orderIds[i], rating: ratings[i], comment: i === 2 ? undefined : `تجربة ممتازة ${i}` })
          .expect(201);
      }
      // 3 orders x 2 suppliers = 6 rows internally
      expect(await prisma.review.count()).toBe(6);
      expect(await prisma.review.count({ where: { isVerified: true } })).toBe(6);

      const res = await http().get(`${P}/client/reviews/summary`).expect(200);
      expect(res.body.count).toBe(3);
      expect(res.body.average).toBe(4);
      expect(res.body.recent).toHaveLength(2); // only commented ones
      for (const r of res.body.recent) {
        expect(Object.keys(r).sort()).toEqual(['comment', 'date', 'governorate', 'name', 'rating']);
        expect(r.governorate).toBe('الجيزة');
      }
      const raw = JSON.stringify(res.body);
      expect(raw).not.toContain(traderId);
      expect(raw).not.toContain(traderCompany);
      for (const id of orderIds) expect(raw).not.toContain(id);
    });
  });

  describe('admin moderation', () => {
    it('customers cannot list or moderate (403), anonymous 401', async () => {
      await http().get(`${P}/admin/reviews`).expect(401);
      await http().get(`${P}/admin/reviews`).set(auth(customers[0])).expect(403);
      await http()
        .patch(`${P}/admin/reviews/order/${orderIds[0]}/visibility`)
        .set(auth(customers[0]))
        .send({ isPublic: false })
        .expect(403);
    });

    it('lists one row per order and hiding removes it from the public summary', async () => {
      const list = await http().get(`${P}/admin/reviews`).set(auth(admin)).expect(200);
      expect(list.body.total).toBe(3);
      expect(list.body.items).toHaveLength(3);

      await http()
        .patch(`${P}/admin/reviews/order/${orderIds[0]}/visibility`)
        .set(auth(admin))
        .send({ isPublic: false })
        .expect(200);
      expect(await prisma.review.count({ where: { orderId: orderIds[0], isPublic: true } })).toBe(0);

      const res = await http().get(`${P}/client/reviews/summary`).expect(200);
      expect(res.body.count).toBe(2);
      expect(JSON.stringify(res.body)).not.toContain('تجربة ممتازة 0');
    });

    it('404 for an order without reviews; 400 for a non-boolean', async () => {
      await http()
        .patch(`${P}/admin/reviews/order/nope/visibility`)
        .set(auth(admin))
        .send({ isPublic: true })
        .expect(404);
      await http()
        .patch(`${P}/admin/reviews/order/${orderIds[0]}/visibility`)
        .set(auth(admin))
        .send({ isPublic: 'no' })
        .expect(400);
    });
  });

  describe('automatic review request', () => {
    it('schedules once per delivered order, sends once when due, skips reviewed orders', async () => {
      const svc = app.get(ReviewRequestService);
      const fresh = await createActor(app, 'CUSTOMER');
      const o = await createOrder(prisma, { userId: fresh.id, status: 'DELIVERED' });
      const pending = await createOrder(prisma, { userId: fresh.id, status: 'SHIPPED' });

      const now = new Date();
      await svc.detect(now);
      await svc.detect(now); // idempotent
      const rows = await prisma.reviewRequest.findMany();
      expect(rows.map((r) => r.orderId).sort()).toEqual([...orderIds, o.id].sort());
      expect(rows.find((r) => r.orderId === pending.id)).toBeUndefined();
      const mine = rows.find((r) => r.orderId === o.id)!;
      expect(mine.dueAt.getTime()).toBeGreaterThan(now.getTime() + 47 * 3_600_000);

      // Not due yet
      expect(await svc.sendDue(now)).toBe(0);

      const later = new Date(now.getTime() + 49 * 3_600_000);
      expect(await svc.sendDue(later)).toBe(1); // the 3 reviewed orders are skipped
      expect(await svc.sendDue(later)).toBe(0); // never twice

      const after = await prisma.reviewRequest.findMany();
      expect(after.find((r) => r.orderId === o.id)!.status).toBe('SENT');
      expect(after.filter((r) => r.status === 'SKIPPED')).toHaveLength(3);

      const notes = await prisma.notification.findMany({ where: { userId: fresh.id } });
      expect(notes).toHaveLength(1);
      expect(notes[0].link).toBe(`/orders/${o.id}/review`);
      expect(notes[0].title).toContain('قيّم');

      // The customer sees it in their inbox
      const inbox = await http().get(`${P}/notifications`).set(auth(fresh)).expect(200);
      const list = Array.isArray(inbox.body) ? inbox.body : inbox.body.data ?? inbox.body.items ?? [];
      expect(list.some((n: any) => n.link === `/orders/${o.id}/review`)).toBe(true);
    });
  });

  describe('completed projects gallery', () => {
    const body = {
      title: 'Residential tower',
      titleAr: 'برج سكني',
      governorate: 'القاهرة',
      buildingType: 'سكني',
      floors: 12,
      elevatorsCount: 2,
      description: 'تركيب مصعدين ركاب لبرج سكني من ١٢ دور.',
      images: ['https://api.montralift.com/uploads/a.jpg'],
    };
    let draftId: string;
    let publishedId: string;

    it('public list is empty initially', async () => {
      const res = await http().get(`${P}/client/completed-projects`).expect(200);
      expect(res.body).toEqual({ items: [], total: 0 });
    });

    it('admin-only CRUD', async () => {
      await http().post(`${P}/admin/completed-projects`).send(body).expect(401);
      await http().post(`${P}/admin/completed-projects`).set(auth(customers[0])).send(body).expect(403);
      await http()
        .post(`${P}/admin/completed-projects`)
        .set(auth(admin))
        .send({ ...body, images: ['javascript:alert(1)'] })
        .expect(400);
      await http()
        .post(`${P}/admin/completed-projects`)
        .set(auth(admin))
        .send({ ...body, images: [], isPublished: true })
        .expect(400);

      draftId = (await http().post(`${P}/admin/completed-projects`).set(auth(admin)).send(body).expect(201)).body.id;
      publishedId = (
        await http()
          .post(`${P}/admin/completed-projects`)
          .set(auth(admin))
          .send({ ...body, title: 'Hospital', sortOrder: 1 })
          .expect(201)
      ).body.id;
      await http()
        .patch(`${P}/admin/completed-projects/${publishedId}`)
        .set(auth(admin))
        .send({ isPublished: true })
        .expect(200);

      const all = await http().get(`${P}/admin/completed-projects`).set(auth(admin)).expect(200);
      expect(all.body).toHaveLength(2);
    });

    it('public endpoints expose published projects only', async () => {
      const res = await http().get(`${P}/client/completed-projects`).expect(200);
      expect(res.body.total).toBe(1);
      expect(res.body.items[0].id).toBe(publishedId);
      expect(res.body.items[0]).not.toHaveProperty('isPublished');
      await http().get(`${P}/client/completed-projects/${publishedId}`).expect(200);
      await http().get(`${P}/client/completed-projects/${draftId}`).expect(404);
    });

    it('admin can delete', async () => {
      await http().delete(`${P}/admin/completed-projects/${draftId}`).set(auth(admin)).expect(200);
      await http().delete(`${P}/admin/completed-projects/${draftId}`).set(auth(admin)).expect(404);
    });
  });
});
