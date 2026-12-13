import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

/**
 * Bad-code counter per login challenge (the challenge id is the key). After
 * `max` failures the challenge is dead and the admin must sign in again with
 * the password. Redis when reachable (shared across instances), in-memory
 * otherwise — same degradation as LoginLockoutService.
 */
@Injectable()
export class TotpAttemptsService implements OnModuleDestroy {
  private readonly logger = new Logger(TotpAttemptsService.name);
  private readonly memory = new Map<string, { failures: number; expiresAt: number }>();
  private redis?: Redis;
  private redisChecked = false;
  private redisAvailable = false;

  readonly maxFailures = 5;

  constructor() {
    if (process.env.THROTTLE_STORAGE === 'memory') return;
    const common = { retryStrategy: () => null, maxRetriesPerRequest: 1, lazyConnect: true };
    this.redis = process.env.REDIS_URL
      ? new Redis(process.env.REDIS_URL, common)
      : new Redis({
          host: process.env.REDIS_HOST || 'localhost',
          port: parseInt(process.env.REDIS_PORT || '6379', 10),
          password: process.env.REDIS_PASSWORD || undefined,
          db: parseInt(process.env.REDIS_DB || '0', 10),
          ...common,
        });
    this.redis.on('error', (err) => this.logger.debug(`Redis totp-attempts error: ${err.message}`));
  }

  private async useRedis(): Promise<boolean> {
    if (!this.redis) return false;
    if (this.redisChecked) return this.redisAvailable;
    this.redisChecked = true;
    try {
      await this.redis.connect().catch(() => undefined);
      await this.redis.ping();
      this.redisAvailable = true;
    } catch (err) {
      this.redisAvailable = false;
      this.logger.warn(`Redis unavailable, TOTP attempt counter using memory: ${(err as Error).message}`);
    }
    return this.redisAvailable;
  }

  async failures(challengeId: string): Promise<number> {
    if (await this.useRedis()) {
      try {
        return parseInt((await this.redis!.get(`totp:fail:${challengeId}`)) ?? '0', 10) || 0;
      } catch {
        /* fall through */
      }
    }
    const e = this.memory.get(challengeId);
    return e && e.expiresAt > Date.now() ? e.failures : 0;
  }

  /** Count one bad code; returns the new total. `ttlMs` should outlive the challenge. */
  async recordFailure(challengeId: string, ttlMs: number): Promise<number> {
    if (await this.useRedis()) {
      try {
        const key = `totp:fail:${challengeId}`;
        const n = await this.redis!.incr(key);
        if (n === 1) await this.redis!.pexpire(key, ttlMs);
        return n;
      } catch {
        /* fall through */
      }
    }
    const now = Date.now();
    if (this.memory.size > 5_000) {
      for (const [k, v] of this.memory) if (v.expiresAt <= now) this.memory.delete(k);
    }
    const e = this.memory.get(challengeId);
    const entry = e && e.expiresAt > now ? e : { failures: 0, expiresAt: now + ttlMs };
    entry.failures += 1;
    this.memory.set(challengeId, entry);
    return entry.failures;
  }

  /** Kill a challenge outright (used after a successful exchange so it cannot be replayed). */
  async burn(challengeId: string, ttlMs: number): Promise<void> {
    for (let i = 0; i < this.maxFailures; i += 1) await this.recordFailure(challengeId, ttlMs);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.redis) await this.redis.quit().catch(() => undefined);
  }
}
