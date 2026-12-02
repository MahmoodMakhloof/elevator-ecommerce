import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { CronLockService } from '../common/cron-lock.service';
import { GeoService } from './geo.service';

/**
 * Nightly pass mapping new legacy `governorate` texts (traders, addresses,
 * maintenance, completed projects, service requests) to `regionId`, until
 * every writer sends a regionId itself (docs/GEOGRAPHY.md, phase 2).
 */
@Injectable()
export class GeoBackfillCron {
  private readonly logger = new Logger(GeoBackfillCron.name);

  constructor(
    private readonly geo: GeoService,
    private readonly cronLock: CronLockService,
  ) {}

  @Cron('17 3 * * *', { name: 'geo-backfill-regions', timeZone: 'Africa/Cairo' })
  async run() {
    return this.cronLock.withLock('geoBackfillRegions', 20 * 60_000, async () => {
      const report = await this.geo.backfillRegions();
      const matched = report.reduce((n, r) => n + r.matched, 0);
      if (matched) this.logger.log(`Mapped ${matched} governorate texts to regions`);
      return report;
    });
  }
}
