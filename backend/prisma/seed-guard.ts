/**
 * Guard for seed scripts that wipe tables or write well-known passwords
 * (trader123 / customer123 / cabin123). The production image ships the
 * compiled seeds (dist/prisma/*.js), so one mistyped `node dist/prisma/seed.js`
 * on the VPS would wipe the ledger and plant guessable accounts.
 *
 * Refuses when:
 *   - NODE_ENV is "production", or
 *   - DATABASE_URL points at a host that is neither local nor the compose
 *     `mysql` service (i.e. a remote/managed database) and NODE_ENV is not "test",
 * unless the explicit override flag is passed.
 *
 * Mirrors bootstrap-production.ts / seed-superadmin.ts, which guard the same way.
 */
export const PRODUCTION_OVERRIDE_FLAG = '--yes-i-know-this-is-production';

const LOCAL_DB_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '::1',
  '[::1]',
  '0.0.0.0',
  'host.docker.internal',
  // docker-compose service names (dev and the e2e test DB)
  'mysql',
  'mysql-test',
]);

function dbHost(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/** Returns the reason to refuse, or null when the run is allowed. */
export function productionSeedRefusal(
  env: NodeJS.ProcessEnv = process.env,
  argv: string[] = process.argv,
): string | null {
  if (argv.includes(PRODUCTION_OVERRIDE_FLAG)) return null;

  if (env.NODE_ENV === 'production') {
    return 'NODE_ENV is "production"';
  }
  const host = dbHost(env.DATABASE_URL);
  if (env.NODE_ENV !== 'test' && host && !LOCAL_DB_HOSTS.has(host)) {
    return `DATABASE_URL points at a non-local database host (${host})`;
  }
  return null;
}

/**
 * Call first thing in a destructive / known-password seed. Exits the process
 * with a clear explanation when the target looks like production.
 */
export function assertNotProductionSeed(scriptName: string, what: string): void {
  const reason = productionSeedRefusal();
  if (!reason) return;
  console.error(`\n⛔ Refusing to run ${scriptName}: ${reason}.`);
  console.error(`   This script ${what}.`);
  console.error(
    `   If you really mean to run it against this database, re-run with ${PRODUCTION_OVERRIDE_FLAG}\n`,
  );
  process.exit(1);
}
