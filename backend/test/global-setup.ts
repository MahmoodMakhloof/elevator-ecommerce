import { execSync } from 'child_process';
import * as path from 'path';
import * as dotenv from 'dotenv';
import { assertDisposableTestDatabase } from './helpers/test-db-guard';

export default async function globalSetup() {
  const backendDir = path.join(__dirname, '..');
  dotenv.config({ path: path.join(backendDir, '.env.test'), override: true });
  // Opt-in private database per run (see test/setup-env.ts).
  if (process.env.E2E_DATABASE_URL) process.env.DATABASE_URL = process.env.E2E_DATABASE_URL;
  // db push --accept-data-loss below and truncateAll in every suite wipe
  // the target: it must be the disposable test database.
  assertDisposableTestDatabase(process.env.DATABASE_URL);
  // db push, not migrate deploy, on purpose: this database is throwaway and is
  // shared by branches/worktrees whose schemas diverge, so it must follow
  // whatever schema.prisma this checkout has without a migration history.
  // --accept-data-loss: same reason. (migrate deploy itself works on a fresh
  // database; CI's "Migrations" job proves it from zero on every push and
  // checks the migrations match schema.prisma — scripts/ci/check-migrations.sh.)
  execSync('npx prisma db push --skip-generate --accept-data-loss', {
    cwd: backendDir,
    env: process.env,
    stdio: 'inherit',
  });
}
