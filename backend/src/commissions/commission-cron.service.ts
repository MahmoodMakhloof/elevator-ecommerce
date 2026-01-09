import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { CommissionInvoiceService } from './commission-invoice.service';
import { TraderLedgerService } from './trader-ledger.service';
import { subMonths } from 'date-fns';

@Injectable()
export class CommissionCronService {
  private readonly logger = new Logger(CommissionCronService.name);

  constructor(
    private commissionInvoiceService: CommissionInvoiceService,
    private traderLedgerService: TraderLedgerService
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
   * Daily commission summary report (optional)
   * Runs every day at 8 PM
   */
  @Cron('0 20 * * *', {
    name: 'daily-commission-summary',
    timeZone: 'Africa/Cairo',
  })
  async dailyCommissionSummary() {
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
