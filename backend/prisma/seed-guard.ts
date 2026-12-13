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

/** Passwords that appear in the repo or its docs; never acceptable in production. */
export const WELL_KNOWN_SEED_PASSWORDS: ReadonlySet<string> = new Set([
  'admin123',
  'admin@123',
  'trader123',
  'customer123',
  'cabin123',
  'password123',
  'password123!',
  'changeme',
]);

export function isWellKnownSeedPassword(password: string | undefined): boolean {
  return !!password && WELL_KNOWN_SEED_PASSWORDS.has(password.trim().toLowerCase());
}

/**
 * Seeds that plant fixed, publicly-known passwords must never run with
 * NODE_ENV=production. Unlike assertNotProductionSeed this has NO override
 * flag: the passwords are in the public repo, so "I know it is production" is
 * not a good enough reason to create the accounts (SEC-7).
 */
export function assertNoDefaultPasswordsInProduction(
  scriptName: string,
  env: NodeJS.ProcessEnv = process.env,
): void {
  if (env.NODE_ENV !== 'production') return;
  console.error(
    `\n⛔ Refusing to run ${scriptName}: it creates accounts with well-known default passwords and NODE_ENV is "production".`,
  );
  process.exit(1);
}
