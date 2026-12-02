import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { CronLockService } from '../common/cron-lock.service';
import { MarketDealsService } from './market-deals.service';
import { MarketAlternativesService } from './market-alternatives.service';

const TICK_MS = 5 * 60_000;

/**
 * Every 5 minutes (cron lock):
 *  1. «هل اشتريت؟» prompts for open-market requests (24 h after a reveal, again at close/expiry);
 *  2. «هل اشتريت الإعلان؟» prompts for used-listing reveals (24 h after, again on «مباع»);
 *  3. «أقبل قطع مستعملة»: tell sellers of matching used listings (a wanted ad on the customer's behalf).
 * The no-response rescue runs in OpenMarketScheduler.staleAlert (every minute).
 */
@Injectable()
export class MarketCompleteScheduler {
  private readonly logger = new Logger(MarketCompleteScheduler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cronLock: CronLockService,
    private readonly deals: MarketDealsService,
    private readonly alternatives: MarketAlternativesService,
  ) {}

  @Interval('market-complete', TICK_MS)
  async tick(): Promise<void> {
    await this.cronLock.withLock('market-complete', 10 * 60_000, () => this.runOnce());
  }

  async runOnce(now = new Date()): Promise<void> {
    const steps: Array<[string, () => Promise<unknown>]> = [
      ['deal-prompts', () => this.deals.promptRequests(now)],
      ['used-deal-prompts', () => this.deals.promptUsed(now)],
      ['accept-used', () => this.acceptUsed(now)],
    ];
    for (const [name, step] of steps) {
      try {
        await step();
      } catch (err) {
        this.logger.error(`market-complete ${name} failed: ${(err as Error).message}`);
      }
    }
  }

  private async acceptUsed(now: Date) {
    const due = await this.prisma.partRequest.findMany({
      where: { acceptUsed: true, usedNotifiedAt: null, status: 'OPEN', hiddenAt: null, expiresAt: { gt: now } },
      orderBy: { createdAt: 'asc' },
      take: 20,
      select: { id: true },
    });
    for (const r of due) await this.alternatives.announceToUsedSellers(r.id, now);
  }
}
