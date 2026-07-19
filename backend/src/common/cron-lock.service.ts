import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { randomUUID } from 'crypto';

/**
 * Distributed mutex for cron jobs.
 *
 * Every scheduled job runs in every backend instance; without a lock a
 * scaled-out deployment would generate invoices, ledgers and reconciliation
 * sweeps N times. `withLock` runs the job only on the instance that wins the
 * Redis SET NX race and skips it everywhere else.
 *
 * If Redis is unavailable the job runs unguarded (same graceful fallback as
 * RedisThrottlerStorage): a single-instance deployment stays fully functional,
 * and jobs are individually idempotent as a second line of defense.
 */
@Injectable()
export class CronLockService implements OnModuleDestroy {
  private readonly logger = new Logger(CronLockService.name);
  private redis?: Redis;
  private redisAvailable = false;
  private redisChecked = false;

  constructor() {
    if (process.env.THROTTLE_STORAGE === 'memory') return;
    const url = process.env.REDIS_URL;
    this.redis = url
      ? new Redis(url, { retryStrategy: () => null, maxRetriesPerRequest: 1 })
      : new Redis({
          host: process.env.REDIS_HOST || 'localhost',
          port: parseInt(process.env.REDIS_PORT || '6379', 10),
          password: process.env.REDIS_PASSWORD || undefined,
          db: parseInt(process.env.REDIS_DB || '0', 10),
          retryStrategy: () => null,
          maxRetriesPerRequest: 1,
        });
    this.redis.on('error', (err) => {
      this.logger.debug(`Redis cron-lock connection error: ${err.message}`);
    });
  }

  private async ensureRedis(): Promise<boolean> {
    if (!this.redis) return false;
    if (this.redisChecked) return this.redisAvailable;
    this.redisChecked = true;
    try {
      await this.redis.ping();
      this.redisAvailable = true;
      this.logger.log('Cron locking backed by Redis');
    } catch {
      this.redisAvailable = false;
      this.logger.warn('Redis unavailable — cron jobs run without distributed locking');
    }
    return this.redisAvailable;
  }

  /**
   * Run `fn` only if the named lock can be acquired; returns undefined when
   * another instance holds it. The lock auto-expires after `ttlMs` (choose a
   * TTL longer than the job's worst-case runtime) and is released early on
   * completion when still owned.
   */
  async withLock<T>(name: string, ttlMs: number, fn: () => Promise<T>): Promise<T | undefined> {
    if (!(await this.ensureRedis())) {
      return fn();
    }

    const key = `cron-lock:${name}`;
    const token = randomUUID();
    try {
      const acquired = await this.redis!.set(key, token, 'PX', ttlMs, 'NX');
      if (!acquired) {
        this.logger.log(`Skipping ${name}: lock held by another instance`);
        return undefined;
      }
    } catch (err) {
      // Redis dropped after the initial check — run unguarded rather than
      // silently skipping scheduled work forever.
      this.logger.warn(`Cron lock acquire failed for ${name}: ${(err as Error).message}`);
      return fn();
    }

    try {
      return await fn();
    } finally {
      try {
        // Compare-and-delete so an expired lock re-acquired by another
        // instance is never released from here.
        await this.redis!.eval(
          `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end`,
          1,
          key,
          token,
        );
      } catch {
        // Lock will expire via TTL.
      }
    }
  }

  onModuleDestroy() {
    this.redis?.disconnect();
  }
}
