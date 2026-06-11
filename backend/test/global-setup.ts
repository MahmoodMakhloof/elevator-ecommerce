import { execSync } from 'child_process';
import * as path from 'path';
import * as dotenv from 'dotenv';

export default async function globalSetup() {
  const backendDir = path.join(__dirname, '..');
  dotenv.config({ path: path.join(backendDir, '.env.test'), override: true });
  const url = process.env.DATABASE_URL ?? '';
  if (!url.includes('3307') || !url.includes('montra_test')) {
    throw new Error(
      'Refusing to run e2e: DATABASE_URL must target the montra_test database on port 3307',
    );
  }
  // migrate deploy is broken on fresh DBs (mis-named migration dirs); db push is the supported path.
  // --accept-data-loss: the test DB is throwaway; schema may move between branches/worktrees.
  execSync('npx prisma db push --skip-generate --accept-data-loss', {
    cwd: backendDir,
    env: process.env,
    stdio: 'inherit',
  });
}
