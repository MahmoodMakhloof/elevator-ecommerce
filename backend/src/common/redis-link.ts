import { Injectable, Logger } from '@nestjs/common';
import Redis, { RedisOptions } from 'ioredis';

export type RedisLinkState = 'disabled' | 'connecting' | 'ready' | 'down';

export interface RedisLinkStatus {
  state: RedisLinkState;
  /** True only while commands can be sent right now. */
  available: boolean;
  /** When the current state began (ISO). */
  since: string;
  lastError: string | null;
}

/** Longest wait between reconnect attempts while Redis is down. */
export const REDIS_RECONNECT_MAX_DELAY_MS = 30_000;

/** 0.5s, 1s, 2s … capped at 30s; never gives up, so an outage heals without a restart. */
export function redisReconnectDelay(times: number): number {
  return Math.min(500 * 2 ** Math.min(Math.max(times, 1) - 1, 6), REDIS_RECONNECT_MAX_DELAY_MS);
}

/**
 * Whether several backend instances share this database. Decides what happens
 * to cron jobs while Redis is down: a single instance runs them unguarded, a
 * multi-instance deployment skips them rather than run them N times.
 */
export function isMultiInstance(env: NodeJS.ProcessEnv = process.env): boolean {
  return ['1', 'true', 'yes'].includes(String(env.MULTI_INSTANCE ?? '').trim().toLowerCase());
}

/**
 * One ioredis connection plus an observable availability state.
 *
 * Replaces the old "ping once, cache the answer forever, never reconnect"
 * pattern: the client reconnects with capped backoff, commands fail fast while
 * disconnected (no offline queue, so callers fall back instead of hanging),
 * and every up/down transition is logged once.
 *
 * THROTTLE_STORAGE=memory disables Redis entirely (state `disabled`).
 */
export class RedisLink {
  readonly client?: Redis;
  private state: RedisLinkState;
  private sinceMs = Date.now();
  private lastError: string | null = null;
  private closing = false;

  constructor(
    private readonly label: string,
    private readonly logger: Logger,
    env: NodeJS.ProcessEnv = process.env,
  ) {
    if (env.THROTTLE_STORAGE === 'memory') {
      this.state = 'disabled';
      this.logger.log(`${label}: Redis disabled (THROTTLE_STORAGE=memory)`);
      return;
    }
    this.state = 'connecting';
    const common: RedisOptions = {
      retryStrategy: redisReconnectDelay,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: 5_000,
    };
    this.client = env.REDIS_URL
      ? new Redis(env.REDIS_URL, common)
      : new Redis({
          host: env.REDIS_HOST || 'localhost',
          port: parseInt(env.REDIS_PORT || '6379', 10),
          password: env.REDIS_PASSWORD || undefined,
          db: parseInt(env.REDIS_DB || '0', 10),
          ...common,
        });

    this.client.on('ready', () => {
      const recovered = this.state === 'down';
      this.setState('ready');
      this.logger.log(recovered ? `${label}: Redis connection restored` : `${label}: Redis connected`);
    });
    this.client.on('error', (err: Error) => {
      this.lastError = err.message;
      this.logger.debug(`${label}: Redis error: ${err.message}`);
    });
    this.client.on('close', () => {
      if (this.closing) return;
      if (this.state === 'ready') {
        this.setState('down');
        this.logger.warn(`${label}: Redis connection lost — degraded until it reconnects`);
      } else if (this.state === 'connecting') {
        this.setState('down');
        this.logger.warn(
          `${label}: Redis unavailable at startup (${this.lastError ?? 'connection closed'}) — degraded, retrying in the background`,
        );
      }
    });
  }

  private setState(next: RedisLinkState): void {
    if (this.state === next) return;
    this.state = next;
    this.sinceMs = Date.now();
  }

  get available(): boolean {
    return this.state === 'ready' && this.client?.status === 'ready';
  }

  status(): RedisLinkStatus {
    return {
      state: this.state,
      available: this.available,
      since: new Date(this.sinceMs).toISOString(),
      lastError: this.state === 'ready' ? null : this.lastError,
    };
  }

  close(): void {
    this.closing = true;
    // disconnect() (not quit()) also cancels a pending reconnect attempt.
    this.client?.disconnect();
  }
}

export interface RedisDependency {
  readonly redisStatus: RedisLinkStatus;
}

/**
 * Where Redis-backed services report in so readiness can see them. Lives in
 * the global CronLockModule; services register in their constructor.
 */
@Injectable()
export class RedisHealthRegistry {
  private readonly deps = new Map<string, RedisDependency>();

  register(name: string, dep: RedisDependency): void {
    this.deps.set(name, dep);
  }

  snapshot(): Record<string, RedisLinkStatus> {
    const out: Record<string, RedisLinkStatus> = {};
    for (const [name, dep] of this.deps) out[name] = dep.redisStatus;
    return out;
  }
}
