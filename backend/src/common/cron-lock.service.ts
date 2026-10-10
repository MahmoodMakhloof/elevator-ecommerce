import { Injectable, Logger, OnModuleDestroy, Optional } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { RedisHealthRegistry, RedisLink, RedisLinkStatus, isMultiInstance } from './redis-link';

/** Delete the key only while it still holds our token. */
const RELEASE_SCRIPT = `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end`;
/** Extend the lease only while it still holds our token. */
const RENEW_SCRIPT = `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("pexpire", KEYS[1], ARGV[2]) else return 0 end`;

/**
 * Distributed mutex for cron jobs.
 *
 * Every scheduled job runs in every backend instance; without a lock a
 * scaled-out deployment would generate invoices, ledgers and reconciliation
 * sweeps N times. `withLock` runs the job only on the instance that wins the
 * Redis SET NX race and skips it everywhere else.
 *
 * The lease is renewed (compare-and-pexpire on the owner token) every ttlMs/3
 * while the job runs, so a job that outlives its TTL keeps the lock; ttlMs is
 * now only how long a crashed holder blocks the next run.
 *
 * When Redis is down (at startup or later; the connection keeps retrying) the
 * policy depends on MULTI_INSTANCE:
 *  - unset/false (single instance, the docker-compose default): the job runs
 *    unguarded — nothing else could run it concurrently;
 *  - true: the job is skipped and logged as an error — running it on every
 *    instance at once is worse than running it late.
 * Jobs stay individually idempotent as a second line of defense.
 */
@Injectable()
export class CronLockService implements OnModuleDestroy {
  private readonly logger = new Logger(CronLockService.name);
  private readonly link: RedisLink;
  private readonly multiInstance = isMultiInstance();
  /** Jobs already reported as degraded this outage (avoids a log line every 3s tick). */
  private readonly degradedLogged = new Set<string>();

  constructor(@Optional() registry?: RedisHealthRegistry) {
    this.link = new RedisLink('cron-lock', this.logger);
    registry?.register('cron-lock', this);
    if (this.multiInstance && !this.link.client) {
      this.logger.error('MULTI_INSTANCE=true but Redis is disabled: every locked cron job will be skipped');
    }
  }

  get redisStatus(): RedisLinkStatus & { multiInstance: boolean } {
    return { ...this.link.status(), multiInstance: this.multiInstance };
  }

  /** Redis is unusable: run unguarded (single instance) or skip (multi-instance). */
  private runDegraded<T>(name: string, reason: string, fn: () => Promise<T>): Promise<T | undefined> {
    const first = !this.degradedLogged.has(name);
    this.degradedLogged.add(name);
    if (this.multiInstance) {
      const msg = `Skipping ${name}: ${reason}; MULTI_INSTANCE=true, so it will not run without a lock`;
      if (first) this.logger.error(msg);
      else this.logger.debug(msg);
      return Promise.resolve(undefined);
    }
    const msg = `Running ${name} without a distributed lock: ${reason} (single-instance mode)`;
    if (first) this.logger.warn(msg);
    else this.logger.debug(msg);
    return fn();
  }

  /**
   * Run `fn` only if the named lock can be acquired; returns undefined when
   * another instance holds it (or, with MULTI_INSTANCE=true, when Redis is
   * down). The lease is renewed while `fn` runs and released on completion
   * when still owned; `ttlMs` bounds how long a crashed holder blocks others.
   */
  async withLock<T>(name: string, ttlMs: number, fn: () => Promise<T>): Promise<T | undefined> {
    const client = this.link.client;
    if (!client || !this.link.available) {
      return this.runDegraded(name, client ? 'Redis unavailable' : 'Redis disabled (THROTTLE_STORAGE=memory)', fn);
    }

    const key = `cron-lock:${name}`;
    const token = randomUUID();
    try {
      const acquired = await client.set(key, token, 'PX', ttlMs, 'NX');
      if (!acquired) {
        this.logger.log(`Skipping ${name}: lock held by another instance`);
        return undefined;
      }
    } catch (err) {
      return this.runDegraded(name, `lock acquire failed: ${(err as Error).message}`, fn);
    }
    if (this.degradedLogged.delete(name)) this.logger.log(`${name} is locked through Redis again`);

    const stopRenewal = this.startRenewal(name, key, token, ttlMs);
    try {
      return await fn();
    } finally {
      stopRenewal();
      try {
        // Compare-and-delete so a lock re-acquired by another instance after
        // our lease was lost is never released from here.
        await client.eval(RELEASE_SCRIPT, 1, key, token);
      } catch {
        // Lock will expire via TTL.
      }
    }
  }

  /** Keeps the lease alive while the job runs; returns the stop function. */
  private startRenewal(name: string, key: string, token: string, ttlMs: number): () => void {
    const client = this.link.client!;
    let inFlight = false;
    const timer = setInterval(async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const renewed = await client.eval(RENEW_SCRIPT, 1, key, token, String(ttlMs));
        if (renewed !== 1) {
          // Expired (e.g. a Redis outage longer than ttlMs) and possibly taken
          // by another instance. The job cannot be aborted mid-way; it relies
          // on its own database idempotency from here.
          this.logger.error(`Lost the ${name} lock while the job was still running; another instance may run it concurrently`);
          clearInterval(timer);
        }
      } catch (err) {
        this.logger.warn(`Could not renew the ${name} lock (will retry): ${(err as Error).message}`);
      } finally {
        inFlight = false;
      }
    }, Math.max(250, Math.floor(ttlMs / 3)));
    timer.unref?.();
    return () => clearInterval(timer);
  }

  onModuleDestroy() {
    this.link.close();
  }
}
