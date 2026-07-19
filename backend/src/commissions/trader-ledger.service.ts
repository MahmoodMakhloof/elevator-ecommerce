import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CommissionStatus } from '@prisma/client';
import { startOfMonth, endOfMonth, format, subMonths } from 'date-fns';
import {
  Decimal,
  toDecimal,
  toNumber,
  round2,
} from '../common/money.util';

@Injectable()
export class TraderLedgerService {
  private readonly logger = new Logger(TraderLedgerService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Update ledger for a specific period
   * Recalculates all balances
   */
  async updateLedgerForPeriod(traderId: string, periodStart: Date, periodEnd: Date) {
    this.logger.log(
      `Updating ledger for trader ${traderId} for period ${format(periodStart, 'yyyy-MM')} `
    );

    // 1. Get the most recent prior ledger for the opening balance. An exact
    // previous-month lookup breaks whenever a month was skipped (the opening
    // balance silently resets to 0).
    const previousLedger = await this.prisma.traderLedger.findFirst({
      where: {
        traderId,
        periodStart: { lt: periodStart },
      },
      orderBy: { periodStart: 'desc' },
    });

    const openingBalance = toDecimal(previousLedger?.closingBalance ?? 0);

    // 2. Sum all commissions ACCRUED in this period
    const accruedResult = await this.prisma.commissionRecord.aggregate({
      where: {
        traderId,
        accruedAt: {
          gte: periodStart,
          lte: periodEnd,
        },
      },
      _sum: {
        margin: true,
      },
      _count: true,
    });

    const commissionAccrued = toDecimal(accruedResult._sum.margin ?? 0);
    const subOrderCount = accruedResult._count;

    // 3. Sum all payments PAID in this period (from commission invoices)
    const paidResult = await this.prisma.commissionRecord.aggregate({
      where: {
        traderId,
        status: CommissionStatus.PAID,
        paidAt: {
          gte: periodStart,
          lte: periodEnd,
        },
      },
      _sum: {
        margin: true,
      },
    });

    const commissionPaid = toDecimal(paidResult._sum.margin ?? 0);

    // 4. Calculate closing balance
    const closingBalance = round2(openingBalance.plus(commissionAccrued).minus(commissionPaid));

    // 5. Get invoice IDs for this period
    const invoices = await this.prisma.commissionInvoice.findMany({
      where: {
        traderId,
        periodStart: {
          gte: periodStart,
          lte: periodEnd,
        },
      },
      select: {
        id: true,
        invoiceNumber: true,
      },
    });

    // 6. Build period label
    const periodLabel = format(periodStart, 'MMMM yyyy');

    // 7. Build details JSON
    const details = {
      subOrderCount,
      invoiceIds: invoices.map((i) => i.id),
      invoiceNumbers: invoices.map((i) => i.invoiceNumber),
      calculatedAt: new Date().toISOString(),
    };

    // 8. Upsert ledger record
    const ledger = await this.prisma.traderLedger.upsert({
      where: {
        traderId_periodStart: {
          traderId,
          periodStart,
        },
      },
      create: {
        traderId,
        periodStart,
        periodEnd,
        periodLabel,
        openingBalance,
        commissionAccrued,
        commissionPaid,
        closingBalance,
        details: details as any,
      },
      update: {
        periodEnd,
        periodLabel,
        openingBalance,
        commissionAccrued,
        commissionPaid,
        closingBalance,
        details: details as any,
      },
    });

    this.logger.log(
      `Ledger updated for ${periodLabel}: Opening: ${toNumber(openingBalance)}, Accrued: ${toNumber(commissionAccrued)}, Paid: ${toNumber(commissionPaid)}, Closing: ${toNumber(closingBalance)}`
    );

    return ledger;
  }

  /**
   * Get ledger for a specific month
   */
  async getLedgerForTrader(traderId: string, year: number, month: number) {
    const periodStart = startOfMonth(new Date(year, month));

    const ledger = await this.prisma.traderLedger.findUnique({
      where: {
        traderId_periodStart: {
          traderId,
          periodStart,
        },
      },
      include: {
        trader: {
          select: {
            id: true,
            companyName: true,
            companySlug: true,
          },
        },
      },
    });

    if (!ledger) {
      // If ledger doesn't exist, create it
      const periodEnd = endOfMonth(periodStart);
      return this.updateLedgerForPeriod(traderId, periodStart, periodEnd);
    }

    return ledger;
  }

  /**
   * Get ledger history for a trader
   */
  async getLedgerHistory(traderId: string, limit = 12) {
    const ledgers = await this.prisma.traderLedger.findMany({
      where: { traderId },
      orderBy: { periodStart: 'desc' },
      take: limit,
    });

    return ledgers;
  }

  /**
   * Get current trader balance
   */
  async getTraderBalance(traderId: string) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
      select: {
        id: true,
        companyName: true,
        commissionBalance: true,
      },
    });

    if (!trader) {
      throw new NotFoundException(`Trader ${traderId} not found`);
    }

    // Get latest ledger
    const latestLedger = await this.prisma.traderLedger.findFirst({
      where: { traderId },
      orderBy: { periodStart: 'desc' },
    });

    // Get unpaid invoices
    const unpaidInvoices = await this.prisma.commissionInvoice.findMany({
      where: {
        traderId,
        status: {
          in: ['ISSUED', 'OVERDUE'],
        },
      },
      select: {
        id: true,
        invoiceNumber: true,
        totalCommission: true,
        dueDate: true,
        status: true,
      },
      orderBy: { dueDate: 'asc' },
    });

    return {
      trader,
      currentBalance: trader.commissionBalance,
      lastLedgerPeriod: latestLedger?.periodLabel,
      lastLedgerClosingBalance: toNumber(latestLedger?.closingBalance ?? 0),
      unpaidInvoices,
      totalUnpaid: toNumber(
        unpaidInvoices.reduce((acc, inv) => acc.plus(inv.totalCommission), toDecimal(0))
      ),
    };
  }

  /**
   * Generate ledgers for all traders for a specific month
   * Called by cron job or admin
   */
  async generateAllLedgersForMonth(year: number, month: number) {
    this.logger.log(`Generating ledgers for all traders for ${year}-${month + 1}`);

    const periodStart = startOfMonth(new Date(year, month));
    const periodEnd = endOfMonth(new Date(year, month));

    // Get all traders who have commission records in this period
    const tradersWithActivity = await this.prisma.commissionRecord.groupBy({
      by: ['traderId'],
      where: {
        accruedAt: {
          gte: periodStart,
          lte: periodEnd,
        },
      },
    });

    this.logger.log(`Found ${tradersWithActivity.length} traders with activity`);

    const results = [];

    for (const { traderId } of tradersWithActivity) {
      try {
        const ledger = await this.updateLedgerForPeriod(traderId, periodStart, periodEnd);
        results.push({ traderId, success: true, ledgerId: ledger.id });
      } catch (error) {
        this.logger.error(`Failed to generate ledger for trader ${traderId}:`, error);
        results.push({ traderId, success: false, error: error.message });
      }
    }

    this.logger.log(`Generated ${results.filter((r) => r.success).length} ledgers successfully`);

    return results;
  }

  /**
   * Get ledger summary for admin dashboard
   */
  async getLedgerSummary(year: number, month: number) {
    const periodStart = startOfMonth(new Date(year, month));
    const periodEnd = endOfMonth(new Date(year, month));

    const [ledgers, totalAccrued, totalPaid] = await Promise.all([
      this.prisma.traderLedger.findMany({
        where: {
          periodStart,
        },
        include: {
          trader: {
            select: {
              id: true,
              companyName: true,
            },
          },
        },
        orderBy: {
          closingBalance: 'desc',
        },
      }),
      this.prisma.traderLedger.aggregate({
        where: {
          periodStart,
        },
        _sum: {
          commissionAccrued: true,
        },
      }),
      this.prisma.traderLedger.aggregate({
        where: {
          periodStart,
        },
        _sum: {
          commissionPaid: true,
        },
      }),
    ]);

    const commissionAccrued = toDecimal(totalAccrued._sum.commissionAccrued ?? 0);
    const commissionPaid = toDecimal(totalPaid._sum.commissionPaid ?? 0);

    return {
      period: format(periodStart, 'MMMM yyyy'),
      periodStart,
      periodEnd,
      traderCount: ledgers.length,
      totalCommissionAccrued: toNumber(commissionAccrued),
      totalCommissionPaid: toNumber(commissionPaid),
      outstandingBalance: toNumber(commissionAccrued.minus(commissionPaid)),
      ledgers,
    };
  }

  /**
   * Recalculate all ledgers for a trader (useful for corrections)
   */
  async recalculateAllLedgers(traderId: string) {
    this.logger.log(`Recalculating all ledgers for trader ${traderId}`);

    // Get all existing ledgers
    const existingLedgers = await this.prisma.traderLedger.findMany({
      where: { traderId },
      orderBy: { periodStart: 'asc' },
    });

    if (existingLedgers.length === 0) {
      this.logger.log(`No existing ledgers found for trader ${traderId}`);
      return [];
    }

    const results = [];

    for (const ledger of existingLedgers) {
      try {
        const updated = await this.updateLedgerForPeriod(
          traderId,
          ledger.periodStart,
          ledger.periodEnd
        );
        results.push({ period: ledger.periodLabel, success: true });
      } catch (error) {
        this.logger.error(`Failed to recalculate ledger for ${ledger.periodLabel}:`, error);
        results.push({ period: ledger.periodLabel, success: false, error: error.message });
      }
    }

    this.logger.log(
      `Recalculated ${results.filter((r) => r.success).length}/${results.length} ledgers`
    );

    return results;
  }

  /**
   * Get all ledger entries for a trader
   */
  async getLedgerEntries(traderId: string, limit = 100) {
    const entries = await this.prisma.commissionLedgerEntry.findMany({
      where: { traderId },
      include: {
        commissionRecord: {
          select: {
            id: true,
            subOrderId: true,
            margin: true,
            supplierPrice: true,
            sellingPrice: true,
          },
        },
        invoice: {
          select: {
            id: true,
            invoiceNumber: true,
            totalCommission: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    return entries;
  }

  /**
   * Get ledger entries with pagination
   */
  async getLedgerEntriesPaginated(
    traderId: string,
    page = 1,
    limit = 50
  ) {
    const skip = (page - 1) * limit;

    const [entries, total] = await Promise.all([
      this.prisma.commissionLedgerEntry.findMany({
        where: { traderId },
        include: {
          commissionRecord: {
            select: {
              id: true,
              subOrderId: true,
              margin: true,
              supplierPrice: true,
            sellingPrice: true,
              subOrder: {
                select: {
                  id: true,
                  orderId: true,
                },
              },
            },
          },
          invoice: {
            select: {
              id: true,
              invoiceNumber: true,
              totalCommission: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.commissionLedgerEntry.count({
        where: { traderId },
      }),
    ]);

    return {
      entries,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Export ledger entries to CSV
   */
  async exportLedgerEntriesToCSV(
    traderId: string,
    startDate?: Date,
    endDate?: Date
  ): Promise<string> {
    const whereClause: any = { traderId };
    
    if (startDate || endDate) {
      whereClause.createdAt = {};
      if (startDate) {
        whereClause.createdAt.gte = startDate;
      }
      if (endDate) {
        whereClause.createdAt.lte = endDate;
      }
    }

    const entries = await this.prisma.commissionLedgerEntry.findMany({
      where: whereClause,
      include: {
        commissionRecord: {
          select: {
            id: true,
            subOrderId: true,
            margin: true,
            supplierPrice: true,
            sellingPrice: true,
            subOrder: {
              select: {
                id: true,
                orderId: true,
              },
            },
          },
        },
        invoice: {
          select: {
            id: true,
            invoiceNumber: true,
            totalCommission: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    // CSV header
    const headers = [
      'Date',
      'Type',
      'Amount',
      'Balance Before',
      'Balance After',
      'Description',
      'SubOrder ID',
      'Order ID',
      'Invoice Number',
    ];

    // CSV rows
    const rows = entries.map((entry) => {
      const escapeCSV = (value: any) => {
        if (value === null || value === undefined) return '';
        const str = String(value);
        if (str.includes(',') || str.includes('"') || str.includes('\n')) {
          return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
      };

      return [
        new Date(entry.createdAt).toISOString(),
        entry.entryType,
        entry.amount.toFixed(2),
        entry.balanceBefore.toFixed(2),
        entry.balanceAfter.toFixed(2),
        entry.description || '',
        entry.commissionRecord?.subOrderId || '',
        entry.commissionRecord?.subOrder?.orderId || '',
        entry.invoice?.invoiceNumber || '',
      ].map(escapeCSV).join(',');
    });

    return [headers.join(','), ...rows].join('\n');
  }

  /**
   * Verify ledger balance integrity
   * Checks if calculated balance from ledger entries matches trader balance
   */
  async verifyLedgerBalance(traderId: string) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
      select: {
        id: true,
        companyName: true,
        commissionBalance: true,
      },
    });

    if (!trader) {
      throw new NotFoundException(`Trader ${traderId} not found`);
    }

    // Get all ledger entries ordered by creation time
    const entries = await this.prisma.commissionLedgerEntry.findMany({
      where: { traderId },
      orderBy: { createdAt: 'asc' },
    });

    // Calculate balance from ledger entries
    let calculatedBalance = toDecimal(0);
    const discrepancies: any[] = [];

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const expectedBalanceAfter = calculatedBalance.plus(entry.amount);

      // Check if balanceAfter matches expected
      if (entry.balanceAfter.minus(expectedBalanceAfter).abs().gt(0.01)) {
        discrepancies.push({
          entryId: entry.id,
          entryType: entry.entryType,
          createdAt: entry.createdAt,
          expectedBalanceAfter: toNumber(expectedBalanceAfter),
          actualBalanceAfter: toNumber(entry.balanceAfter),
          difference: toNumber(entry.balanceAfter.minus(expectedBalanceAfter)),
        });
      }

      calculatedBalance = toDecimal(entry.balanceAfter);
    }

    const storedBalance = toDecimal(trader.commissionBalance);
    const balanceMatch = storedBalance.minus(calculatedBalance).abs().lt(0.01);

    return {
      trader: {
        id: trader.id,
        companyName: trader.companyName,
      },
      storedBalance: toNumber(storedBalance),
      calculatedBalance: toNumber(calculatedBalance),
      balanceMatch,
      discrepancy: toNumber(storedBalance.minus(calculatedBalance)),
      totalEntries: entries.length,
      discrepancies,
      integrity: discrepancies.length === 0 && balanceMatch,
    };
  }
}
