import { Injectable, Logger, OnModuleDestroy, Optional } from '@nestjs/common';
import { ThrottlerStorage } from '@nestjs/throttler';
import { ThrottlerStorageRecord } from '@nestjs/throttler/dist/throttler-storage-record.interface';
import { RedisHealthRegistry, RedisLink, RedisLinkStatus } from './redis-link';

interface MemoryRecord {
  totalHits: number;
  expiresAt: number;
  blockExpiresAt: number;
  isBlocked: boolean;
}

/** How often the in-memory fallback drops expired records. */
const MEMORY_SWEEP_MS = 60_000;
const DEFAULT_MEMORY_MAX_KEYS = 100_000;

/**
 * Distributed Redis-backed storage for @nestjs/throttler.
 *
 * Counts are kept per (client key, throttler name) and expire after the
 * configured TTL. When the limit is exceeded a separate block key is set with
 * the block duration so the guard can return 429 responses across all running
 * backend instances.
 *
 * If Redis is unavailable (at startup or later) the storage falls back to an
 * in-memory Map, so limits keep applying per process; the connection keeps
 * retrying and counting moves back to Redis as soon as it is up. The state is
 * logged on every transition and reported by /health/readiness.
 *
 * The Map is bounded: expired records are swept every minute and at most
 * THROTTLE_MEMORY_MAX_KEYS (default 100k) are kept, oldest-touched first out,
 * so a flood of distinct client keys cannot grow it without limit.
 */
@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage, OnModuleDestroy {
  private readonly logger = new Logger(RedisThrottlerStorage.name);
  private readonly memory = new Map<string, MemoryRecord>();
  private readonly memoryMaxKeys = Math.max(
    1,
    parseInt(process.env.THROTTLE_MEMORY_MAX_KEYS || String(DEFAULT_MEMORY_MAX_KEYS), 10) || DEFAULT_MEMORY_MAX_KEYS,
  );
  private readonly link: RedisLink;
  private readonly sweepTimer: NodeJS.Timeout;
  private capWarned = false;
  private lastCapSweepAt = 0;

  constructor(@Optional() registry?: RedisHealthRegistry) {
    this.link = new RedisLink('throttler', this.logger);
    registry?.register('throttler', this);
    this.sweepTimer = setInterval(() => this.sweepMemory(), MEMORY_SWEEP_MS);
    this.sweepTimer.unref?.();
  }

  get redisStatus(): RedisLinkStatus {
    return this.link.status();
  }

  /** Records currently held by the in-memory fallback. */
  get memorySize(): number {
    return this.memory.size;
  }

  private isDead(record: MemoryRecord, now: number): boolean {
    return record.expiresAt <= now && (!record.isBlocked || record.blockExpiresAt <= now);
  }

  private sweepMemory(now = Date.now()): void {
    for (const [key, record] of this.memory) {
      if (this.isDead(record, now)) this.memory.delete(key);
    }
  }

  private hitKey(key: string, throttlerName: string): string {
    return `throttle:hits:${key}:${throttlerName}`;
  }

  private blockKey(key: string, throttlerName: string): string {
    return `throttle:block:${key}:${throttlerName}`;
  }

  private memoryKey(key: string, throttlerName: string): string {
    return `${key}:${throttlerName}`;
  }

  private incrementMemory(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): ThrottlerStorageRecord {
    const now = Date.now();
    const memoryKey = this.memoryKey(key, throttlerName);
    let record = this.memory.get(memoryKey);

    // An active block outlives the hit window: only a fully dead record resets.
    if (!record || this.isDead(record, now)) {
      record = {
        totalHits: 0,
        expiresAt: now + ttl,
        blockExpiresAt: 0,
        isBlocked: false,
      };
    }

    if (record.isBlocked && record.blockExpiresAt <= now) {
      record.isBlocked = false;
      record.totalHits = 0;
      record.expiresAt = now + ttl;
    }

    record.totalHits += 1;

    if (record.totalHits > limit && !record.isBlocked) {
      record.isBlocked = true;
      record.blockExpiresAt = now + blockDuration;
    }

    // Delete + set moves the key to the end, so Map order is least-recently-hit first.
    this.memory.delete(memoryKey);
    if (this.memory.size >= this.memoryMaxKeys) {
      // A full scan per insert would be quadratic under a flood; at most once a second.
      if (now - this.lastCapSweepAt >= 1_000) {
        this.lastCapSweepAt = now;
        this.sweepMemory(now);
      }
      if (this.memory.size >= this.memoryMaxKeys && !this.capWarned) {
        this.capWarned = true;
        this.logger.warn(
          `In-memory throttler reached ${this.memoryMaxKeys} live keys; evicting least-recently-hit (THROTTLE_MEMORY_MAX_KEYS)`,
        );
      }
      for (const oldest of this.memory.keys()) {
        if (this.memory.size < this.memoryMaxKeys) break;
        this.memory.delete(oldest);
      }
    }
    this.memory.set(memoryKey, record);

    return {
      totalHits: record.totalHits,
      timeToExpire: Math.max(0, Math.ceil((record.expiresAt - now) / 1000)),
      isBlocked: record.isBlocked,
      timeToBlockExpire: Math.max(
        0,
        Math.ceil((record.blockExpiresAt - now) / 1000),
      ),
    };
  }

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const redis = this.link.client;
    if (!redis || !this.link.available) {
      return this.incrementMemory(key, ttl, limit, blockDuration, throttlerName);
    }

    const hitKey = this.hitKey(key, throttlerName);
    const blockKey = this.blockKey(key, throttlerName);
    const ttlMs = ttl;
    const blockDurationMs = blockDuration;

    try {
      const pipeline = redis.pipeline();
      pipeline.exists(blockKey);
      pipeline.incr(hitKey);
      pipeline.pttl(hitKey);

      const [blockExistsReply, hitsReply, pttlReply] = (await pipeline.exec()) as [
        [Error | null, number],
        [Error | null, number],
        [Error | null, number],
      ];

      const isBlocked = !!blockExistsReply[1];
      let totalHits = hitsReply[1];
      let timeToExpire = Math.max(0, Math.ceil(pttlReply[1] / 1000));

      if (timeToExpire === 0 && totalHits === 1) {
        await redis.pexpire(hitKey, ttlMs);
        timeToExpire = Math.ceil(ttlMs / 1000);
      }

      let timeToBlockExpire = 0;
      if (totalHits > limit && !isBlocked) {
        await redis.psetex(blockKey, blockDurationMs, '1');
        timeToBlockExpire = Math.ceil(blockDurationMs / 1000);
      } else if (isBlocked) {
        const blockTtl = await redis.pttl(blockKey);
        timeToBlockExpire = Math.max(0, Math.ceil(blockTtl / 1000));
      }

      return {
        totalHits,
        timeToExpire,
        isBlocked: isBlocked || totalHits > limit,
        timeToBlockExpire,
      };
    } catch (err) {
      this.logger.warn(
        `Redis throttler increment failed, falling back to memory: ${(err as Error).message}`,
      );
      return this.incrementMemory(key, ttl, limit, blockDuration, throttlerName);
    }
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.sweepTimer);
    this.link.close();
  }
}
