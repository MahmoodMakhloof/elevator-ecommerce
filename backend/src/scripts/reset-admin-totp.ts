import { PrismaClient } from '@prisma/client';

/**
 * Break-glass: clears an admin's two-factor from the server shell (lost
 * authenticator AND recovery codes). The panel's own reset is superadmin-only
 * and cannot reset yourself, so the sole superadmin recovers through here.
 * Shell access to the server is the trust boundary, as for grant-superadmin.
 *
 *   node dist/scripts/reset-admin-totp.js admin@example.com
 *
 * Ends the admin's sessions (tokenVersion bump) and leaves an activity-log row.
 */
export async function resetAdminTotp(prisma: PrismaClient, email: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw new Error(`No user found with email ${email}`);
  if (user.role !== 'ADMIN') throw new Error(`${email} has role ${user.role}; two-factor is for ADMIN accounts.`);

  await prisma.$transaction([
    prisma.totpRecoveryCode.deleteMany({ where: { userId: user.id } }),
    prisma.user.update({
      where: { id: user.id },
      data: { totpSecret: null, totpEnabledAt: null, totpLastStep: null, tokenVersion: { increment: 1 } },
    }),
    prisma.activityLog.create({
      data: {
        userId: user.id,
        type: 'USER_UPDATED',
        entityType: 'user',
        entityId: user.id,
        action: 'totp_reset',
        description: `Two-factor authentication reset from the server shell for ${email}`,
        metadata: { via: 'shell-script' },
      },
    }),
  ]);
  return { email: user.email, hadTotp: !!user.totpEnabledAt || !!user.totpSecret };
}

async function main() {
  const [email] = process.argv.slice(2);
  if (!email) {
    console.error('Usage: node dist/scripts/reset-admin-totp.js <admin-email>');
    process.exit(1);
  }
  const prisma = new PrismaClient();
  try {
    const r = await resetAdminTotp(prisma, email);
    console.log(`Two-factor cleared for ${r.email} (had it: ${r.hadTotp}). Their sessions are ended.`);
  } catch (error) {
    console.error(String(error instanceof Error ? error.message : error));
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  void main();
}
