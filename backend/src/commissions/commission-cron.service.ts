import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { CommissionInvoiceService } from './commission-invoice.service';
import { TraderLedgerService } from './trader-ledger.service';
import { PrismaService } from '../prisma/prisma.service';
import { CronLockService } from '../common/cron-lock.service';
import { subMonths } from 'date-fns';

@Injectable()
export class CommissionCronService {
  private readonly logger = new Logger(CommissionCronService.name);

  constructor(
    private commissionInvoiceService: CommissionInvoiceService,
    private traderLedgerService: TraderLedgerService,
    private prisma: PrismaService,
    private cronLock: CronLockService
  ) {}

  /**
   * Generate monthly invoices
   * Runs on the 1st of each month at midnight
   */
  @Cron('0 0 1 * *', {
    name: 'generate-monthly-invoices',
    timeZone: 'Africa/Cairo', // Egypt timezone
  })
  async generateMonthlyInvoices() {
    return this.cronLock.withLock('generateMonthlyInvoices', 30 * 60_000, () => this.generateMonthlyInvoicesLocked());
  }

  private async generateMonthlyInvoicesLocked() {
    this.logger.log('=== Starting monthly invoice generation ===');

    try {
      // Generate invoices for the previous month
      const lastMonth = subMonths(new Date(), 1);
      const year = lastMonth.getFullYear();
      const month = lastMonth.getMonth();

      this.logger.log(`Generating invoices for ${year}-${month + 1}`);

      const results = await this.commissionInvoiceService.generateMonthlyInvoices(year, month);

      const successCount = results.filter((r) => r.success).length;
      const failCount = results.filter((r) => !r.success).length;

      this.logger.log(
        `=== Invoice generation complete: ${successCount} successful, ${failCount} failed ===`
      );

      if (failCount > 0) {
        this.logger.error(
          'Failed invoices:',
          results.filter((r) => !r.success)
        );
      }
    } catch (error) {
      this.logger.error('Failed to generate monthly invoices:', error);
    }
  }

  /**
   * Generate monthly ledgers
   * Runs on the 1st of each month at 1 AM (after invoices are generated)
   */
  @Cron('0 1 1 * *', {
    name: 'generate-monthly-ledgers',
    timeZone: 'Africa/Cairo',
  })
  async generateMonthlyLedgers() {
    return this.cronLock.withLock('generateMonthlyLedgers', 30 * 60_000, () => this.generateMonthlyLedgersLocked());
  }

  private async generateMonthlyLedgersLocked() {
    this.logger.log('=== Starting monthly ledger generation ===');

    try {
      // Generate ledgers for the previous month
      const lastMonth = subMonths(new Date(), 1);
      const year = lastMonth.getFullYear();
      const month = lastMonth.getMonth();

      this.logger.log(`Generating ledgers for ${year}-${month + 1}`);

      const results = await this.traderLedgerService.generateAllLedgersForMonth(year, month);

      const successCount = results.filter((r) => r.success).length;
      const failCount = results.filter((r) => !r.success).length;

      this.logger.log(
        `=== Ledger generation complete: ${successCount} successful, ${failCount} failed ===`
      );

      if (failCount > 0) {
        this.logger.error(
          'Failed ledgers:',
          results.filter((r) => !r.success)
        );
      }
    } catch (error) {
      this.logger.error('Failed to generate monthly ledgers:', error);
    }
  }

  /**
   * Check for overdue invoices
   * Runs daily at 9 AM
   */
  @Cron('0 9 * * *', {
    name: 'check-overdue-invoices',
    timeZone: 'Africa/Cairo',
  })
  async checkOverdueInvoices() {
    return this.cronLock.withLock('checkOverdueInvoices', 10 * 60_000, () => this.checkOverdueInvoicesLocked());
  }

  private async checkOverdueInvoicesLocked() {
    this.logger.log('=== Checking for overdue invoices ===');

    try {
      const overdueInvoices = await this.commissionInvoiceService.checkOverdueInvoices();

      if (overdueInvoices.length > 0) {
        this.logger.warn(`Found ${overdueInvoices.length} overdue invoices`);
        this.logger.warn(
          'Overdue invoice numbers:',
          overdueInvoices.map((inv) => inv.invoiceNumber)
        );
      } else {
        this.logger.log('No overdue invoices found');
      }
    } catch (error) {
      this.logger.error('Failed to check overdue invoices:', error);
    }
  }

  /**
   * Daily ledger-integrity verification.
   * The immutable ledger is the financial source of truth — any drift between
   * ledger-derived balances and stored trader balances must surface loudly.
   * Runs daily at 3 AM Egypt time; alerts all admins on any discrepancy.
   */
  @Cron('0 3 * * *', {
    name: 'verify-ledger-integrity',
    timeZone: 'Africa/Cairo',
  })
  async verifyLedgerIntegrity() {
    return this.cronLock.withLock('verifyLedgerIntegrity', 30 * 60_000, () => this.verifyLedgerIntegrityLocked());
  }

  private async verifyLedgerIntegrityLocked() {
    this.logger.log('=== Starting daily ledger integrity verification ===');

    try {
      const traders = await this.prisma.traderProfile.findMany({
        select: { id: true, companyName: true },
      });

      const broken: Array<{ traderId: string; companyName: string; discrepancy: number; badEntries: number }> = [];

      for (const trader of traders) {
        try {
          const result = await this.traderLedgerService.verifyLedgerBalance(trader.id);
          if (!result.integrity) {
            broken.push({
              traderId: trader.id,
              companyName: trader.companyName,
              discrepancy: result.discrepancy,
              badEntries: result.discrepancies.length,
            });
          }
        } catch (error) {
          this.logger.error(`Ledger verification failed for trader ${trader.id}:`, error);
        }
      }

      if (broken.length === 0) {
        this.logger.log(`=== Ledger integrity OK for all ${traders.length} traders ===`);
        return;
      }

      this.logger.error(`=== LEDGER INTEGRITY FAILURES: ${broken.length} trader(s) ===`, broken);

      const admins = await this.prisma.user.findMany({
        where: { role: 'ADMIN', isActive: true },
        select: { id: true },
      });
      if (admins.length) {
        const summary = broken
          .map((b) => `${b.companyName}: فرق ${b.discrepancy.toFixed(2)} ج (${b.badEntries} قيد غير متطابق)`)
          .join(' · ');
        await this.prisma.notification.createMany({
          data: admins.map((a) => ({
            userId: a.id,
            type: 'SYSTEM_ALERT' as any,
            title: `⚠️ خلل في توازن دفتر العمولات (${broken.length} مورّد)`,
            message: `فحص الدفتر اليومي اكتشف عدم تطابق بين الأرصدة والقيود: ${summary}. راجع صفحة دفاتر الموردين فوراً.`,
            metadata: { broken } as any,
          })),
        });
      }
    } catch (error) {
      this.logger.error('Ledger integrity verification crashed:', error);
    }
  }

  /**
   * Daily commission summary report (optional)
   * Runs every day at 8 PM
   */
  @Cron('0 20 * * *', {
    name: 'daily-commission-summary',
    timeZone: 'Africa/Cairo',
  })
  async dailyCommissionSummary() {
    return this.cronLock.withLock('dailyCommissionSummary', 10 * 60_000, () => this.dailyCommissionSummaryLocked());
  }

  private async dailyCommissionSummaryLocked() {
    this.logger.log('=== Generating daily commission summary ===');

    try {
      // Get today's date range
      const today = new Date();
      const startOfDay = new Date(today.setHours(0, 0, 0, 0));
      const endOfDay = new Date(today.setHours(23, 59, 59, 999));

      // This could be expanded to send email reports to admins
      this.logger.log(`Daily summary for ${startOfDay.toDateString()}`);
      // TODO: Implement email reporting
    } catch (error) {
      this.logger.error('Failed to generate daily summary:', error);
    }
  }
}
