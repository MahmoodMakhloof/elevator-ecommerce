import * as path from 'path';
import * as dotenv from 'dotenv';

// Force test env for every e2e worker, overriding any shell/.env values.
dotenv.config({ path: path.join(__dirname, '..', '.env.test'), override: true });
// Several sessions and worktrees share the one MySQL on :3307. A run can opt
// into its own database with E2E_DATABASE_URL so another run's truncate or
// db push cannot delete rows out from under it.
if (process.env.E2E_DATABASE_URL) process.env.DATABASE_URL = process.env.E2E_DATABASE_URL;
process.env.NODE_ENV = 'test';
