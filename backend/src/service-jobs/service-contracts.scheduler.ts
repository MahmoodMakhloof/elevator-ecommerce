import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { CronLockService } from '../common/cron-lock.service';
import { ProvidersService } from '../providers/providers.service';
import { ServiceContractsService } from './service-contracts.service';
import { ServiceDealsService } from './service-deals.service';

const BADGE_BATCH = 500;

/**
 * Maintenance contracts and deal confirmation background work (each step
 * idempotent: conditional updates / claimed timestamps, under a cron lock):
 *  - every 15 min: proposal expiry (14 days), contract completion at its end,
 *    renewal notices (30 days before the end), "visit tomorrow" reminders,
 *    auto-confirm logged visits after 7 days / mark scheduled ones MISSED after
 *    10 days, and «اتفقت مع مين؟ بكام؟» questions that are due;
 *  - nightly: trust badges of every provider (they are also refreshed on change).
 */
@Injectable()
export class ServiceContractsScheduler {
  private readonly logger = new Logger(ServiceContractsScheduler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cronLock: CronLockService,
    private readonly contracts: ServiceContractsService,
    private readonly deals: ServiceDealsService,
    private readonly providers: ProvidersService,
  ) {}

  @Cron(CronExpression.EVERY_10_MINUTES, { name: 'service-contracts-tick' })
  async tick(): Promise<void> {
    await this.cronLock.withLock('service-contracts-tick', 9 * 60_000, async () => {
      for (const [name, step] of [
        ['expire-proposals', () => this.contracts.expireProposals()],
        ['complete', () => this.contracts.completeEnded()],
        ['renewal', () => this.contracts.renewalNotices()],
        ['visit-reminders', () => this.contracts.visitReminders()],
        ['settle-visits', () => this.contracts.settleVisits()],
        ['deal-questions', () => this.deals.askDue()],
      ] as Array<[string, () => Promise<unknown>]>) {
        try {
          await step();
        } catch (err) {
          this.logger.error(`service contracts ${name} failed: ${(err as Error).message}`);
        }
      }
    });
  }

  @Cron('0 40 2 * * *', { name: 'service-provider-badges' })
  async nightlyBadges(now = new Date()): Promise<number> {
    let done = 0;
    await this.cronLock.withLock('service-provider-badges', 60 * 60_000, async () => {
      let cursor: string | undefined;
      for (;;) {
        const rows = await this.prisma.serviceProviderProfile.findMany({
          select: { id: true },
          orderBy: { id: 'asc' },
          take: BADGE_BATCH,
          ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
        });
        for (const r of rows) {
          await this.providers.refreshBadges(r.id, now).catch((err) => this.logger.warn(`badges ${r.id}: ${(err as Error).message}`));
          done++;
        }
        if (rows.length < BADGE_BATCH) break;
        cursor = rows[rows.length - 1].id;
      }
    });
    return done;
  }
}
