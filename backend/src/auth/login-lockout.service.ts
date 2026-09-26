import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { createHash } from 'crypto';
import Redis from 'ioredis';

interface MemoryEntry {
  failures: number;
  windowEndsAt: number;
  lockedUntil: number;
}

/**
 * Per-account failed-login counter.
 *
 * The IP throttle on /auth/login stops one address hammering the endpoint, but
 * a botnet spreading guesses for ONE email across many addresses sails under
 * it. This counts failures per email: after `maxFailures` inside `windowMs`
 * the account refuses further attempts for `lockMs`, whatever the password.
 *
 * Counts every email, registered or not, so the lock itself is not an
 * account-existence oracle.
 *
 * Storage mirrors RedisThrottlerStorage: Redis when reachable (shared across
 * instances), an in-memory Map otherwise (local dev, unit tests).
 */
@Injectable()
export class LoginLockoutService implements OnModuleDestroy {
  private readonly logger = new Logger(LoginLockoutService.name);
  private readonly memory = new Map<string, MemoryEntry>();
  private redis?: Redis;
  private redisChecked = false;
  private redisAvailable = false;

  readonly maxFailures = parseInt(process.env.LOGIN_LOCKOUT_MAX_FAILURES || '10', 10);
  readonly windowMs = parseInt(process.env.LOGIN_LOCKOUT_WINDOW_MS || String(15 * 60 * 1000), 10);
  readonly lockMs = parseInt(process.env.LOGIN_LOCKOUT_DURATION_MS || String(15 * 60 * 1000), 10);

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
    this.redis.on('error', (err) => {
      this.logger.debug(`Redis login-lockout connection error: ${err.message}`);
    });
  }

  /** 0 (or a negative number) disables the lock entirely. */
  private get enabled(): boolean {
    return this.maxFailures > 0;
  }

  private key(email: string): string {
    // Hashed so raw email addresses never sit in Redis.
    return createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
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
      this.logger.warn(
        `Redis unavailable, login lockout falling back to in-memory storage: ${(err as Error).message}`,
      );
    }
    return this.redisAvailable;
  }

  async isLocked(email: string): Promise<boolean> {
    if (!this.enabled) return false;
    const k = this.key(email);
    if (await this.useRedis()) {
      try {
        return (await this.redis!.exists(`login:lock:${k}`)) === 1;
      } catch {
        // fall through to memory
      }
    }
    const entry = this.memory.get(k);
    return !!entry && entry.lockedUntil > Date.now();
  }

  async recordFailure(email: string): Promise<void> {
    if (!this.enabled) return;
    const k = this.key(email);
    if (await this.useRedis()) {
      try {
        const failKey = `login:fail:${k}`;
        const failures = await this.redis!.incr(failKey);
        if (failures === 1) await this.redis!.pexpire(failKey, this.windowMs);
        if (failures >= this.maxFailures) {
          await this.redis!.psetex(`login:lock:${k}`, this.lockMs, '1');
          await this.redis!.del(failKey);
        }
        return;
      } catch {
        // fall through to memory
      }
    }
    const now = Date.now();
    let entry = this.memory.get(k);
    if (!entry || entry.windowEndsAt <= now) {
      entry = { failures: 0, windowEndsAt: now + this.windowMs, lockedUntil: entry?.lockedUntil ?? 0 };
    }
    entry.failures += 1;
    if (entry.failures >= this.maxFailures) {
      entry.lockedUntil = now + this.lockMs;
      entry.failures = 0;
    }
    this.memory.set(k, entry);
  }

  async reset(email: string): Promise<void> {
    if (!this.enabled) return;
    const k = this.key(email);
    if (await this.useRedis()) {
      try {
        await this.redis!.del(`login:fail:${k}`);
        return;
      } catch {
        // fall through to memory
      }
    }
    const entry = this.memory.get(k);
    if (entry) entry.failures = 0;
  }

  async onModuleDestroy(): Promise<void> {
    if (this.redis) await this.redis.quit().catch(() => undefined);
  }
}
