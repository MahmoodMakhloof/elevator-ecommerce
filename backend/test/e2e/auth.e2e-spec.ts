import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, ACTOR_PASSWORD } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';

describe('Auth (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
    await truncateAll(getPrisma(app));
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  // ---------------------------------------------------------------
  // POST /auth/register
  // ---------------------------------------------------------------
  describe('POST /auth/register', () => {
    const payload = {
      name: 'Reg Customer',
      email: 'reg-customer@test.local',
      password: 'Password123!',
      phone: '+201234567890',
    };

    it('201: registers a customer, returns user (no password), session only in the cookie', async () => {
      const res = await http().post(`${P}/auth/register`).send(payload).expect(201);

      // The session is only in the httpOnly cookie, never echoed in the body.
      expect(res.body.token).toBeUndefined();
      expect(res.body.user).toMatchObject({
        email: payload.email,
        name: payload.name,
        role: 'CUSTOMER',
        isActive: true,
      });
      expect(res.body.user.id).toEqual(expect.any(String));
      expect(res.body.user.password).toBeUndefined();
    });

    it('409: duplicate email', async () => {
      await http().post(`${P}/auth/register`).send(payload).expect(409);
    });

    it('400: invalid email', async () => {
      await http()
        .post(`${P}/auth/register`)
        .send({ ...payload, email: 'not-an-email' })
        .expect(400);
    });

    it('400: password shorter than 6 chars', async () => {
      await http()
        .post(`${P}/auth/register`)
        .send({ ...payload, email: 'short-pass@test.local', password: '123' })
        .expect(400);
    });

    it('400: missing name', async () => {
      await http()
        .post(`${P}/auth/register`)
        .send({ email: 'no-name@test.local', password: 'Password123!' })
        .expect(400);
    });
  });

  // ---------------------------------------------------------------
  // POST /auth/register-trader
  // ---------------------------------------------------------------
  // Supplier and manufacturer accounts are created BY an admin, not by
  // self-signup — the trader portal has no register page. These endpoints are
  // therefore admin-only; leaving them public would let anyone self-onboard
  // with a single curl even though the UI is gone.
  describe('POST /auth/register-trader', () => {
    const payload = {
      name: 'Trader One',
      email: 'trader-one@test.local',
      password: 'Password123!',
      phone: '+201111111111',
      companyName: 'Trader One Parts Co',
    };

    it('401: anonymous callers cannot self-register as a supplier', async () => {
      await http().post(`${P}/auth/register-trader`).send(payload).expect(401);
    });

    it('403: a non-admin caller cannot create a supplier', async () => {
      const customer = await createActor(app, 'CUSTOMER');
      await http()
        .post(`${P}/auth/register-trader`)
        .set(auth(customer))
        .send(payload)
        .expect(403);
    });

    it('201: an admin creates a user with TRADER role + trader profile row', async () => {
      const admin = await createActor(app, 'ADMIN');
      const res = await http()
        .post(`${P}/auth/register-trader`)
        .set(auth(admin))
        .send(payload)
        .expect(201);

      // The session is only in the httpOnly cookie, never echoed in the body.
      expect(res.body.token).toBeUndefined();
      expect(res.body.user.role).toBe('TRADER');
      expect(res.body.user.password).toBeUndefined();
      expect(res.body.traderProfile).toMatchObject({
        companyName: 'Trader One Parts Co',
      });

      const profile = await getPrisma(app).traderProfile.findUnique({
        where: { userId: res.body.user.id },
      });
      expect(profile).not.toBeNull();
      // Service appends -timestamp on slug collisions; match prefix only.
      expect(profile!.companySlug).toMatch(/^trader-one-parts-co/);
      expect(profile!.isCabinManufacturer).toBe(false);
    });

    // The handler used to set a session cookie from the freshly minted token.
    // Now that only an admin can call it, that cookie lands in the ADMIN's own
    // slot — silently signing the admin in as the supplier they just created.
    it('does not replace the calling admin session with the new account', async () => {
      const admin = await createActor(app, 'ADMIN');
      const res = await http()
        .post(`${P}/auth/register-trader`)
        .set(auth(admin))
        .set('X-Montra-App', 'admin')
        .send({ ...payload, email: 'trader-no-clobber@test.local' })
        .expect(201);

      const setCookie = res.headers['set-cookie'] ?? [];
      const cookies = Array.isArray(setCookie) ? setCookie : [setCookie];
      expect(cookies.filter((c: string) => /montra_\w*token=/.test(c))).toEqual([]);
    });

    it('400: missing companyName', async () => {
      const admin = await createActor(app, 'ADMIN');
      await http()
        .post(`${P}/auth/register-trader`)
        .set(auth(admin))
        .send({
          name: 'Trader Two',
          email: 'trader-two@test.local',
          password: 'Password123!',
          phone: '+201111111112',
        })
        .expect(400);
    });
  });

  // ---------------------------------------------------------------
  // POST /auth/register-cabin-manufacturer
  // ---------------------------------------------------------------
  describe('POST /auth/register-cabin-manufacturer', () => {
    const payload = {
      name: 'Cabin Maker',
      email: 'cabin-maker@test.local',
      password: 'Password123!',
      phone: '+201222222222',
      companyName: 'Cabin Maker Co',
    };

    it('401: anonymous callers cannot self-register as a manufacturer', async () => {
      await http()
        .post(`${P}/auth/register-cabin-manufacturer`)
        .send(payload)
        .expect(401);
    });

    it('403: a non-admin caller cannot create a manufacturer', async () => {
      const trader = await createActor(app, 'TRADER');
      await http()
        .post(`${P}/auth/register-cabin-manufacturer`)
        .set(auth(trader))
        .send(payload)
        .expect(403);
    });

    it('201: an admin creates a user with CABIN_MANUFACTURER role + flagged profile', async () => {
      const admin = await createActor(app, 'ADMIN');
      const res = await http()
        .post(`${P}/auth/register-cabin-manufacturer`)
        .set(auth(admin))
        .send(payload)
        .expect(201);

      expect(res.body.user.role).toBe('CABIN_MANUFACTURER');
      const profile = await getPrisma(app).traderProfile.findUnique({
        where: { userId: res.body.user.id },
      });
      expect(profile).not.toBeNull();
      expect(profile!.isCabinManufacturer).toBe(true);
    });

    it('does not replace the calling admin session with the new account', async () => {
      const admin = await createActor(app, 'ADMIN');
      const res = await http()
        .post(`${P}/auth/register-cabin-manufacturer`)
        .set(auth(admin))
        .set('X-Montra-App', 'admin')
        .send({ ...payload, email: 'cabin-no-clobber@test.local' })
        .expect(201);

      const setCookie = res.headers['set-cookie'] ?? [];
      const cookies = Array.isArray(setCookie) ? setCookie : [setCookie];
      expect(cookies.filter((c: string) => /montra_\w*token=/.test(c))).toEqual([]);
    });
  });

  // ---------------------------------------------------------------
  // POST /auth/login
  // ---------------------------------------------------------------
  describe('POST /auth/login', () => {
    it('200: valid credentials return user; session only in the cookie', async () => {
      const actor = await createActor(app, 'CUSTOMER');
      const res = await http()
        .post(`${P}/auth/login`)
        .send({ email: actor.email, password: ACTOR_PASSWORD })
        .expect(200);

      // The session is only in the httpOnly cookie, never echoed in the body.
      expect(res.body.token).toBeUndefined();
      expect(res.body.user.email).toBe(actor.email);
      expect(res.body.user.password).toBeUndefined();
    });

    it('401: wrong password', async () => {
      const actor = await createActor(app, 'CUSTOMER');
      await http()
        .post(`${P}/auth/login`)
        .send({ email: actor.email, password: 'wrong-password' })
        .expect(401);
    });

    it('401: nonexistent email', async () => {
      await http()
        .post(`${P}/auth/login`)
        .send({ email: 'ghost@test.local', password: 'Password123!' })
        .expect(401);
    });

    it('401: deactivated user cannot login', async () => {
      const actor = await createActor(app, 'CUSTOMER', { isActive: false });
      await http()
        .post(`${P}/auth/login`)
        .send({ email: actor.email, password: ACTOR_PASSWORD })
        .expect(401);
    });
  });

  // ---------------------------------------------------------------
  // GET /auth/me
  // ---------------------------------------------------------------
  describe('GET /auth/me', () => {
    it('401: without token', async () => {
      await http().get(`${P}/auth/me`).expect(401);
    });

    it('401: with garbage token', async () => {
      await http()
        .get(`${P}/auth/me`)
        .set('Authorization', 'Bearer not.a.jwt')
        .expect(401);
    });

    it('200: valid token returns own profile without password', async () => {
      const actor = await createActor(app, 'CUSTOMER');
      const res = await http().get(`${P}/auth/me`).set(auth(actor)).expect(200);

      expect(res.body.email).toBe(actor.email);
      expect(res.body.id).toBe(actor.id);
      expect(res.body.password).toBeUndefined();
    });

    it('401: token of a since-deactivated user is rejected', async () => {
      const actor = await createActor(app, 'CUSTOMER');
      await getPrisma(app).user.update({
        where: { id: actor.id },
        data: { isActive: false },
      });
      await http().get(`${P}/auth/me`).set(auth(actor)).expect(401);
    });
  });

  // ---------------------------------------------------------------
  // PATCH /auth/me
  // ---------------------------------------------------------------
  describe('PATCH /auth/me', () => {
    it('401: without token', async () => {
      await http().patch(`${P}/auth/me`).send({ name: 'Nope' }).expect(401);
    });

    it('200: updates name', async () => {
      const actor = await createActor(app, 'CUSTOMER');
      const res = await http()
        .patch(`${P}/auth/me`)
        .set(auth(actor))
        .send({ name: 'Renamed User' })
        .expect(200);

      expect(res.body.name).toBe('Renamed User');
      expect(res.body.password).toBeUndefined();

      const dbUser = await getPrisma(app).user.findUnique({
        where: { id: actor.id },
      });
      expect(dbUser!.name).toBe('Renamed User');
    });

    it('409: cannot take another user email', async () => {
      const a = await createActor(app, 'CUSTOMER');
      const b = await createActor(app, 'CUSTOMER');
      await http()
        .patch(`${P}/auth/me`)
        .set(auth(a))
        .send({ email: b.email, currentPassword: ACTOR_PASSWORD })
        .expect(409);
    });

    it('400: changing email without currentPassword', async () => {
      const a = await createActor(app, 'CUSTOMER');
      await http()
        .patch(`${P}/auth/me`)
        .set(auth(a))
        .send({ email: `new-${a.id}@test.local` })
        .expect(400);
    });

    it('400: changing email with a wrong currentPassword', async () => {
      const a = await createActor(app, 'CUSTOMER');
      await http()
        .patch(`${P}/auth/me`)
        .set(auth(a))
        .send({ email: `new-${a.id}@test.local`, currentPassword: 'wrong-password' })
        .expect(400);
    });

    it('200: email change with password revokes old tokens and returns safe fields only', async () => {
      const a = await createActor(app, 'CUSTOMER');
      const res = await http()
        .patch(`${P}/auth/me`)
        .set(auth(a))
        .send({ email: `changed-${a.id}@test.local`, currentPassword: ACTOR_PASSWORD })
        .expect(200);

      expect(res.body.email).toBe(`changed-${a.id}@test.local`);
      for (const k of ['password', 'passwordResetToken', 'tokenVersion', 'isSuperAdmin']) {
        expect(res.body[k]).toBeUndefined();
      }
      expect((res.headers['set-cookie'] ?? []).length).toBeGreaterThan(0);
      // The pre-change token is revoked.
      await http().get(`${P}/auth/me`).set(auth(a)).expect(401);
    });

    it('200: resending the unchanged email needs no password', async () => {
      const a = await createActor(app, 'CUSTOMER');
      await http()
        .patch(`${P}/auth/me`)
        .set(auth(a))
        .send({ name: 'Same Email', email: a.email })
        .expect(200);
    });
  });

  // ---------------------------------------------------------------
  // POST /auth/logout
  // ---------------------------------------------------------------
  describe('POST /auth/logout (server-side revocation)', () => {
    it('revokes the presented token', async () => {
      const a = await createActor(app, 'CUSTOMER', { tokenVersion: 0 });
      await http().get(`${P}/auth/me`).set(auth(a)).expect(200);
      await http().post(`${P}/auth/logout`).set(auth(a)).expect(200);
      await http().get(`${P}/auth/me`).set(auth(a)).expect(401);
    });

    it('still succeeds without any token', async () => {
      await http().post(`${P}/auth/logout`).expect(200);
    });
  });

  // ---------------------------------------------------------------
  // PATCH /auth/change-password
  // ---------------------------------------------------------------
  describe('PATCH /auth/change-password', () => {
    it('200: changes password; old stops working, new works', async () => {
      const actor = await createActor(app, 'CUSTOMER');
      const newPassword = 'NewPassword456!';

      await http()
        .patch(`${P}/auth/change-password`)
        .set(auth(actor))
        .send({ currentPassword: ACTOR_PASSWORD, newPassword })
        .expect(200);

      // Old password no longer valid.
      await http()
        .post(`${P}/auth/login`)
        .send({ email: actor.email, password: ACTOR_PASSWORD })
        .expect(401);

      // New password works.
      await http()
        .post(`${P}/auth/login`)
        .send({ email: actor.email, password: newPassword })
        .expect(200);
    });

    it('401: wrong current password', async () => {
      const actor = await createActor(app, 'CUSTOMER');
      await http()
        .patch(`${P}/auth/change-password`)
        .set(auth(actor))
        .send({ currentPassword: 'totally-wrong', newPassword: 'NewPassword456!' })
        .expect(401);
    });

    it('400: new password too short', async () => {
      const actor = await createActor(app, 'CUSTOMER');
      await http()
        .patch(`${P}/auth/change-password`)
        .set(auth(actor))
        .send({ currentPassword: ACTOR_PASSWORD, newPassword: '123' })
        .expect(400);
    });

    it('401: without token', async () => {
      await http()
        .patch(`${P}/auth/change-password`)
        .send({ currentPassword: 'x', newPassword: 'Password123!' })
        .expect(401);
    });
  });
});
