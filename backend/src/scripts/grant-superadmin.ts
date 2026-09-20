import { PrismaClient } from '@prisma/client';

/**
 * Grants or revokes the superadmin flag.
 *
 * There is deliberately no HTTP endpoint for this. An admin-panel toggle would
 * mean a single compromised admin session could escalate itself to a privilege
 * that erases the platform; requiring shell access to the server keeps the two
 * separate.
 */
export async function setSuperAdmin(prisma: PrismaClient, email: string, grant: boolean) {
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    throw new Error(`No user found with email ${email}`);
  }
  // SuperAdminGuard requires role === 'ADMIN' as well as the flag, so setting
  // it on anyone else would produce a user who looks privileged and is not.
  if (user.role !== 'ADMIN') {
    throw new Error(
      `${email} has role ${user.role}. The superadmin flag only takes effect on an ADMIN.`,
    );
  }

  return prisma.user.update({
    where: { id: user.id },
    data: { isSuperAdmin: grant },
    select: { id: true, email: true, role: true, isSuperAdmin: true },
  });
}

async function main() {
  const [email, ...flags] = process.argv.slice(2);
  if (!email) {
    console.error('Usage: node dist/scripts/grant-superadmin.js <email> [--revoke]');
    process.exit(1);
  }
  const grant = !flags.includes('--revoke');

  const prisma = new PrismaClient();
  try {
    const user = await setSuperAdmin(prisma, email, grant);
    console.log(
      `${grant ? 'Granted' : 'Revoked'} superadmin for ${user.email} (isSuperAdmin=${user.isSuperAdmin})`,
    );
  } catch (error) {
    console.error(String(error instanceof Error ? error.message : error));
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Only run when invoked directly, so the spec can import setSuperAdmin freely.
if (require.main === module) {
  void main();
}
