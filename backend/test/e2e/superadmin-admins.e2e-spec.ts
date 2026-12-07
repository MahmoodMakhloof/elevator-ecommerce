import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';

/**
 * Admin-account management is the one place where admins are created and
 * disabled through the UI. It sits behind SuperAdminGuard because an ordinary
 * admin minting another admin is privilege escalation with no audit trail.
 */
describe('Superadmin — admin accounts (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;
  let superadmin: TestActor;
  let plainAdmin: TestActor;
  let customer: TestActor;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
    superadmin = await createActor(app, 'ADMIN', { isSuperAdmin: true });
    plainAdmin = await createActor(app, 'ADMIN');
    customer = await createActor(app, 'CUSTOMER');
  });

  afterAll(async () => {
    await app.close();
  });

  const newAdmin = (over: Record<string, unknown> = {}) => ({
    name: 'New Admin',
    email: `made-${Math.random().toString(36).slice(2)}@test.local`,
    phone: '+201000000001',
    password: 'S3cure-Admin-Pass',
    ...over,
  });

  describe('the flag, not the role, is the gate', () => {
    it('refuses an ordinary admin the list', async () => {
      await request(app.getHttpServer())
        .get(`${P}/superadmin/admins`)
        .set(auth(plainAdmin))
        .expect(403);
    });

    it('refuses an ordinary admin the creation of another admin', async () => {
      await request(app.getHttpServer())
        .post(`${P}/superadmin/admins`)
        .set(auth(plainAdmin))
        .send(newAdmin())
        .expect(403);
    });

    it('refuses an ordinary admin the deactivation of another admin', async () => {
      await request(app.getHttpServer())
        .patch(`${P}/superadmin/admins/${superadmin.id}/status`)
        .set(auth(plainAdmin))
        .send({ isActive: false })
        .expect(403);
    });

    it('refuses an unauthenticated caller', async () => {
      await request(app.getHttpServer()).get(`${P}/superadmin/admins`).expect(401);
    });
  });

  describe('listing', () => {
    it('returns the admins only — never customers or traders', async () => {
      const res = await request(app.getHttpServer())
        .get(`${P}/superadmin/admins`)
        .set(auth(superadmin))
        .expect(200);

      const emails = res.body.map((a: any) => a.email);
      expect(emails).toContain(superadmin.email);
      expect(emails).toContain(plainAdmin.email);
      expect(emails).not.toContain(customer.email);
      expect(res.body.every((a: any) => a.role === 'ADMIN')).toBe(true);
    });

    it('never discloses password hashes or reset tokens', async () => {
      const res = await request(app.getHttpServer())
        .get(`${P}/superadmin/admins`)
        .set(auth(superadmin))
        .expect(200);

      for (const admin of res.body) {
        expect(admin).not.toHaveProperty('password');
        expect(admin).not.toHaveProperty('passwordResetToken');
      }
    });

    it('marks which admins hold the superadmin flag', async () => {
      const res = await request(app.getHttpServer())
        .get(`${P}/superadmin/admins`)
        .set(auth(superadmin))
        .expect(200);

      const me = res.body.find((a: any) => a.email === superadmin.email);
      const other = res.body.find((a: any) => a.email === plainAdmin.email);
      expect(me.isSuperAdmin).toBe(true);
      expect(other.isSuperAdmin).toBe(false);
    });
  });

  describe('creating an admin', () => {
    it('creates an active ADMIN who can actually sign in with the given password', async () => {
      const payload = newAdmin();

      const res = await request(app.getHttpServer())
        .post(`${P}/superadmin/admins`)
        .set(auth(superadmin))
        .send(payload)
        .expect(201);

      expect(res.body).toMatchObject({
        email: payload.email,
        name: payload.name,
        role: 'ADMIN',
        isActive: true,
        isSuperAdmin: false,
      });
      expect(res.body).not.toHaveProperty('password');

      // The account is real: it authenticates against the stored hash.
      await request(app.getHttpServer())
        .post(`${P}/auth/login`)
        .send({ email: payload.email, password: payload.password })
        .expect(200);
    });

    it('never grants the superadmin flag, even when asked to', async () => {
      // The flag is granted only by scripts/grant-superadmin.ts. The DTO has no
      // such field, so a smuggled one is rejected outright rather than ignored.
      await request(app.getHttpServer())
        .post(`${P}/superadmin/admins`)
        .set(auth(superadmin))
        .send(newAdmin({ isSuperAdmin: true }))
        .expect(400);
    });

    it('never lets the caller pick a role other than ADMIN', async () => {
      await request(app.getHttpServer())
        .post(`${P}/superadmin/admins`)
        .set(auth(superadmin))
        .send(newAdmin({ role: 'TRADER' }))
        .expect(400);
    });

    it('rejects an email already taken by a non-admin user', async () => {
      // Uniqueness is on users, not on admins — colliding with a customer
      // would blow up on the unique index with a 500 instead of a 409.
      await request(app.getHttpServer())
        .post(`${P}/superadmin/admins`)
        .set(auth(superadmin))
        .send(newAdmin({ email: customer.email }))
        .expect(409);
    });

    it('rejects a duplicate admin email', async () => {
      await request(app.getHttpServer())
        .post(`${P}/superadmin/admins`)
        .set(auth(superadmin))
        .send(newAdmin({ email: plainAdmin.email }))
        .expect(409);
    });

    it('rejects a password too short to protect a platform-wide account', async () => {
      await request(app.getHttpServer())
        .post(`${P}/superadmin/admins`)
        .set(auth(superadmin))
        .send(newAdmin({ password: 'short' }))
        .expect(400);
    });

    it('records the creation in the activity log', async () => {
      const payload = newAdmin();
      const res = await request(app.getHttpServer())
        .post(`${P}/superadmin/admins`)
        .set(auth(superadmin))
        .send(payload)
        .expect(201);

      const logs = await prisma.activityLog.findMany({
        where: { entityId: res.body.id },
      });
      expect(logs.length).toBeGreaterThan(0);
      expect(logs[0].userId).toBe(superadmin.id);
    });
  });

  describe('deactivating an admin', () => {
    it('locks the account out immediately, not at token expiry', async () => {
      const victim = await createActor(app, 'ADMIN');

      // Their token works before.
      await request(app.getHttpServer())
        .get(`${P}/users/profile`)
        .set(auth(victim))
        .expect(200);

      await request(app.getHttpServer())
        .patch(`${P}/superadmin/admins/${victim.id}/status`)
        .set(auth(superadmin))
        .send({ isActive: false })
        .expect(200);

      await request(app.getHttpServer())
        .get(`${P}/users/profile`)
        .set(auth(victim))
        .expect(401);
    });

    it('keeps the pre-deactivation token dead after the account is restored', async () => {
      const victim = await createActor(app, 'ADMIN');

      await request(app.getHttpServer())
        .patch(`${P}/superadmin/admins/${victim.id}/status`)
        .set(auth(superadmin))
        .send({ isActive: false })
        .expect(200);

      await request(app.getHttpServer())
        .patch(`${P}/superadmin/admins/${victim.id}/status`)
        .set(auth(superadmin))
        .send({ isActive: true })
        .expect(200);

      const restored = await prisma.user.findUniqueOrThrow({ where: { id: victim.id } });
      expect(restored.isActive).toBe(true);

      // Revocation is what makes deactivation a real kill switch: the token
      // handed out before it must never work again.
      await request(app.getHttpServer())
        .get(`${P}/users/profile`)
        .set(auth(victim))
        .expect(401);
    });

    it('refuses to let a superadmin lock themselves out', async () => {
      await request(app.getHttpServer())
        .patch(`${P}/superadmin/admins/${superadmin.id}/status`)
        .set(auth(superadmin))
        .send({ isActive: false })
        .expect(400);

      const me = await prisma.user.findUniqueOrThrow({ where: { id: superadmin.id } });
      expect(me.isActive).toBe(true);
    });

    it('refuses to deactivate the last active superadmin', async () => {
      const second = await createActor(app, 'ADMIN', { isSuperAdmin: true });

      // Two active superadmins: taking one down is allowed (break-glass for a
      // compromised account).
      await request(app.getHttpServer())
        .patch(`${P}/superadmin/admins/${second.id}/status`)
        .set(auth(superadmin))
        .send({ isActive: false })
        .expect(200);

      // Now only the caller is left, and they may not be removed either.
      await request(app.getHttpServer())
        .patch(`${P}/superadmin/admins/${superadmin.id}/status`)
        .set(auth(superadmin))
        .send({ isActive: false })
        .expect(400);

      // Restore for the tests that follow.
      await prisma.user.update({ where: { id: second.id }, data: { isActive: true } });
    });

    it('refuses to touch a user who is not an admin', async () => {
      await request(app.getHttpServer())
        .patch(`${P}/superadmin/admins/${customer.id}/status`)
        .set(auth(superadmin))
        .send({ isActive: false })
        .expect(404);

      const untouched = await prisma.user.findUniqueOrThrow({ where: { id: customer.id } });
      expect(untouched.isActive).toBe(true);
    });

    it('404s on an unknown id', async () => {
      await request(app.getHttpServer())
        .patch(`${P}/superadmin/admins/does-not-exist/status`)
        .set(auth(superadmin))
        .send({ isActive: false })
        .expect(404);
    });

    it('records the status change in the activity log', async () => {
      const victim = await createActor(app, 'ADMIN');

      await request(app.getHttpServer())
        .patch(`${P}/superadmin/admins/${victim.id}/status`)
        .set(auth(superadmin))
        .send({ isActive: false })
        .expect(200);

      const logs = await prisma.activityLog.findMany({ where: { entityId: victim.id } });
      expect(logs.length).toBeGreaterThan(0);
    });
  });

  describe('the old escalation path is closed', () => {
    it('stops an ordinary admin from promoting a customer to ADMIN', async () => {
      const target = await createActor(app, 'CUSTOMER');

      await request(app.getHttpServer())
        .patch(`${P}/users/${target.id}`)
        .set(auth(plainAdmin))
        .send({ role: 'ADMIN' })
        .expect(403);

      const untouched = await prisma.user.findUniqueOrThrow({ where: { id: target.id } });
      expect(untouched.role).toBe('CUSTOMER');
    });

    it('stops an ordinary admin from demoting an existing admin', async () => {
      const target = await createActor(app, 'ADMIN');

      await request(app.getHttpServer())
        .patch(`${P}/users/${target.id}`)
        .set(auth(plainAdmin))
        .send({ role: 'CUSTOMER' })
        .expect(403);

      const untouched = await prisma.user.findUniqueOrThrow({ where: { id: target.id } });
      expect(untouched.role).toBe('ADMIN');
    });

    it('stops an ordinary admin from deactivating a fellow admin', async () => {
      const target = await createActor(app, 'ADMIN');

      await request(app.getHttpServer())
        .patch(`${P}/users/${target.id}`)
        .set(auth(plainAdmin))
        .send({ isActive: false })
        .expect(403);

      const untouched = await prisma.user.findUniqueOrThrow({ where: { id: target.id } });
      expect(untouched.isActive).toBe(true);
    });

    it('still lets an ordinary admin deactivate a customer', async () => {
      const target = await createActor(app, 'CUSTOMER');

      await request(app.getHttpServer())
        .patch(`${P}/users/${target.id}`)
        .set(auth(plainAdmin))
        .send({ isActive: false })
        .expect(200);

      const updated = await prisma.user.findUniqueOrThrow({ where: { id: target.id } });
      expect(updated.isActive).toBe(false);
    });

    // Security audit 2026-12-07: FINANCE moves money, so only a superadmin grants it.
    it('an ordinary admin can no longer grant FINANCE', async () => {
      const target = await createActor(app, 'CUSTOMER');

      await request(app.getHttpServer())
        .patch(`${P}/users/${target.id}`)
        .set(auth(plainAdmin))
        .send({ role: 'FINANCE' })
        .expect(403);

      const updated = await prisma.user.findUniqueOrThrow({ where: { id: target.id } });
      expect(updated.role).toBe('CUSTOMER');
    });
  });
});
