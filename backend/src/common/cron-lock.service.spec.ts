jest.mock('ioredis', () => jest.requireActual('./testing/fake-ioredis').fakeIoredisModule());

import { CronLockService } from './cron-lock.service';
import { fakeRedisServer, flushRedis } from './testing/fake-ioredis';

describe('CronLockService', () => {
  const services: CronLockService[] = [];
  const make = () => {
    const s = new CronLockService();
    services.push(s);
    return s;
  };
  /** A job that stays running until released, so two instances can overlap. */
  const gate = () => {
    let release!: () => void;
    const done = new Promise<void>((r) => (release = r));
    const fn = jest.fn(() => done.then(() => 'ran'));
    return { fn, release };
  };

  beforeEach(() => {
    fakeRedisServer.reset();
    delete process.env.THROTTLE_STORAGE;
    delete process.env.MULTI_INSTANCE;
    delete process.env.REDIS_URL;
  });

  afterEach(() => {
    for (const s of services.splice(0)) s.onModuleDestroy();
    jest.useRealTimers();
    delete process.env.MULTI_INSTANCE;
  });

  it('locks across instances while Redis is up', async () => {
    const a = make();
    const b = make();
    await flushRedis();
    const job = gate();
    const first = a.withLock('job', 60_000, job.fn);
    await flushRedis();
    const other = jest.fn(async () => 'other');
    await expect(b.withLock('job', 60_000, other)).resolves.toBeUndefined();
    expect(other).not.toHaveBeenCalled();
    job.release();
    await expect(first).resolves.toBe('ran');
  });

  describe('Redis down at startup, back later', () => {
    it('resumes distributed locking once Redis recovers (no restart needed)', async () => {
      fakeRedisServer.up = false;
      const a = make();
      const b = make();
      await flushRedis();
      expect(a.redisStatus.state).toBe('down');
      expect(a.redisStatus.available).toBe(false);

      // Single-instance default: degraded runs still happen.
      await expect(a.withLock('job', 60_000, async () => 'unguarded')).resolves.toBe('unguarded');

      fakeRedisServer.start();
      await flushRedis();
      expect(a.redisStatus).toMatchObject({ state: 'ready', available: true });

      const job = gate();
      const first = a.withLock('job', 60_000, job.fn);
      await flushRedis();
      const other = jest.fn(async () => 'other');
      await expect(b.withLock('job', 60_000, other)).resolves.toBeUndefined();
      expect(other).not.toHaveBeenCalled();
      job.release();
      await first;
    });
  });

  describe('Redis lost after startup', () => {
    it('single-instance: runs the job unguarded while down and locks again after reconnecting', async () => {
      const a = make();
      const b = make();
      await flushRedis();
      fakeRedisServer.stop();
      await flushRedis();
      expect(a.redisStatus.state).toBe('down');
      await expect(a.withLock('job', 60_000, async () => 'unguarded')).resolves.toBe('unguarded');

      fakeRedisServer.start();
      await flushRedis();
      const job = gate();
      const first = a.withLock('job', 60_000, job.fn);
      await flushRedis();
      const other = jest.fn(async () => 'other');
      await expect(b.withLock('job', 60_000, other)).resolves.toBeUndefined();
      expect(other).not.toHaveBeenCalled();
      job.release();
      await first;
    });

    it('MULTI_INSTANCE=true: skips the job instead of running it unguarded', async () => {
      process.env.MULTI_INSTANCE = 'true';
      const a = make();
      await flushRedis();
      fakeRedisServer.stop();
      await flushRedis();
      const fn = jest.fn(async () => 'ran');
      await expect(a.withLock('job', 60_000, fn)).resolves.toBeUndefined();
      expect(fn).not.toHaveBeenCalled();

      fakeRedisServer.start();
      await flushRedis();
      await expect(a.withLock('job', 60_000, fn)).resolves.toBe('ran');
    });

    it('MULTI_INSTANCE=true and Redis down at startup: skips', async () => {
      process.env.MULTI_INSTANCE = 'true';
      fakeRedisServer.up = false;
      const a = make();
      await flushRedis();
      const fn = jest.fn(async () => 'ran');
      await expect(a.withLock('job', 60_000, fn)).resolves.toBeUndefined();
      expect(fn).not.toHaveBeenCalled();
    });

    it('MULTI_INSTANCE=true with Redis explicitly disabled (THROTTLE_STORAGE=memory): skips', async () => {
      process.env.MULTI_INSTANCE = 'true';
      process.env.THROTTLE_STORAGE = 'memory';
      const a = make();
      const fn = jest.fn(async () => 'ran');
      await expect(a.withLock('job', 60_000, fn)).resolves.toBeUndefined();
      expect(fn).not.toHaveBeenCalled();
      expect(a.redisStatus.state).toBe('disabled');
    });

    it('single-instance with Redis explicitly disabled: runs', async () => {
      process.env.THROTTLE_STORAGE = 'memory';
      const a = make();
      await expect(a.withLock('job', 60_000, async () => 'ran')).resolves.toBe('ran');
    });
  });

  describe('lease renewal', () => {
    beforeEach(() => {
      jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    });

    it('a job running past ttlMs keeps its lock (no second instance gets in)', async () => {
      const a = make();
      const b = make();
      await flushRedis();
      const job = jest.fn(() => new Promise<string>((r) => setTimeout(() => r('long'), 5_000)));
      const first = a.withLock('long-job', 1_000, job);
      await jest.advanceTimersByTimeAsync(2_500); // well past the 1s lease

      const other = jest.fn(async () => 'other');
      await expect(b.withLock('long-job', 1_000, other)).resolves.toBeUndefined();
      expect(other).not.toHaveBeenCalled();

      await jest.advanceTimersByTimeAsync(2_600);
      await expect(first).resolves.toBe('long');
      // Released on completion: the next run gets straight in.
      await expect(b.withLock('long-job', 1_000, other)).resolves.toBe('other');
    });

    it('stops renewing on release, and never renews or releases a lock another owner now holds', async () => {
      const a = make();
      await flushRedis();
      let finish!: () => void;
      const first = a.withLock('job', 1_000, () => new Promise<void>((r) => (finish = r)));
      await flushRedis();

      // Simulate the lease being lost (e.g. a long GC pause / Redis failover)
      // and another instance taking the lock with its own token.
      fakeRedisServer.store.set('cron-lock:job', { value: 'someone-else', expiresAt: Date.now() + 1_000 });
      await jest.advanceTimersByTimeAsync(400); // a renewal tick
      // The other owner's TTL was not extended by A's renewal.
      expect(fakeRedisServer.get('cron-lock:job')).toMatchObject({ value: 'someone-else', expiresAt: Date.now() + 600 });

      finish();
      await first;
      // A's release must not delete the other owner's lock.
      expect(fakeRedisServer.get('cron-lock:job')?.value).toBe('someone-else');
      expect(jest.getTimerCount()).toBe(0);
    });

    it('clears the renewal timer when the job throws', async () => {
      const a = make();
      await flushRedis();
      await expect(a.withLock('job', 1_000, async () => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
      expect(jest.getTimerCount()).toBe(0);
      expect(fakeRedisServer.get('cron-lock:job')).toBeUndefined();
    });

    it('lets the lease expire when the holder stops renewing (crash)', async () => {
      const a = make();
      const b = make();
      await flushRedis();
      // Holder acquires but its process dies: the key is never renewed.
      await fakeRedisServer.clients.values().next().value!.set('cron-lock:job', 'dead-owner', 'PX', 1_000, 'NX');
      const fn = jest.fn(async () => 'ran');
      await expect(b.withLock('job', 1_000, fn)).resolves.toBeUndefined();
      await jest.advanceTimersByTimeAsync(1_001);
      await expect(b.withLock('job', 1_000, fn)).resolves.toBe('ran');
      void a;
    });
  });
});
