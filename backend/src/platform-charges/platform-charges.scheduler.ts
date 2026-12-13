import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { CronLockService } from '../common/cron-lock.service';
import { PlatformChargeIssuerService } from './platform-charge-issuer.service';

/** Daily 04:10 Cairo: maintenance-contract commission invoices (one lock holder runs it; the issue key makes a re-run harmless). */
@Injectable()
export class PlatformChargesScheduler {
  private readonly logger = new Logger(PlatformChargesScheduler.name);

  constructor(
    private readonly cronLock: CronLockService,
    private readonly issuer: PlatformChargeIssuerService,
  ) {}

  @Cron('10 4 * * *', { name: 'platform-charges-contract-commission', timeZone: 'Africa/Cairo' })
  async contractCommissions(): Promise<void> {
    await this.cronLock
      .withLock('platform-charges-contract-commission', 15 * 60_000, async () => {
        const r = await this.issuer.issueContractCommissions();
        if (r.created > 0) this.logger.log(`Issued ${r.created} contract commission invoice(s) across ${r.contracts} contract(s)`);
      })
      .catch((e) => this.logger.error(`contract commission sweep failed: ${(e as Error).message}`));
  }
}
