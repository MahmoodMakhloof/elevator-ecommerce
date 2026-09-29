import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { CronLockService } from '../common/cron-lock.service';
import { MaintenanceService } from './maintenance.service';

/**
 * Daily maintenance-contract sweep (Cairo 06:15): next month's invoice and
 * visits ~7 days ahead, renewal reminders 14 days before the end, expiry.
 * Every step is idempotent, so the lock is an optimisation, not a guarantee.
 */
@Injectable()
export class MaintenanceCronService {
  private readonly logger = new Logger(MaintenanceCronService.name);

  constructor(
    private readonly maintenance: MaintenanceService,
    private readonly cronLock: CronLockService,
  ) {}

  @Cron('15 6 * * *', { name: 'maintenance-daily', timeZone: 'Africa/Cairo' })
  async daily() {
    return this.cronLock.withLock('maintenance-daily', 30 * 60_000, async () => {
      const stats = await this.maintenance.runDaily();
      if (Object.values(stats).some((v) => v > 0)) {
        this.logger.log(`Maintenance sweep: ${JSON.stringify(stats)}`);
      }
      return stats;
    });
  }
}
