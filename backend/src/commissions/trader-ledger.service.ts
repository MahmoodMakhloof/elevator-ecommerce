import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { resolveEffectiveCreditLimit } from './credit-limit.util';
import { reconcileLedger } from './ledger-invariants';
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

    // 1. Opening balance: the chain balance just before the period.
    // Balances come from the immutable ledger chain, not from summing record
    // margins: reversals, waivers, held money and payouts all move the balance,
    // and a record-margin sum ignored every one of them.
    const [lastBefore, lastInPeriod] = await Promise.all([
      this.prisma.commissionLedgerEntry.findFirst({
        where: { traderId, createdAt: { lt: periodStart } },
        orderBy: { createdAt: 'desc' },
        select: { balanceAfter: true },
      }),
      this.prisma.commissionLedgerEntry.findFirst({
        where: { traderId, createdAt: { gte: periodStart, lte: periodEnd } },
        orderBy: { createdAt: 'desc' },
        select: { balanceAfter: true },
      }),
    ]);
    const openingBalance = toDecimal(lastBefore?.balanceAfter ?? 0);

    const movements = await this.prisma.commissionLedgerEntry.groupBy({
      by: ['entryType'],
      where: { traderId, createdAt: { gte: periodStart, lte: periodEnd } },
      _sum: { amount: true },
      _count: true,
    });
    const sumOf = (type: string) =>
      toDecimal(movements.find((m) => m.entryType === type)?._sum.amount ?? 0);

    // 2. Dues ACCRUED in this period (gross, as booked)
    const commissionAccrued = round2(sumOf('ACCRUED'));
    const subOrderCount = movements.find((m) => m.entryType === 'ACCRUED')?._count ?? 0;

    // 3. Invoice payments made to the platform in this period
    const commissionPaid = round2(sumOf('PAID').negated());

    // 4. Closing balance: the chain's balance at period end
    const closingBalance = round2(toDecimal(lastInPeriod?.balanceAfter ?? openingBalance));
    // Everything else that moved the balance (reversals, waivers, held money, payouts)
    const otherMovements = round2(
      closingBalance.minus(openingBalance).minus(commissionAccrued).plus(commissionPaid)
    );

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
      otherMovements: toNumber(otherMovements),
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

    // Rows are snapshots; rebuild them from the ledger chain so a month stored
    // before a later reversal/waiver/payout (or by the old margin-sum logic)
    // never shows a stale balance.
    const refreshed = [];
    for (const ledger of ledgers) {
      refreshed.push(await this.updateLedgerForPeriod(traderId, ledger.periodStart, ledger.periodEnd));
    }
    return refreshed;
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
    // What is outstanding at month end is the chain balance each row closed
    // on (it carries the opening balance, reversals, waivers, held money and
    // payouts), not this month's accrued − paid.
    const outstanding = ledgers.reduce((acc, l) => acc.plus(toDecimal(l.closingBalance ?? 0)), toDecimal(0));

    return {
      period: format(periodStart, 'MMMM yyyy'),
      periodStart,
      periodEnd,
      traderCount: ledgers.length,
      totalCommissionAccrued: toNumber(commissionAccrued),
      totalCommissionPaid: toNumber(commissionPaid),
      outstandingBalance: toNumber(round2(outstanding)),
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
      // Amounts are numbers we format ourselves (a leading '-' is a real
      // sign, so they skip the formula guard); every free-text cell goes
      // through escapeCsvCell.
      const num = (value: { toFixed(d: number): string }) => value.toFixed(2);
      return [
        escapeCsvCell(new Date(entry.createdAt).toISOString()),
        escapeCsvCell(entry.entryType),
        num(entry.amount),
        num(entry.balanceBefore),
        num(entry.balanceAfter),
        escapeCsvCell(entry.description || ''),
        escapeCsvCell(entry.commissionRecord?.subOrderId || ''),
        escapeCsvCell(entry.commissionRecord?.subOrder?.orderId || ''),
        escapeCsvCell(entry.invoice?.invoiceNumber || ''),
      ].join(',');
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

    // Recompute the balance from the authoritative ledger (oldest first) and
    // compare it with the cached trader_profiles.commissionBalance.
    const entries = await this.prisma.commissionLedgerEntry.findMany({
      where: { traderId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const report = reconcileLedger(entries as any[], trader.commissionBalance);

    return {
      trader: {
        id: trader.id,
        companyName: trader.companyName,
      },
      storedBalance: report.cachedBalance,
      calculatedBalance: report.ledgerBalance,
      balanceMatch: Math.abs(report.cacheDrift) < 0.01,
      discrepancy: report.cacheDrift,
      totalEntries: report.totalEntries,
      discrepancies: report.chainBreaks.map((b) => {
        const row = (entries as any[]).find((e) => e.id === b.entryId);
        return {
          entryId: b.entryId,
          entryType: b.entryType,
          createdAt: row?.createdAt,
          expectedBalanceAfter: b.expectedBalanceAfter,
          actualBalanceAfter: b.actualBalanceAfter,
          difference: Math.round((b.actualBalanceAfter - b.expectedBalanceAfter) * 100) / 100,
        };
      }),
      chainTip: report.chainTip,
      signMismatches: report.signMismatches,
      entriesWithoutKey: report.missingKeys.length,
      duplicateKeys: report.duplicateKeys,
      integrity: report.consistent,
    };
  }

  /**
   * Reconcile every trader that has a ledger or a non-zero cached balance:
   * ledger Σ amount vs chain tip vs cached commissionBalance. Read-only — it
   * reports drift, it never "fixes" the cache (the ledger decides; a drift is
   * a bug to investigate). Used by the nightly check and the admin endpoint.
   */
  async reconcileAllTraders(): Promise<{
    checkedAt: string;
    traders: number;
    inconsistent: Array<{ traderId: string; companyName: string | null; cachedBalance: number; ledgerBalance: number; cacheDrift: number; chainBreaks: number; duplicateKeys: number }>;
  }> {
    const withEntries = await this.prisma.commissionLedgerEntry.groupBy({ by: ['traderId'] });
    const withBalance = await this.prisma.traderProfile.findMany({
      where: { NOT: { commissionBalance: 0 } },
      select: { id: true },
    });
    const ids = [...new Set([...withEntries.map((r) => r.traderId), ...withBalance.map((t) => t.id)])];
    const inconsistent: Array<{ traderId: string; companyName: string | null; cachedBalance: number; ledgerBalance: number; cacheDrift: number; chainBreaks: number; duplicateKeys: number }> = [];
    for (const traderId of ids) {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { id: traderId },
        select: { id: true, companyName: true, commissionBalance: true },
      });
      if (!trader) continue;
      const entries = await this.prisma.commissionLedgerEntry.findMany({
        where: { traderId },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: { id: true, entryType: true, amount: true, balanceBefore: true, balanceAfter: true, idempotencyKey: true },
      });
      const report = reconcileLedger(entries as any[], trader.commissionBalance);
      if (!report.consistent) {
        inconsistent.push({
          traderId,
          companyName: trader.companyName ?? null,
          cachedBalance: report.cachedBalance,
          ledgerBalance: report.ledgerBalance,
          cacheDrift: report.cacheDrift,
          chainBreaks: report.chainBreaks.length,
          duplicateKeys: report.duplicateKeys.length,
        });
      }
    }
    if (inconsistent.length) {
      this.logger.error(`Trader dues reconciliation: ${inconsistent.length}/${ids.length} trader(s) inconsistent: ${JSON.stringify(inconsistent.slice(0, 20))}`);
    }
    return { checkedAt: new Date().toISOString(), traders: ids.length, inconsistent };
  }

  // ─────────────────────── Supplier-facing position (no margin) ───────────────────────

  /** Ledger entry types as the supplier sees them. */
  private static readonly NEUTRAL_TYPES: Record<string, string> = {
    ACCRUED: 'DUES_ADDED',
    REVERSED: 'DUES_REVERSED',
    WAIVED: 'DUES_WAIVED',
    PAID: 'INVOICE_PAID',
    DEPOSIT_PAYABLE: 'HELD_MONEY_CREDITED',
    DEPOSIT_PAYABLE_REVERSED: 'HELD_MONEY_REVERSED',
    PAYOUT: 'PAYOUT',
  };

  /**
   * Where a supplier stands with the platform, from the single source of truth
   * (traderProfile.commissionBalance + the ledger chain). Sign convention of
   * `net` and of every entry's balanceAfter: positive = the supplier owes the
   * platform, negative = the platform owes the supplier. Never exposes margin,
   * selling prices or commission rates.
   */
  async getTraderPosition(traderId: string) {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: traderId },
      select: { id: true, commissionBalance: true, creditLimit: true, creditBlocked: true },
    });
    if (!trader) {
      throw new NotFoundException(`Trader ${traderId} not found`);
    }

    const balance = round2(toDecimal(trader.commissionBalance ?? 0));
    const youOwePlatform = Decimal.max(balance, 0);
    const platformOwesYou = Decimal.max(balance.negated(), 0);
    const creditLimit = await resolveEffectiveCreditLimit(this.prisma, trader.creditLimit);

    const [unpaid, openRecords, lastPaid, entries] = await Promise.all([
      this.prisma.commissionInvoice.findMany({
        where: { traderId, status: { in: ['ISSUED', 'OVERDUE'] } },
        select: { id: true, invoiceNumber: true, totalCommission: true, dueDate: true, status: true },
        orderBy: { dueDate: 'asc' },
      }),
      // What the next invoice run would bill (same filter as invoice generation).
      this.prisma.commissionRecord.findMany({
        where: {
          traderId,
          status: CommissionStatus.ACCRUED,
          OR: [{ cabinOrderId: null }, { cabinOrder: { depositStatus: { not: 'CONFIRMED' } } }],
        },
        select: { margin: true, reversedAmount: true },
      }),
      this.prisma.commissionLedgerEntry.findFirst({
        where: { traderId, entryType: 'PAID' },
        orderBy: { createdAt: 'desc' },
        select: { amount: true, createdAt: true },
      }),
      this.getTraderStatement(traderId, 1, 20),
    ]);

    const nextInvoiceEstimate = round2(
      openRecords.reduce(
        (acc, r) => acc.plus(Decimal.max(toDecimal(r.margin).minus(r.reversedAmount ?? 0), 0)),
        toDecimal(0),
      ),
    );

    // Dues the supplier has not settled yet, BEFORE held money nets them out:
    // what is already invoiced and unpaid, plus what the next invoice will bill.
    const invoicedUnpaid = unpaid.reduce(
      (acc, inv) => acc.plus(toDecimal(inv.totalCommission)),
      toDecimal(0),
    );
    const duesOutstanding = round2(invoicedUnpaid.plus(nextInvoiceEstimate));
    // The held money still available to this supplier — derived from the two
    // numbers they are shown so the arithmetic on screen always closes:
    //   net = duesOutstanding − heldForYou
    // (held money that already settled a due on the spot is gone from both
    // sides, which is why this is derived rather than summed from the ledger).
    const heldForYou = round2(Decimal.max(duesOutstanding.minus(balance), 0));

    return {
      youOwePlatform: toNumber(youOwePlatform),
      platformOwesYou: toNumber(platformOwesYou),
      net: toNumber(balance),
      netDirection: balance.gt(0.005)
        ? 'YOU_OWE_PLATFORM'
        : balance.lt(-0.005)
          ? 'PLATFORM_OWES_YOU'
          : 'SETTLED',
      creditLimit,
      creditUsedPercent:
        creditLimit && creditLimit > 0
          ? Math.round((toNumber(youOwePlatform) / creditLimit) * 1000) / 10
          : 0,
      creditBlocked: trader.creditBlocked,
      unpaidInvoices: unpaid.map((inv) => ({
        id: inv.id,
        number: inv.invoiceNumber,
        amount: toNumber(inv.totalCommission),
        dueDate: inv.dueDate,
        status: inv.status,
      })),
      nextInvoiceEstimate: toNumber(nextInvoiceEstimate),
      /**
       * The two halves the net balance is made of. Without them a supplier sees
       * «عليك للمنصة ٠» next to «الفاتورة الجاية تقريبًا ٩٠٠» and cannot tell
       * that the platform is holding 900 of their money against those dues.
       */
      duesOutstanding: toNumber(duesOutstanding),
      heldForYou: toNumber(heldForYou),
      lastPayment: lastPaid
        ? { amount: toNumber(toDecimal(lastPaid.amount).abs()), date: lastPaid.createdAt }
        : null,
      recentEntries: entries.entries,
    };
  }

  /**
   * The supplier's ledger in neutral wording, newest first:
   * {id, type, amount (signed, + raises what they owe), balanceAfter, reference, date}.
   * ACCRUED rows flagged `takenFromHeld` come out as DUES_TAKEN_FROM_HELD.
   */
  async getTraderStatement(traderId: string, page = 1, limit = 50) {
    const take = Math.min(Math.max(limit || 50, 1), 200);
    const skip = (Math.max(page || 1, 1) - 1) * take;
    const [rows, total] = await Promise.all([
      this.prisma.commissionLedgerEntry.findMany({
        where: { traderId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
        select: {
          id: true,
          entryType: true,
          amount: true,
          balanceAfter: true,
          metadata: true,
          createdAt: true,
          invoice: { select: { invoiceNumber: true } },
          commissionRecord: {
            select: {
              subOrder: { select: { order: { select: { orderNumber: true } } } },
              cabinOrder: { select: { orderNumber: true } },
            },
          },
        },
      }),
      this.prisma.commissionLedgerEntry.count({ where: { traderId } }),
    ]);

    const entries = rows.map((row) => {
      const meta = (row.metadata ?? {}) as Record<string, any>;
      const orderNumber =
        row.commissionRecord?.subOrder?.order?.orderNumber ??
        row.commissionRecord?.cabinOrder?.orderNumber ??
        meta.orderNumber ??
        null;
      const invoiceNumber = row.invoice?.invoiceNumber ?? null;
      return {
        id: row.id,
        // Dues the platform took straight out of money it held for the supplier
        // are a deduction from what it owes them, not a debt — label them so.
        type:
          row.entryType === 'ACCRUED' && meta.takenFromHeld
            ? 'DUES_TAKEN_FROM_HELD'
            : TraderLedgerService.NEUTRAL_TYPES[row.entryType] ?? 'ADJUSTMENT',
        amount: toNumber(round2(toDecimal(row.amount))),
        balanceAfter: toNumber(round2(toDecimal(row.balanceAfter))),
        reference:
          row.entryType === 'PAYOUT'
            ? meta.reference ?? orderNumber
            : row.entryType === 'REVERSED' || row.entryType === 'DEPOSIT_PAYABLE_REVERSED'
              ? meta.returnNumber ?? orderNumber
              : invoiceNumber ?? orderNumber,
        orderNumber,
        invoiceNumber,
        date: row.createdAt,
      };
    });

    return { entries, total, page: Math.max(page || 1, 1), limit: take, totalPages: Math.ceil(total / take) };
  }
}

/**
 * Escape one free-text CSV cell. A cell a spreadsheet would read as a formula
 * (leading = + - @ tab or CR) is prefixed with a single quote so opening the
 * export never executes it (CSV/formula injection); then standard RFC 4180
 * quoting applies.
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
  if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}
