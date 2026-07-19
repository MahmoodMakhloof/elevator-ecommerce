import { Global, Module } from '@nestjs/common';
import { CronLockService } from './cron-lock.service';

/** Global so every module's cron services can inject CronLockService without wiring. */
@Global()
@Module({
  providers: [CronLockService],
  exports: [CronLockService],
})
export class CronLockModule {}
