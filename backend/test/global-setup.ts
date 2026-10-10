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
  // migrate deploy is broken on fresh DBs (mis-named migration dirs); db push is the supported path.
  // --accept-data-loss: the test DB is throwaway; schema may move between branches/worktrees.
  execSync('npx prisma db push --skip-generate --accept-data-loss', {
    cwd: backendDir,
    env: process.env,
    stdio: 'inherit',
  });
}
