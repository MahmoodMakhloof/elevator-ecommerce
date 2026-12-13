import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { isWellKnownSeedPassword } from './seed-guard';

type Env = Record<string, string | undefined>;

/** The address that owns the platform when nothing else is configured. */
export const DEFAULT_SUPERADMIN_EMAIL = 'admin@montralift.com';

/** Pure — no I/O. Testable without a database. */
export const resolveSuperAdminEmail = (env: Env): string => {
  const configured = env.SUPERADMIN_EMAIL?.trim().toLowerCase();
  return configured || DEFAULT_SUPERADMIN_EMAIL;
};

const SELECT = {
  id: true,
  email: true,
  name: true,
  role: true,
  isActive: true,
  isSuperAdmin: true,
} as const;

/**
 * Seeds the one account that can create every other admin.
 *
 * The superadmin flag is otherwise granted only by scripts/grant-superadmin.ts;
 * this is the bootstrap case, where there is nobody yet to grant it to. It runs
 * on every seed, so it has to be safe against a live database: in production it
 * adds the flag and leaves the password exactly as the operator last rotated it.
 */
export async function seedSuperAdmin(prisma: PrismaClient, env: Env = process.env) {
  const isProduction = env.NODE_ENV === 'production';
  const email = resolveSuperAdminEmail(env);
  const plainPassword = env.ADMIN_SEED_PASSWORD;

  if (isProduction && !plainPassword) {
    throw new Error(
      'Refusing to seed a default superadmin password in production. ' +
        'Set ADMIN_SEED_PASSWORD to a strong, unique value before seeding.',
    );
  }

  if (isProduction && isWellKnownSeedPassword(plainPassword)) {
    throw new Error(
      'Refusing to seed a well-known password for the superadmin in production. ' +
        'ADMIN_SEED_PASSWORD must be a strong, unique value.',
    );
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing && existing.role !== 'ADMIN') {
    // Same rule as scripts/grant-superadmin.ts: SuperAdminGuard needs the role
    // as well as the flag, so promoting a customer here would produce an
    // account that looks privileged and is not.
    throw new Error(
      `${email} already belongs to a ${existing.role}. The superadmin must be an ADMIN — ` +
        'pick a different SUPERADMIN_EMAIL.',
    );
  }

  const password = await bcrypt.hash(plainPassword || 'Admin@123', 12);

  return prisma.user.upsert({
    where: { email },
    // In production a re-seed must never hand the original seed password back
    // to anyone who once knew it, so only the flag and the active state are
    // reasserted there.
    update: isProduction
      ? { role: 'ADMIN', isActive: true, isSuperAdmin: true }
      : { role: 'ADMIN', isActive: true, isSuperAdmin: true, password },
    create: {
      email,
      password,
      name: 'Super Admin',
      phone: '+201234567890',
      role: 'ADMIN',
      isActive: true,
      isSuperAdmin: true,
    },
    select: SELECT,
  });
}
