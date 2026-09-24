import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';
const NIL = '00000000-0000-0000-0000-000000000000';

describe('Banners (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  let customer: TestActor;
  let activeBannerId: string;
  let inactiveBannerId: string;

  beforeAll(async () => {
    app = await createTestApp();
    const prisma = getPrisma(app);
    await truncateAll(prisma);
    admin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER');

    const active = await prisma.banner.create({
      data: {
        title: 'Active banner',
        image: 'https://cdn.test/active.png',
        order: 2,
        isActive: true,
      },
    });
    activeBannerId = active.id;

    const inactive = await prisma.banner.create({
      data: {
        title: 'Inactive banner',
        image: 'https://cdn.test/inactive.png',
        order: 1,
        isActive: false,
      },
    });
    inactiveBannerId = inactive.id;
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  describe('GET /banners (public)', () => {
    it('200: unauthenticated read returns all banners ordered by `order` asc', async () => {
      const res = await http().get(`${P}/banners`).expect(200);

      const ids = res.body.map((b: any) => b.id);
      expect(ids).toEqual(expect.arrayContaining([activeBannerId, inactiveBannerId]));

      // order asc: inactive (order 1) precedes active (order 2)
      const orders = res.body.map((b: any) => b.order);
      expect(orders).toEqual([...orders].sort((a, b) => a - b));
    });

    it('200: activeOnly=true hides inactive banners', async () => {
      const res = await http().get(`${P}/banners?activeOnly=true`).expect(200);

      const ids = res.body.map((b: any) => b.id);
      expect(ids).toContain(activeBannerId);
      expect(ids).not.toContain(inactiveBannerId);
      for (const b of res.body) expect(b.isActive).toBe(true);
    });
  });

  describe('GET /banners/:id (public)', () => {
    it('200: returns a banner by id without auth', async () => {
      const res = await http().get(`${P}/banners/${activeBannerId}`).expect(200);
      expect(res.body).toMatchObject({
        id: activeBannerId,
        title: 'Active banner',
        image: 'https://cdn.test/active.png',
        isActive: true,
      });
    });

    it('404: nonexistent banner', async () => {
      await http().get(`${P}/banners/${NIL}`).expect(404);
    });
  });

  describe('POST /banners (admin only)', () => {
    const valid = {
      title: 'New banner',
      image: 'https://cdn.test/new.png',
      link: 'https://montralift.com/sale',
    };

    it('401: without token', async () => {
      await http().post(`${P}/banners`).send(valid).expect(401);
    });

    it('403: CUSTOMER cannot create', async () => {
      await http().post(`${P}/banners`).set(auth(customer)).send(valid).expect(403);
    });

    it('400: missing title', async () => {
      await http()
        .post(`${P}/banners`)
        .set(auth(admin))
        .send({ image: 'https://cdn.test/x.png' })
        .expect(400);
    });

    it('400: missing image', async () => {
      await http()
        .post(`${P}/banners`)
        .set(auth(admin))
        .send({ title: 'no image' })
        .expect(400);
    });

    it('400: link must be a URL', async () => {
      await http()
        .post(`${P}/banners`)
        .set(auth(admin))
        .send({ ...valid, link: 'not-a-url' })
        .expect(400);
    });

    it('201: creates with defaults order=0 and isActive=true', async () => {
      const res = await http()
        .post(`${P}/banners`)
        .set(auth(admin))
        .send(valid)
        .expect(201);

      expect(res.body).toMatchObject({
        title: 'New banner',
        image: 'https://cdn.test/new.png',
        link: 'https://montralift.com/sale',
        order: 0,
        isActive: true,
      });

      const db = await getPrisma(app).banner.findUnique({ where: { id: res.body.id } });
      expect(db).not.toBeNull();
    });

    it('400: unknown service key is rejected', async () => {
      await http()
        .post(`${P}/banners`)
        .set(auth(admin))
        .send({ ...valid, services: ['PARTS', 'SPACESHIP'] })
        .expect(400);
    });

    it('400: duplicate service keys are rejected', async () => {
      await http()
        .post(`${P}/banners`)
        .set(auth(admin))
        .send({ ...valid, services: ['PARTS', 'PARTS'] })
        .expect(400);
    });

    it('201: persists eyebrow and services in the chosen order', async () => {
      const res = await http()
        .post(`${P}/banners`)
        .set(auth(admin))
        .send({
          ...valid,
          eyebrowAr: 'الطريقة الذكية',
          services: ['MAINTENANCE', 'CABIN', 'PARTS'],
        })
        .expect(201);

      expect(res.body).toMatchObject({
        eyebrowAr: 'الطريقة الذكية',
        services: ['MAINTENANCE', 'CABIN', 'PARTS'],
      });
    });

    it('201: services stays null when omitted (client falls back to its default)', async () => {
      const res = await http().post(`${P}/banners`).set(auth(admin)).send(valid).expect(201);
      expect(res.body.services).toBeNull();
    });
  });

  describe('PATCH /banners/:id (admin only)', () => {
    it('401: without token', async () => {
      await http().patch(`${P}/banners/${activeBannerId}`).send({ title: 'x' }).expect(401);
    });

    it('403: CUSTOMER cannot update', async () => {
      await http()
        .patch(`${P}/banners/${activeBannerId}`)
        .set(auth(customer))
        .send({ title: 'x' })
        .expect(403);
    });

    it('404: nonexistent banner', async () => {
      await http()
        .patch(`${P}/banners/${NIL}`)
        .set(auth(admin))
        .send({ title: 'x' })
        .expect(404);
    });

    it('400: non-integer order is rejected', async () => {
      await http()
        .patch(`${P}/banners/${activeBannerId}`)
        .set(auth(admin))
        .send({ order: 1.5 })
        .expect(400);
    });

    it('200: admin updates fields and persists them', async () => {
      const res = await http()
        .patch(`${P}/banners/${activeBannerId}`)
        .set(auth(admin))
        .send({ titleAr: 'لافتة', order: 7 })
        .expect(200);

      expect(res.body).toMatchObject({ id: activeBannerId, titleAr: 'لافتة', order: 7 });

      const db = await getPrisma(app).banner.findUnique({ where: { id: activeBannerId } });
      expect(db!.order).toBe(7);
      expect(db!.titleAr).toBe('لافتة');
    });
  });

  describe('DELETE /banners/:id (admin only)', () => {
    it('401: without token', async () => {
      await http().delete(`${P}/banners/${inactiveBannerId}`).expect(401);
    });

    it('403: CUSTOMER cannot delete', async () => {
      await http()
        .delete(`${P}/banners/${inactiveBannerId}`)
        .set(auth(customer))
        .expect(403);
    });

    it('404: nonexistent banner', async () => {
      await http().delete(`${P}/banners/${NIL}`).set(auth(admin)).expect(404);
    });

    it('200: admin deletes; banner is gone afterwards', async () => {
      const res = await http()
        .delete(`${P}/banners/${inactiveBannerId}`)
        .set(auth(admin))
        .expect(200);
      expect(res.body.message).toMatch(/deleted/i);

      await http().get(`${P}/banners/${inactiveBannerId}`).expect(404);
    });
  });
});
