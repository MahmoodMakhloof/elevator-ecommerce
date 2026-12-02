import { Injectable, Logger, Optional } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { CommissionService } from './commission.service';
import { CronLockService } from '../common/cron-lock.service';
import { TraderLedgerService } from './trader-ledger.service';

/**
 * Durable safety net for the deferred commission accruals.
 *
 * Status updates (SubOrder/CabinOrder → DELIVERED) commit first
 * and accrual runs afterwards in its own transaction; a crash or error between
 * the two leaves a delivered record with commissionAccrued = false and no
 * CommissionRecord. The accrual methods themselves are idempotent (row lock +
 * commissionAccrued re-check), so re-invoking them here is always safe.
 */
@Injectable()
export class AccrualReconciliationCronService {
  private readonly logger = new Logger(AccrualReconciliationCronService.name);

  /** Per-entity cap per run so a large backlog cannot starve a cron tick. */
  private static readonly BATCH_SIZE = 100;

  /**
   * Skip rows updated in the last 10 minutes: the in-request accrual that
   * normally follows the status update may still be in flight.
   */
  private static readonly GRACE_MS = 10 * 60 * 1000;

  constructor(
    private prisma: PrismaService,
    private commissionService: CommissionService,
    private cronLock: CronLockService,
    @Optional() private traderLedger?: TraderLedgerService,
  ) {}

  /**
   * Nightly: recompute every trader's dues balance from the ledger and compare
   * it with the cached commissionBalance (docs/MONEY.md). Read-only; drift is
   * logged as an error for finance to investigate, never auto-corrected.
   */
  @Cron('17 3 * * *', {
    name: 'reconcile-trader-dues-ledger',
    timeZone: 'Africa/Cairo',
  })
  async reconcileTraderDuesLedger() {
    if (!this.traderLedger) return null;
    return this.cronLock.withLock('reconcile-trader-dues-ledger', 30 * 60_000, () =>
      this.traderLedger!.reconcileAllTraders(),
    );
  }

  @Cron('*/30 * * * *', {
    name: 'reconcile-missing-accruals',
    timeZone: 'Africa/Cairo',
  })
  async reconcileMissingAccruals() {
    return this.cronLock.withLock('reconcile-missing-accruals', 20 * 60_000, () =>
      this.reconcileMissingAccrualsLocked(),
    );
  }

  private async reconcileMissingAccrualsLocked() {
    const cutoff = new Date(Date.now() - AccrualReconciliationCronService.GRACE_MS);

    const results = {
      subOrders: await this.sweep(
        'SubOrder',
        await this.prisma.subOrder.findMany({
          where: {
            status: 'DELIVERED',
            commissionAccrued: false,
            traderId: { not: null },
            updatedAt: { lt: cutoff },
          },
          select: { id: true },
          take: AccrualReconciliationCronService.BATCH_SIZE,
        }),
        (id) => this.commissionService.accrueCommission(id),
      ),
      cabinOrders: await this.sweep(
        'CabinOrder',
        await this.prisma.cabinOrder.findMany({
          where: {
            status: 'DELIVERED',
            commissionAccrued: false,
            updatedAt: { lt: cutoff },
          },
          select: { id: true },
          take: AccrualReconciliationCronService.BATCH_SIZE,
        }),
        (id) => this.commissionService.accrueCabinOrderCommission(id),
      ),
    };

    const total = Object.values(results).reduce((acc, r) => acc + r.found, 0);
    if (total > 0) {
      this.logger.warn(
        `Accrual reconciliation: ${JSON.stringify(results)} (found = delivered rows missing commission)`,
      );
    }
    return results;
  }

  private async sweep(
    label: string,
    rows: Array<{ id: string }>,
    accrue: (id: string) => Promise<unknown>,
  ) {
    let recovered = 0;
    let failed = 0;
    for (const row of rows) {
      try {
        await accrue(row.id);
        recovered++;
        this.logger.warn(`Recovered missing commission accrual for ${label} ${row.id}`);
      } catch (error) {
        failed++;
        this.logger.error(
          `Reconciliation accrual failed for ${label} ${row.id}: ${(error as Error).message}`,
        );
      }
    }
    return { found: rows.length, recovered, failed };
  }
}
