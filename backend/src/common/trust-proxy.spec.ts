import { Controller, Get, INestApplication, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import * as request from 'supertest';
import { configureApp } from './configure-app';

@Controller('ping')
class PingController {
  @Get()
  ping() {
    return { ok: true };
  }
}

@Module({
  imports: [ThrottlerModule.forRoot({ throttlers: [{ ttl: 60000, limit: 1 }] })],
  controllers: [PingController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
class ThrottledModule {}

/**
 * The API runs behind nginx, so without `trust proxy` req.ip is always the
 * nginx container and the whole internet shares ONE throttler bucket.
 * configureApp must trust exactly one hop.
 */
describe('configureApp — trust proxy / per-client throttling', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [ThrottledModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const P = `/${(process.env.API_PREFIX || 'api/v1').replace(/^\/+/, '')}/ping`;

  it('gives two different X-Forwarded-For clients separate buckets', async () => {
    const http = () => request(app.getHttpServer());

    await http().get(P).set('X-Forwarded-For', '203.0.113.1').expect(200);
    await http().get(P).set('X-Forwarded-For', '203.0.113.1').expect(429);

    // A different client behind the same proxy is NOT throttled.
    await http().get(P).set('X-Forwarded-For', '203.0.113.2').expect(200);
  }, 20_000); // boots a full Nest app; 5 s is too tight on a loaded CI box

  it('trusts only the last hop: a spoofed left-most entry does not mint a new bucket', async () => {
    const http = () => request(app.getHttpServer());

    // nginx appends the real peer; the client-supplied value is to its left.
    await http().get(P).set('X-Forwarded-For', '198.51.100.9, 203.0.113.50').expect(200);
    await http().get(P).set('X-Forwarded-For', '198.51.100.10, 203.0.113.50').expect(429);
  }, 20_000); // boots a full Nest app; 5 s is too tight on a loaded CI box
});
