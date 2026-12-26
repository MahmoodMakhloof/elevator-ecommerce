import { Controller, Get, Post, type ExecutionContext, type INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import * as request from 'supertest';
import { fromInside, readsFromInside } from './inside';

const req = (over: { method?: string; headers?: Record<string, unknown>; at?: string } = {}) => ({
  method: over.method ?? 'GET',
  headers: over.headers ?? {},
  socket: { remoteAddress: over.at ?? '172.18.0.7' },
});

describe('the site reading its own API', () => {
  it('is recognised by its Docker address and by not coming through nginx', () => {
    expect(fromInside(req())).toBe(true);
    expect(fromInside(req({ at: '::ffff:172.31.4.2' }))).toBe(true);
    expect(fromInside(req({ at: '10.0.3.9', method: 'HEAD' }))).toBe(true);
    expect(fromInside(req({ at: '192.168.16.3' }))).toBe(true);
  });

  it('a visitor never is: nginx says who he is, whatever he sends', () => {
    expect(fromInside(req({ headers: { 'x-forwarded-for': '41.33.10.2' } }))).toBe(false);
    expect(fromInside(req({ headers: { 'x-real-ip': '41.33.10.2' } }))).toBe(false);
    expect(fromInside(req({ at: '41.33.10.2' }))).toBe(false);
    expect(fromInside(req({ at: '172.32.0.1' }))).toBe(false);
  });

  it('a write is counted wherever it comes from, and so is the host itself', () => {
    expect(fromInside(req({ method: 'POST' }))).toBe(false);
    expect(fromInside(req({ at: '127.0.0.1' }))).toBe(false);
    expect(fromInside(req({ at: '::1' }))).toBe(false);
    expect(fromInside(undefined)).toBe(false);
  });

  it('only over http', () => {
    const ctx = (type: string) => ({ getType: () => type, switchToHttp: () => ({ getRequest: () => req() }) }) as unknown as ExecutionContext;
    expect(readsFromInside(ctx('http'))).toBe(true);
    expect(readsFromInside(ctx('ws'))).toBe(false);
  });
});

@Controller()
class Pages {
  @Get('page') page() { return 'ok'; }
  @Post('page') write() { return 'ok'; }
}

describe('the global limit', () => {
  let app: INestApplication;
  let at: string;
  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 3 }], skipIf: readsFromInside })],
      controllers: [Pages],
      providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
    }).compile();
    app = mod.createNestApplication();
    app.use((r: { socket: object }, _: unknown, next: () => void) => {
      Object.defineProperty(r.socket, 'remoteAddress', { value: at, configurable: true });
      next();
    });
    await app.init();
  });
  afterAll(() => app.close());
  const tries = async (n: number, ask: () => request.Test) => {
    const out: number[] = [];
    for (let i = 0; i < n; i++) out.push((await ask()).status);
    return out;
  };

  it('never stops the site rendering its pages, and still stops everybody else', async () => {
    at = '172.18.0.7';
    expect(await tries(8, () => request(app.getHttpServer()).get('/page'))).toEqual(Array(8).fill(200));
    expect(await tries(5, () => request(app.getHttpServer()).get('/page').set('X-Forwarded-For', '41.33.10.2'))).toEqual([200, 200, 200, 429, 429]);
    at = '172.18.0.8';
    expect(await tries(4, () => request(app.getHttpServer()).post('/page'))).toEqual([201, 201, 201, 429]);
  });
});
