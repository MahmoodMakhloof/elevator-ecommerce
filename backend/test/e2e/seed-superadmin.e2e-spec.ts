import { INestApplication } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { truncateAll } from '../helpers/db.helper';
import { resolveSuperAdminEmail, seedSuperAdmin } from '../../prisma/seed-superadmin';

/**
 * The seeded superadmin is the account that bootstraps every other admin, so
 * the parts that matter are: it exists, it carries the flag, and re-seeding a
 * live database never hands an old password back to whoever knew it.
 */
describe('seed-superadmin (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof getPrisma>;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = getPrisma(app);
    await truncateAll(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  afterEach(async () => {
    await prisma.user.deleteMany({ where: { role: 'ADMIN' } });
  });

  describe('resolveSuperAdminEmail', () => {
    it('falls back to the platform admin address', () => {
      expect(resolveSuperAdminEmail({})).toBe('admin@montralift.com');
    });

    it('honours SUPERADMIN_EMAIL, normalised', () => {
      expect(resolveSuperAdminEmail({ SUPERADMIN_EMAIL: '  Owner@Montralift.COM ' })).toBe(
        'owner@montralift.com',
      );
    });

    it('ignores a blank override rather than seeding an empty email', () => {
      expect(resolveSuperAdminEmail({ SUPERADMIN_EMAIL: '   ' })).toBe('admin@montralift.com');
    });
  });

  describe('off production', () => {
    it('creates an active admin carrying the superadmin flag', async () => {
      const result = await seedSuperAdmin(prisma, { ADMIN_SEED_PASSWORD: 'dev-password-1234' });

      expect(result).toMatchObject({
        email: 'admin@montralift.com',
        role: 'ADMIN',
        isActive: true,
        isSuperAdmin: true,
      });

      const stored = await prisma.user.findUniqueOrThrow({
        where: { email: 'admin@montralift.com' },
      });
      expect(await bcrypt.compare('dev-password-1234', stored.password)).toBe(true);
    });

    it('promotes the existing seeded admin instead of creating a second one', async () => {
      await prisma.user.create({
        data: {
          email: 'admin@montralift.com',
          password: await bcrypt.hash('whatever', 4),
          name: 'Admin User',
          role: 'ADMIN',
          isActive: true,
        },
      });

      await seedSuperAdmin(prisma, { ADMIN_SEED_PASSWORD: 'dev-password-1234' });

      const admins = await prisma.user.findMany({ where: { email: 'admin@montralift.com' } });
      expect(admins).toHaveLength(1);
      expect(admins[0].isSuperAdmin).toBe(true);
    });

    it('reactivates a superadmin that someone had disabled', async () => {
      await prisma.user.create({
        data: {
          email: 'admin@montralift.com',
          password: await bcrypt.hash('whatever', 4),
          name: 'Admin User',
          role: 'ADMIN',
          isActive: false,
        },
      });

      await seedSuperAdmin(prisma, { ADMIN_SEED_PASSWORD: 'dev-password-1234' });

      const restored = await prisma.user.findUniqueOrThrow({
        where: { email: 'admin@montralift.com' },
      });
      expect(restored.isActive).toBe(true);
    });

    it('seeds the address named by SUPERADMIN_EMAIL', async () => {
      await seedSuperAdmin(prisma, {
        SUPERADMIN_EMAIL: 'owner@montralift.com',
        ADMIN_SEED_PASSWORD: 'dev-password-1234',
      });

      const owner = await prisma.user.findUniqueOrThrow({
        where: { email: 'owner@montralift.com' },
      });
      expect(owner.isSuperAdmin).toBe(true);
    });

    it('refuses to promote an address that belongs to a non-admin', async () => {
      const customer = await prisma.user.create({
        data: {
          email: 'buyer@example.com',
          password: await bcrypt.hash('whatever', 4),
          name: 'Buyer',
          role: 'CUSTOMER',
          isActive: true,
        },
      });

      await expect(
        seedSuperAdmin(prisma, {
          SUPERADMIN_EMAIL: 'buyer@example.com',
          ADMIN_SEED_PASSWORD: 'dev-password-1234',
        }),
      ).rejects.toThrow(/CUSTOMER/);

      const untouched = await prisma.user.findUniqueOrThrow({ where: { id: customer.id } });
      expect(untouched.role).toBe('CUSTOMER');
      expect(untouched.isSuperAdmin).toBe(false);

      await prisma.user.delete({ where: { id: customer.id } });
    });
  });

  describe('in production', () => {
    const PROD = { NODE_ENV: 'production' };

    it('refuses to seed a well-known password', async () => {
      await expect(seedSuperAdmin(prisma, PROD)).rejects.toThrow(/ADMIN_SEED_PASSWORD/);
      expect(await prisma.user.count({ where: { role: 'ADMIN' } })).toBe(0);
    });

    it('creates the superadmin with the supplied password', async () => {
      await seedSuperAdmin(prisma, { ...PROD, ADMIN_SEED_PASSWORD: 'a-real-strong-secret' });

      const stored = await prisma.user.findUniqueOrThrow({
        where: { email: 'admin@montralift.com' },
      });
      expect(stored.isSuperAdmin).toBe(true);
      expect(await bcrypt.compare('a-real-strong-secret', stored.password)).toBe(true);
    });

    it('never overwrites a rotated password on a re-seed', async () => {
      await prisma.user.create({
        data: {
          email: 'admin@montralift.com',
          password: await bcrypt.hash('rotated-after-deploy', 4),
          name: 'Admin User',
          role: 'ADMIN',
          isActive: true,
        },
      });

      await seedSuperAdmin(prisma, { ...PROD, ADMIN_SEED_PASSWORD: 'the-old-seed-password' });

      const stored = await prisma.user.findUniqueOrThrow({
        where: { email: 'admin@montralift.com' },
      });
      // The flag is granted, but the password the operator rotated to stands.
      expect(stored.isSuperAdmin).toBe(true);
      expect(await bcrypt.compare('rotated-after-deploy', stored.password)).toBe(true);
      expect(await bcrypt.compare('the-old-seed-password', stored.password)).toBe(false);
    });
  });
});
