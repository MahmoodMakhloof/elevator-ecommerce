import * as path from 'path';
import * as dotenv from 'dotenv';

// Force test env for every e2e worker, overriding any shell/.env values.
dotenv.config({ path: path.join(__dirname, '..', '.env.test'), override: true });
process.env.NODE_ENV = 'test';
