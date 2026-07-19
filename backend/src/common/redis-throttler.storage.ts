import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ThrottlerStorage } from '@nestjs/throttler';
import { ThrottlerStorageRecord } from '@nestjs/throttler/dist/throttler-storage-record.interface';
import Redis from 'ioredis';

interface MemoryRecord {
  totalHits: number;
  expiresAt: number;
  blockExpiresAt: number;
  isBlocked: boolean;
}

/**
 * Distributed Redis-backed storage for @nestjs/throttler.
 *
 * Counts are kept per (client key, throttler name) and expire after the
 * configured TTL. When the limit is exceeded a separate block key is set with
 * the block duration so the guard can return 429 responses across all running
 * backend instances.
 *
 * If Redis is unavailable the storage transparently falls back to an in-memory
 * Map so local development and isolated tests keep working. Production deploys
 * should always provide a Redis instance to benefit from distributed limiting.
 */
@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage, OnModuleDestroy {
  private readonly logger = new Logger(RedisThrottlerStorage.name);
  private readonly memory = new Map<string, MemoryRecord>();
  private redis?: Redis;
  private redisAvailable = false;
  private redisChecked = false;

  constructor() {
    const url = process.env.REDIS_URL;
    if (process.env.THROTTLE_STORAGE === 'memory') {
      this.logger.log('Throttler storage explicitly set to memory');
      return;
    }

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
      this.logger.debug(`Redis throttler connection error: ${err.message}`);
    });
  }

  private async ensureRedis(): Promise<boolean> {
    if (process.env.THROTTLE_STORAGE === 'memory') return false;
    if (this.redisChecked) return this.redisAvailable;
    this.redisChecked = true;

    if (!this.redis) return false;

    try {
      await this.redis.ping();
      this.redisAvailable = true;
      this.logger.log('Redis throttler storage connected');
    } catch (err) {
      this.redisAvailable = false;
      this.logger.warn(
        `Redis unavailable, throttler falling back to in-memory storage: ${(err as Error).message}`,
      );
    }
    return this.redisAvailable;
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

    if (!record || record.expiresAt <= now) {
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
    const useRedis = await this.ensureRedis();
    if (!useRedis || !this.redis) {
      return this.incrementMemory(key, ttl, limit, blockDuration, throttlerName);
    }

    const hitKey = this.hitKey(key, throttlerName);
    const blockKey = this.blockKey(key, throttlerName);
    const ttlMs = ttl;
    const blockDurationMs = blockDuration;

    try {
      const pipeline = this.redis.pipeline();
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
        await this.redis.pexpire(hitKey, ttlMs);
        timeToExpire = Math.ceil(ttlMs / 1000);
      }

      let timeToBlockExpire = 0;
      if (totalHits > limit && !isBlocked) {
        await this.redis.psetex(blockKey, blockDurationMs, '1');
        timeToBlockExpire = Math.ceil(blockDurationMs / 1000);
      } else if (isBlocked) {
        const blockTtl = await this.redis.pttl(blockKey);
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
    if (this.redis) {
      await this.redis.quit().catch(() => undefined);
    }
  }
}
