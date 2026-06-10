import { execSync } from 'child_process';
import * as path from 'path';
import * as dotenv from 'dotenv';

export default async function globalSetup() {
  const backendDir = path.join(__dirname, '..');
  dotenv.config({ path: path.join(backendDir, '.env.test'), override: true });
  if (!process.env.DATABASE_URL?.includes('3307')) {
    throw new Error('Refusing to run e2e: DATABASE_URL is not the 3307 test database');
  }
  // migrate deploy is broken on fresh DBs (mis-named migration dirs); db push is the supported path
  execSync('npx prisma db push --skip-generate', {
    cwd: backendDir,
    env: process.env,
    stdio: 'inherit',
  });
}
