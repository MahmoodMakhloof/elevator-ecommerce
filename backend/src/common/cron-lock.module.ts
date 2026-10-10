import { Global, Module } from '@nestjs/common';
import { CronLockService } from './cron-lock.service';
import { RedisHealthRegistry } from './redis-link';

/**
 * Global so every module's cron services can inject CronLockService without
 * wiring. Also hosts RedisHealthRegistry, where the Redis-backed services
 * (cron lock, throttler storage) report their state for /health/readiness.
 */
@Global()
@Module({
  providers: [CronLockService, RedisHealthRegistry],
  exports: [CronLockService, RedisHealthRegistry],
})
export class CronLockModule {}
