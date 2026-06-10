import { PrismaClient } from '@prisma/client';

/**
 * WARNING for suite authors: truncateAll runs in beforeAll (once per suite),
 * NOT beforeEach. Tests within a suite share database state — they must be
 * order-independent or deliberately sequential. Never assume a clean DB per
 * test; only the start of the suite is clean.
 */

/** Truncate every table except _prisma_migrations. Call in beforeAll of each e2e suite. */
export async function truncateAll(prisma: PrismaClient): Promise<void> {
  // Alias guards against MySQL versions returning lowercase column names.
  const tables = await prisma.$queryRaw<Array<{ TABLE_NAME: string }>>`
    SELECT TABLE_NAME AS TABLE_NAME FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 0');
  try {
    for (const { TABLE_NAME } of tables) {
      await prisma.$executeRawUnsafe(`TRUNCATE TABLE \`${TABLE_NAME}\``);
    }
  } finally {
    // Pooled sessions outlive this call — never leave FK enforcement off.
    await prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 1');
  }
}
