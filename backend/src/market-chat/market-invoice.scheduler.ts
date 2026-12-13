import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { CronLockService } from '../common/cron-lock.service';
import { MarketInvoiceService } from './market-invoice.service';

const TICK_MS = 5 * 60_000;

/**
 * Every 5 minutes (cron lock): expire unpaid invoices, count a shipped order as received after
 * `market.managed.autoReceiptDays`, and credit the trader once the hold window (`market.managed.holdHours`) is over.
 * Each step is idempotent (conditional claims), so a double run or two instances cannot settle twice.
 */
@Injectable()
export class MarketInvoiceScheduler {
  private readonly logger = new Logger(MarketInvoiceScheduler.name);

  constructor(
    private readonly cronLock: CronLockService,
    private readonly invoices: MarketInvoiceService,
  ) {}

  @Interval('market-invoices', TICK_MS)
  async tick(): Promise<void> {
    await this.cronLock.withLock('market-invoices', 10 * 60_000, () => this.runOnce());
  }

  async runOnce(now = new Date()): Promise<{ expired: number; autoReceived: number; released: number }> {
    const out = { expired: 0, autoReceived: 0, released: 0 };
    const steps: Array<[keyof typeof out, () => Promise<number>]> = [
      ['expired', () => this.invoices.expireDue(now)],
      ['autoReceived', () => this.invoices.autoReceiveDue(now)],
      ['released', () => this.invoices.releaseDue(now)],
    ];
    for (const [name, step] of steps) {
      try {
        out[name] = await step();
      } catch (err) {
        this.logger.error(`market-invoices ${name} failed: ${(err as Error).message}`);
      }
    }
    return out;
  }
}
