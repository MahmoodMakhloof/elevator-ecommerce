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

  /**
   * Two tiers. The hard per-client lock is keyed on email + IP, so a stranger
   * guessing from one address cannot lock the real owner out from theirs (an
   * email-only key let anyone lock admin@ out for 15 minutes). A much higher
   * account-wide threshold still stops a botnet spreading guesses across
   * many addresses.
   */
  readonly accountMaxFailures = parseInt(
    process.env.LOGIN_LOCKOUT_ACCOUNT_MAX_FAILURES || String(Math.max(this.maxFailures, 1) * 5),
    10,
  );

  private emailKey(email: string): string {
    return createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
  }

  private keys(email: string, ip: string | undefined): string[] {
    const account = this.emailKey(email);
    const client = createHash('sha256').update(`${account}|${(ip || 'unknown').trim()}`).digest('hex');
    return [`ip:${client}`, `acct:${account}`];
  }

  private limitFor(key: string): number {
    return key.startsWith('acct:') ? this.accountMaxFailures : this.maxFailures;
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

  async isLocked(email: string, ip?: string): Promise<boolean> {
    if (!this.enabled) return false;
    const keys = this.keys(email, ip);
    if (await this.useRedis()) {
      try {
        const hits = await Promise.all(keys.map((k) => this.redis!.exists(`login:lock:${k}`)));
        return hits.some((h) => h === 1);
      } catch {
        // fall through to memory
      }
    }
    const now = Date.now();
    return keys.some((k) => (this.memory.get(k)?.lockedUntil ?? 0) > now);
  }

  async recordFailure(email: string, ip?: string): Promise<void> {
    if (!this.enabled) return;
    const keys = this.keys(email, ip);
    if (await this.useRedis()) {
      try {
        for (const k of keys) {
          const failKey = `login:fail:${k}`;
          const failures = await this.redis!.incr(failKey);
          if (failures === 1) await this.redis!.pexpire(failKey, this.windowMs);
          if (failures >= this.limitFor(k)) {
            await this.redis!.psetex(`login:lock:${k}`, this.lockMs, '1');
            await this.redis!.del(failKey);
          }
        }
        return;
      } catch {
        // fall through to memory
      }
    }
    const now = Date.now();
    if (this.memory.size > 10_000) this.pruneExpired();
    for (const k of keys) {
      let entry = this.memory.get(k);
      if (!entry || entry.windowEndsAt <= now) {
        entry = { failures: 0, windowEndsAt: now + this.windowMs, lockedUntil: entry?.lockedUntil ?? 0 };
      }
      entry.failures += 1;
      if (entry.failures >= this.limitFor(k)) {
        entry.lockedUntil = now + this.lockMs;
        entry.failures = 0;
      }
      this.memory.set(k, entry);
    }
  }

  async reset(email: string, ip?: string): Promise<void> {
    if (!this.enabled) return;
    const keys = this.keys(email, ip);
    if (await this.useRedis()) {
      try {
        await this.redis!.del(...keys.map((k) => `login:fail:${k}`));
        return;
      } catch {
        // fall through to memory
      }
    }
    for (const k of keys) {
      const entry = this.memory.get(k);
      if (entry) entry.failures = 0;
    }
  }

  /** Forget in-memory entries whose window and lock have both run out. */
  pruneExpired(): void {
    const now = Date.now();
    for (const [k, e] of this.memory) {
      if (e.windowEndsAt <= now && e.lockedUntil <= now) this.memory.delete(k);
    }
  }

  /** Number of in-memory entries (tests and diagnostics). */
  trackedEntries(): number {
    return this.memory.size;
  }

  async onModuleDestroy(): Promise<void> {
    if (this.redis) await this.redis.quit().catch(() => undefined);
  }
}
