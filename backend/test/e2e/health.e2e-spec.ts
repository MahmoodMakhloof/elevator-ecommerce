import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp } from '../helpers/app.factory';

const P = '/api/v1';

/**
 * HealthController has no guards and no DB dependency: it reports process
 * liveness only. Routes are registered under the global prefix, so the
 * effective paths are /api/v1/health (from @Get("health")) and
 * /api/v1/api/v1/health (from @Get("api/v1/health")).
 */
describe('Health (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  it('GET /api/v1/health -> 200 without auth', async () => {
    const res = await http().get(`${P}/health`).expect(200);
    expect(res.body.status).toBe('ok');
    expect(typeof res.body.timestamp).toBe('string');
    expect(typeof res.body.uptime).toBe('number');
  });

  it('GET /api/v1/api/v1/health -> 200 (double-prefixed legacy route)', async () => {
    const res = await http().get(`${P}/api/v1/health`).expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.version).toBe('1.0');
  });

  it('GET /health (unprefixed) is not exposed', async () => {
    // Global prefix applies to the health controller too; the bare /health
    // path used by some infra healthchecks does NOT exist.
    await http().get('/health').expect(404);
  });
});
