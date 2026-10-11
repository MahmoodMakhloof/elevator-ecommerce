jest.mock('ioredis', () => jest.requireActual('./testing/fake-ioredis').fakeIoredisModule());

import { RedisThrottlerStorage } from './redis-throttler.storage';
import { fakeRedisServer, flushRedis } from './testing/fake-ioredis';

describe('RedisThrottlerStorage', () => {
  const storages: RedisThrottlerStorage[] = [];
  const make = () => {
    const s = new RedisThrottlerStorage();
    storages.push(s);
    return s;
  };
  const hit = (s: RedisThrottlerStorage, key = 'ip-1', limit = 2) => s.increment(key, 60_000, limit, 60_000, 'default');

  beforeEach(() => {
    fakeRedisServer.reset();
    delete process.env.THROTTLE_STORAGE;
    delete process.env.THROTTLE_MEMORY_MAX_KEYS;
    delete process.env.REDIS_URL;
  });

  afterEach(async () => {
    for (const s of storages.splice(0)) await s.onModuleDestroy();
    jest.useRealTimers();
  });

  it('shares counts across instances through Redis', async () => {
    const a = make();
    const b = make();
    await flushRedis();
    await hit(a);
    await hit(b);
    const third = await hit(a);
    expect(third).toMatchObject({ totalHits: 3, isBlocked: true });
  });

  it('Redis down at startup: limits in memory, then moves to Redis once it recovers', async () => {
    fakeRedisServer.up = false;
    const a = make();
    const b = make();
    await flushRedis();
    expect(a.redisStatus).toMatchObject({ state: 'down', available: false });
    expect((await hit(a)).totalHits).toBe(1); // in-memory fallback still limits

    fakeRedisServer.start();
    await flushRedis();
    expect(a.redisStatus).toMatchObject({ state: 'ready', available: true });
    await hit(a, 'ip-2');
    await hit(b, 'ip-2');
    // The count is shared again: the third hit from either instance blocks.
    expect(await hit(a, 'ip-2')).toMatchObject({ totalHits: 3, isBlocked: true });
  });

  it('Redis lost after startup: falls back to memory, back to shared counting after reconnect', async () => {
    const a = make();
    const b = make();
    await flushRedis();
    fakeRedisServer.stop();
    await flushRedis();
    expect(a.redisStatus.state).toBe('down');
    expect((await hit(a, 'ip-3')).totalHits).toBe(1);
    expect((await hit(b, 'ip-3')).totalHits).toBe(1); // per-process while degraded

    fakeRedisServer.start();
    await flushRedis();
    await hit(a, 'ip-4');
    await hit(b, 'ip-4');
    expect((await hit(b, 'ip-4')).totalHits).toBe(3);
  });

  describe('in-memory fallback eviction', () => {
    beforeEach(() => {
      process.env.THROTTLE_STORAGE = 'memory';
    });

    it('sweeps expired keys instead of retaining every key ever seen', async () => {
      jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
      const s = make();
      for (let i = 0; i < 5_000; i++) await s.increment(`ip-${i}`, 1_000, 10, 1_000, 'default');
      expect(s.memorySize).toBe(5_000);
      await jest.advanceTimersByTimeAsync(61_000); // past the TTL and one sweep interval
      expect(s.memorySize).toBe(0);
    });

    it('keeps a blocked key until its block expires, even after the hit window', async () => {
      jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
      const s = make();
      for (let i = 0; i < 3; i++) await s.increment('abuser', 1_000, 2, 120_000, 'default');
      await jest.advanceTimersByTimeAsync(61_000);
      expect(s.memorySize).toBe(1);
      expect((await s.increment('abuser', 1_000, 2, 120_000, 'default')).isBlocked).toBe(true);
    });

    it('caps the map at THROTTLE_MEMORY_MAX_KEYS under a flood of distinct live keys', async () => {
      process.env.THROTTLE_MEMORY_MAX_KEYS = '1000';
      const s = make();
      for (let i = 0; i < 20_000; i++) await s.increment(`flood-${i}`, 60_000, 10, 60_000, 'default');
      expect(s.memorySize).toBeLessThanOrEqual(1000);
      // The most recent keys are the ones kept, and still count correctly.
      expect((await s.increment('flood-19999', 60_000, 10, 60_000, 'default')).totalHits).toBe(2);
    });
  });
});
