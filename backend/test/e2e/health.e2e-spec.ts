import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createTestApp } from '../helpers/app.factory';

const P = '/api/v1';

/**
 * /health is liveness only (no DB). /health/readiness runs bounded DB/Redis
 * checks and answers only a status word publicly (503 when the DB is down). Routes are registered under the global prefix, so the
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
    // Liveness only: no uptime / NODE_ENV reconnaissance.
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('GET /api/v1/health/readiness -> public ok/degraded without naming config', async () => {
    const res = await http().get(`${P}/health/readiness`).expect(200);
    expect(Object.keys(res.body)).toEqual(['status']);
    // The database is reachable here, so the instance is never "unavailable";
    // Redis/SMTP/cabin-catalog gaps in the test env can only degrade it.
    expect(['ok', 'degraded']).toContain(res.body.status);
  });

  it('GET /api/v1/health/readiness/details -> 401 anonymously', async () => {
    await http().get(`${P}/health/readiness/details`).expect(401);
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
