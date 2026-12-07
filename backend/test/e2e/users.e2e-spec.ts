import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, ACTOR_PASSWORD, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';

describe('Users (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  let trader: TestActor;
  let customer: TestActor;

  beforeAll(async () => {
    app = await createTestApp();
    await truncateAll(getPrisma(app));
    admin = await createActor(app, 'ADMIN');
    trader = await createActor(app, 'TRADER');
    customer = await createActor(app, 'CUSTOMER');
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  // ---------------------------------------------------------------
  // GET /users/profile
  // ---------------------------------------------------------------
  describe('GET /users/profile', () => {
    it('401: without token', async () => {
      await http().get(`${P}/users/profile`).expect(401);
    });

    it('200: returns own profile without password', async () => {
      const res = await http()
        .get(`${P}/users/profile`)
        .set(auth(customer))
        .expect(200);

      expect(res.body).toMatchObject({
        id: customer.id,
        email: customer.email,
        role: 'CUSTOMER',
      });
      expect(res.body.password).toBeUndefined();
    });
  });

  // ---------------------------------------------------------------
  // GET /users (admin only)
  // ---------------------------------------------------------------
  describe('GET /users', () => {
    it('401: without token', async () => {
      await http().get(`${P}/users`).expect(401);
    });

    it('403: TRADER cannot list users', async () => {
      await http().get(`${P}/users`).set(auth(trader)).expect(403);
    });

    it('403: CUSTOMER cannot list users', async () => {
      await http().get(`${P}/users`).set(auth(customer)).expect(403);
    });

    it('200: ADMIN lists all users without password fields', async () => {
      const res = await http().get(`${P}/users`).set(auth(admin)).expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      const emails = res.body.map((u: any) => u.email);
      expect(emails).toEqual(
        expect.arrayContaining([admin.email, trader.email, customer.email]),
      );
      for (const u of res.body) {
        expect(u.password).toBeUndefined();
        expect(u.id).toEqual(expect.any(String));
        expect(typeof u.isActive).toBe('boolean');
      }
    });
  });

  // ---------------------------------------------------------------
  // GET /users/:id (admin only)
  // ---------------------------------------------------------------
  describe('GET /users/:id', () => {
    it('401: without token', async () => {
      await http().get(`${P}/users/${customer.id}`).expect(401);
    });

    it('403: CUSTOMER cannot read users by id', async () => {
      await http()
        .get(`${P}/users/${trader.id}`)
        .set(auth(customer))
        .expect(403);
    });

    it('404: nonexistent id', async () => {
      await http()
        .get(`${P}/users/00000000-0000-0000-0000-000000000000`)
        .set(auth(admin))
        .expect(404);
    });

    it('200: ADMIN reads a user by id', async () => {
      const res = await http()
        .get(`${P}/users/${customer.id}`)
        .set(auth(admin))
        .expect(200);

      expect(res.body).toMatchObject({
        id: customer.id,
        email: customer.email,
        isActive: true,
      });
      expect(res.body.password).toBeUndefined();
    });
  });

  // ---------------------------------------------------------------
  // PATCH /users/:id (admin only)
  // ---------------------------------------------------------------
  describe('PATCH /users/:id', () => {
    it('401: without token', async () => {
      await http()
        .patch(`${P}/users/${customer.id}`)
        .send({ isActive: false })
        .expect(401);
    });

    it('403: TRADER cannot update users', async () => {
      await http()
        .patch(`${P}/users/${customer.id}`)
        .set(auth(trader))
        .send({ isActive: false })
        .expect(403);
    });

    it('404: nonexistent id', async () => {
      await http()
        .patch(`${P}/users/00000000-0000-0000-0000-000000000000`)
        .set(auth(admin))
        .send({ isActive: false })
        .expect(404);
    });

    it('200: deactivation blocks that user from logging in', async () => {
      const victim = await createActor(app, 'CUSTOMER');

      // Sanity: can login before deactivation.
      await http()
        .post(`${P}/auth/login`)
        .send({ email: victim.email, password: ACTOR_PASSWORD })
        .expect(200);

      const res = await http()
        .patch(`${P}/users/${victim.id}`)
        .set(auth(admin))
        .send({ isActive: false })
        .expect(200);
      expect(res.body.isActive).toBe(false);

      // Deactivated: login rejected and existing token rejected.
      await http()
        .post(`${P}/auth/login`)
        .send({ email: victim.email, password: ACTOR_PASSWORD })
        .expect(401);
      await http().get(`${P}/users/profile`).set(auth(victim)).expect(401);
    });

    it('200: reactivation restores login', async () => {
      const victim = await createActor(app, 'CUSTOMER', { isActive: false });

      await http()
        .patch(`${P}/users/${victim.id}`)
        .set(auth(admin))
        .send({ isActive: true })
        .expect(200);

      await http()
        .post(`${P}/auth/login`)
        .send({ email: victim.email, password: ACTOR_PASSWORD })
        .expect(200);
    });

    // Security audit 2026-12-07: granting FINANCE is a superadmin decision.
    it('403: an ordinary admin cannot grant FINANCE', async () => {
      const target = await createActor(app, 'CUSTOMER');
      await http().patch(`${P}/users/${target.id}`).set(auth(admin)).send({ role: 'FINANCE' }).expect(403);
    });

    it('200: role change (by a superadmin) is persisted', async () => {
      const target = await createActor(app, 'CUSTOMER');
      const superadmin = await createActor(app, 'ADMIN', { isSuperAdmin: true });
      const res = await http()
        .patch(`${P}/users/${target.id}`)
        .set(auth(superadmin))
        .send({ role: 'FINANCE' })
        .expect(200);
      expect(res.body.role).toBe('FINANCE');

      const dbUser = await getPrisma(app).user.findUnique({
        where: { id: target.id },
      });
      expect(dbUser!.role).toBe('FINANCE');
    });

    // Admin accounts are the superadmin's business alone — see
    // superadmin-admins.e2e-spec.ts for the screen that replaced this path.
    it('403: this endpoint cannot mint an admin', async () => {
      const target = await createActor(app, 'CUSTOMER');
      await http()
        .patch(`${P}/users/${target.id}`)
        .set(auth(admin))
        .send({ role: 'ADMIN' })
        .expect(403);

      const dbUser = await getPrisma(app).user.findUnique({ where: { id: target.id } });
      expect(dbUser!.role).toBe('CUSTOMER');
    });

    // NOTE: users.controller.ts uses a plain TS interface (no DTO class), so
    // ValidationPipe does not validate this body. The 400 here comes from the
    // AllExceptionsFilter translating PrismaClientValidationError — correct
    // status, but worth hardening with a real DTO eventually.
    it('400: non-boolean isActive is rejected', async () => {
      const target = await createActor(app, 'CUSTOMER');
      await http()
        .patch(`${P}/users/${target.id}`)
        .set(auth(admin))
        .send({ isActive: 'definitely-not-a-boolean' })
        .expect(400);

      // And it must not have corrupted the row.
      const dbUser = await getPrisma(app).user.findUnique({
        where: { id: target.id },
      });
      expect(dbUser!.isActive).toBe(true);
    });
  });
});
