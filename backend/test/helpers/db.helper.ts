import { PrismaClient } from '@prisma/client';
import { assertDisposableDatabaseName } from './test-db-guard';
import { seedGeoCountries } from './geo.fixtures';

/**
 * WARNING for suite authors: truncateAll runs in beforeAll (once per suite),
 * NOT beforeEach. Tests within a suite share database state — they must be
 * order-independent or deliberately sequential. Never assume a clean DB per
 * test; only the start of the suite is clean.
 */

/** Truncate every table except _prisma_migrations. Call in beforeAll of each e2e suite. */
export async function truncateAll(prisma: PrismaClient): Promise<void> {
  // Ask the server, not the env: the client may have been built with any URL.
  const [{ db }] = await prisma.$queryRaw<Array<{ db: string | null }>>`SELECT DATABASE() AS db`;
  assertDisposableDatabaseName(db);
  // Alias guards against MySQL versions returning lowercase column names.
  const tables = await prisma.$queryRaw<Array<{ TABLE_NAME: string }>>`
    SELECT TABLE_NAME AS TABLE_NAME FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME <> '_prisma_migrations'`;
  // FOREIGN_KEY_CHECKS is *session*-scoped, and Prisma hands each query out of a
  // connection pool. Issued as bare statements, the SET and the deletes can land
  // on different sessions, so the deletes run with FK enforcement still on. That
  // is what made blog_posts_categoryId_fkey fail 57 tests across 2 suites once
  // the blog feature added that constraint.
  //
  // An interactive transaction pins every statement inside it to one connection,
  // which is the only thing that makes the SET apply to the deletes.
  await prisma.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 0');
      try {
        for (const { TABLE_NAME } of tables) {
          // DELETE rather than TRUNCATE: TRUNCATE forces an implicit COMMIT in
          // MySQL, which would end the transaction and release the pinned
          // connection mid-loop, reintroducing the bug this fixes.
          await tx.$executeRawUnsafe(`DELETE FROM \`${TABLE_NAME}\``);
        }
      } finally {
        // Restore inside the transaction, on the same session, before the
        // connection returns to the pool.
        await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 1');
      }
    },
    // Clearing ~100 tables comfortably exceeds the 5s interactive default.
    { timeout: 60_000, maxWait: 15_000 },
  );
  // Countries are reference data (trader_profiles.countryCode → geo_countries).
  await seedGeoCountries(prisma);
}
