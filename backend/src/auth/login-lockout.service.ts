import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { createHash } from 'crypto';
import Redis from 'ioredis';

interface MemoryEntry {
  failures: number;
  windowEndsAt: number;
  /** Per-IP+account key: hard lock. */
  lockedUntil: number;
  /** Account key: progressive delay (never a hard lock). */
  delayUntil?: number;
}

/**
 * Failed-login control, two keys (security audit 2026-12-07):
 *
 *  - email + client IP: after `maxFailures` inside `windowMs` that client is
 *    locked out of that account for `lockMs`. One address guessing cannot go on.
 *  - email alone (account-wide): NO hard lock any more — a hard account lock let
 *    anyone lock a real owner out. Past `accountDelayAfter` failures in the
 *    window (from many addresses: a botnet), each further failure makes the
 *    account wait a progressively longer delay before the next attempt
 *    (1 s, 2 s, 4 s … capped at `accountMaxDelayMs`, 60 s by default). The
 *    owner can always sign in once the short delay passes, and a single IP
 *    can never reach the account threshold (its own lock comes first).
 *
 * Crossing either threshold is logged as a `[security-alert]`.
 * Counts every email, registered or not, so it is not an account-existence
 * oracle. Redis when reachable (shared across instances), in-memory otherwise.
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
  /** Account-wide failures (window) before the progressive delay starts. Default 2× the per-IP limit. */
  readonly accountDelayAfter = parseInt(
    process.env.LOGIN_LOCKOUT_ACCOUNT_DELAY_AFTER || String(Math.max(parseInt(process.env.LOGIN_LOCKOUT_MAX_FAILURES || '10', 10), 1) * 2),
    10,
  );
  readonly accountBaseDelayMs = parseInt(process.env.LOGIN_LOCKOUT_ACCOUNT_BASE_DELAY_MS || '1000', 10);
  readonly accountMaxDelayMs = parseInt(process.env.LOGIN_LOCKOUT_ACCOUNT_MAX_DELAY_MS || '60000', 10);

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

  private emailKey(email: string): string {
    return createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
  }

  private keys(email: string, ip: string | undefined): string[] {
    const account = this.emailKey(email);
    const client = createHash('sha256').update(`${account}|${(ip || 'unknown').trim()}`).digest('hex');
    return [`ip:${client}`, `acct:${account}`];
  }

  /** Delay after the n-th account-wide failure (0 below the threshold). */
  delayFor(failures: number): number {
    const over = failures - this.accountDelayAfter;
    if (over <= 0) return 0;
    return Math.min(this.accountBaseDelayMs * 2 ** Math.min(over - 1, 30), this.accountMaxDelayMs);
  }

  private alert(kind: 'ip' | 'acct', key: string, failures: number, delayMs?: number) {
    const who = key.slice(key.indexOf(':') + 1, key.indexOf(':') + 13);
    if (kind === 'ip') {
      this.logger.warn(`[security-alert] login: one client locked out of account ${who}… after ${failures} failures (${this.lockMs} ms)`);
    } else {
      this.logger.error(`[security-alert] login: ${failures} failures on account ${who}… from many addresses; progressive delay ${delayMs} ms`);
    }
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
    return (await this.retryAfterMs(email, ip)) > 0;
  }

  /** Milliseconds before this client may try this account again (0 = now). */
  async retryAfterMs(email: string, ip?: string): Promise<number> {
    if (!this.enabled) return 0;
    const [ipKey, acctKey] = this.keys(email, ip);
    if (await this.useRedis()) {
      try {
        const [lock, delay] = await Promise.all([
          this.redis!.pttl(`login:lock:${ipKey}`),
          this.redis!.pttl(`login:delay:${acctKey}`),
        ]);
        return Math.max(lock > 0 ? lock : 0, delay > 0 ? delay : 0);
      } catch {
        // fall through to memory
      }
    }
    const now = Date.now();
    const lock = (this.memory.get(ipKey)?.lockedUntil ?? 0) - now;
    const delay = (this.memory.get(acctKey)?.delayUntil ?? 0) - now;
    return Math.max(lock, delay, 0);
  }

  async recordFailure(email: string, ip?: string): Promise<void> {
    if (!this.enabled) return;
    const [ipKey, acctKey] = this.keys(email, ip);
    if (await this.useRedis()) {
      try {
        const ipFail = `login:fail:${ipKey}`;
        const ipFailures = await this.redis!.incr(ipFail);
        if (ipFailures === 1) await this.redis!.pexpire(ipFail, this.windowMs);
        if (ipFailures >= this.maxFailures) {
          await this.redis!.psetex(`login:lock:${ipKey}`, this.lockMs, '1');
          await this.redis!.del(ipFail);
          this.alert('ip', ipKey, ipFailures);
        }
        const acctFail = `login:fail:${acctKey}`;
        const acctFailures = await this.redis!.incr(acctFail);
        if (acctFailures === 1) await this.redis!.pexpire(acctFail, this.windowMs);
        const delay = this.delayFor(acctFailures);
        if (delay > 0) {
          await this.redis!.psetex(`login:delay:${acctKey}`, delay, '1');
          if (acctFailures === this.accountDelayAfter + 1 || acctFailures % 50 === 0) this.alert('acct', acctKey, acctFailures, delay);
        }
        return;
      } catch {
        // fall through to memory
      }
    }
    const now = Date.now();
    if (this.memory.size > 10_000) this.pruneExpired();
    const bump = (k: string) => {
      let entry = this.memory.get(k);
      if (!entry || entry.windowEndsAt <= now) {
        entry = { failures: 0, windowEndsAt: now + this.windowMs, lockedUntil: entry?.lockedUntil ?? 0, delayUntil: entry?.delayUntil ?? 0 };
      }
      entry.failures += 1;
      this.memory.set(k, entry);
      return entry;
    };
    const ipEntry = bump(ipKey);
    if (ipEntry.failures >= this.maxFailures) {
      ipEntry.lockedUntil = now + this.lockMs;
      this.alert('ip', ipKey, ipEntry.failures);
      ipEntry.failures = 0;
    }
    const acct = bump(acctKey);
    const delay = this.delayFor(acct.failures);
    if (delay > 0) {
      acct.delayUntil = now + delay;
      if (acct.failures === this.accountDelayAfter + 1 || acct.failures % 50 === 0) this.alert('acct', acctKey, acct.failures, delay);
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
      if (e.windowEndsAt <= now && e.lockedUntil <= now && (e.delayUntil ?? 0) <= now) this.memory.delete(k);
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
