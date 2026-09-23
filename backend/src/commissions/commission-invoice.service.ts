import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { escapeHtml } from '../common/html.util';
import {
  renderInvoiceShell,
  formatEGP,
  formatInvoiceDate,
  statusBadge,
} from '../common/invoice-template';
import { htmlToPdf } from '../common/pdf.util';
import { SettingsService } from '../settings/settings.service';
import { CommissionStatus, CommissionInvoiceStatus, CommissionInvoice } from '@prisma/client';
import { startOfMonth, endOfMonth, addDays, format } from 'date-fns';
import { TraderLedgerService } from './trader-ledger.service';
import { CommissionService } from './commission.service';
import { lockTraderLedger, latestLedgerBalance, nextLedgerTimestamp } from './ledger-lock.util';
import { retryOnUniqueCollision } from '../common/unique-retry.util';
import {
  Decimal,
  toDecimal,
  toNumber,
  round2,
} from '../common/money.util';

@Injectable()
export class CommissionInvoiceService {
  private readonly logger = new Logger(CommissionInvoiceService.name);

  constructor(
    private prisma: PrismaService,
    private traderLedgerService: TraderLedgerService,
    private commissionService: CommissionService,
    private settingsService: SettingsService
  ) {}

  /**
   * Generate invoices for all traders with ACCRUED commissions (manual, no date filter)
   * Used for manual invoice generation for all traders at once
   */
  async generateInvoicesForAllTraders() {
    this.logger.log(`Generating commission invoices for all traders with ACCRUED commissions`);

    // Get all traders with accrued commissions (no date filter)
    const tradersWithCommissions = await this.prisma.commissionRecord.groupBy({
      by: ['traderId'],
      where: {
        status: CommissionStatus.ACCRUED,
        // Skip cabin dues still netted against a held deposit (see generateInvoiceForTraderNow).
        OR: [{ cabinOrderId: null }, { cabinOrder: { depositStatus: { not: 'CONFIRMED' } } }],
      },
      _count: true,
    });

    this.logger.log(`Found ${tradersWithCommissions.length} traders with accrued commissions`);

    const results = [];

    for (const { traderId } of tradersWithCommissions) {
      try {
        const { invoice } = await this.generateInvoiceForTraderNow(traderId);
        results.push({ traderId, success: true, invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber });
      } catch (error) {
        this.logger.error(`Failed to generate invoice for trader ${traderId}:`, error);
        results.push({ traderId, success: false, error: error.message });
      }
    }

    this.logger.log(`Generated ${results.filter((r) => r.success).length} invoices successfully`);

    return results;
  }

  /**
   * Generate monthly invoices for all traders with accrued commissions
   * Called by cron job at end of month
   */
  async generateMonthlyInvoices(year: number, month: number) {
    this.logger.log(`Generating monthly commission invoices for ${year}-${month + 1}`);

    const periodStart = startOfMonth(new Date(year, month));
    const periodEnd = endOfMonth(new Date(year, month));

    // Get all traders with accrued commissions in this period
    const tradersWithCommissions = await this.prisma.commissionRecord.groupBy({
      by: ['traderId'],
      where: {
        status: CommissionStatus.ACCRUED,
        accruedAt: {
          gte: periodStart,
          lte: periodEnd,
        },
        // Skip cabin dues still netted against a held deposit (see generateInvoiceForTraderNow).
        OR: [{ cabinOrderId: null }, { cabinOrder: { depositStatus: { not: 'CONFIRMED' } } }],
      },
      _count: true,
    });

    this.logger.log(`Found ${tradersWithCommissions.length} traders with accrued commissions`);

    const results = [];

    for (const { traderId } of tradersWithCommissions) {
      try {
        const { invoice } = await this.generateInvoiceForTrader(traderId, periodStart, periodEnd);
        results.push({ traderId, success: true, invoiceId: invoice.id });
      } catch (error) {
        this.logger.error(`Failed to generate invoice for trader ${traderId}:`, error);
        results.push({ traderId, success: false, error: error.message });
      }
    }

    this.logger.log(`Generated ${results.filter((r) => r.success).length} invoices successfully`);

    return results;
  }

  /**
   * Generate invoice for a specific trader with all current ACCRUED commissions
   * Used for manual invoice generation (not waiting for end of month)
   */
  async generateInvoiceForTraderNow(traderId: string): Promise<{ invoice: CommissionInvoice; totalCommission: number; commissionCount: number }> {
    this.logger.log(`Generating invoice for trader ${traderId} with all current ACCRUED commissions`);

    // Set due date (30 days from now)
    const dueDate = addDays(new Date(), 30);

    // Create invoice and update records in one transaction. The ACCRUED records are
    // locked with FOR UPDATE so a concurrent accrual cannot create a phantom record
    // that is skipped from invoicing. Number allocation is read-max-then-insert,
    // so a concurrent generation can collide on invoiceNumber — the @unique
    // constraint turns that into a P2002 and the whole transaction retries with
    // a fresh number.
    const { invoice, totalCommission, commissionCount } = await retryOnUniqueCollision(async () => {
      const invoiceNumber = await this.generateInvoiceNumber();
      return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM commission_records
        WHERE traderId = ${traderId} AND status = ${CommissionStatus.ACCRUED}
          -- Cabin dues are netted against the deposit the platform still holds;
          -- invoicing them too would bill the factory twice.
          AND (cabinOrderId IS NULL OR cabinOrderId NOT IN (SELECT id FROM cabin_orders WHERE depositStatus = 'CONFIRMED'))
        FOR UPDATE
      `;
      const lockedIds = locked.map((r) => r.id);
      if (lockedIds.length === 0) {
        throw new BadRequestException(`No accrued commissions found for trader ${traderId}`);
      }

      const commissions = await tx.commissionRecord.findMany({
        where: { id: { in: lockedIds } },
        include: {
          subOrder: {
            select: {
              id: true,
              orderId: true,
              total: true,
              deliveredAt: true,
            },
          },
          projectOrder: {
            select: {
              id: true,
              orderNumber: true,
              total: true,
              createdAt: true,
            },
          },
        },
        orderBy: { accruedAt: 'asc' },
      });

      // Calculate total commission, net of any partial reversals from refund returns
      const totalCommission = round2(
        commissions.reduce(
          (acc, c) => acc.plus(toDecimal(c.margin).minus(c.reversedAmount ?? 0)),
          toDecimal(0),
        )
      );

      // Build orders summary (SubOrders + ProjectOrders)
      const subOrdersSummary = commissions.map((c) => ({
        subOrderId: c.subOrderId,
        projectOrderId: c.projectOrderId,
        orderId: c.subOrder?.orderId || c.projectOrder?.id || c.orderId,
        orderNumber: c.projectOrder?.orderNumber || null,
        supplierPrice: c.supplierPrice,
        sellingPrice: c.sellingPrice,
        margin: c.margin,
        priceMargin: c.priceMargin,
        supplierCommission: c.supplierCommission,
        deliveredAt: c.subOrder?.deliveredAt || c.projectOrder?.createdAt || c.accruedAt,
      }));

      // Set period to cover all commissions (from first to last)
      const periodStart = commissions[0].accruedAt;
      const periodEnd = commissions[commissions.length - 1].accruedAt;

      // Create invoice (DRAFT)
      const newInvoice = await tx.commissionInvoice.create({
        data: {
          invoiceNumber,
          traderId,
          periodStart,
          periodEnd,
          totalCommission: toNumber(totalCommission),
          subOrdersSummary: subOrdersSummary as any,
          status: CommissionInvoiceStatus.DRAFT,
          dueDate,
        },
      });

      // Link commission records to invoice and update their status
      await tx.commissionRecord.updateMany({
        where: {
          id: {
            in: commissions.map((c) => c.id),
          },
        },
        data: {
          invoiceId: newInvoice.id,
          status: CommissionStatus.INVOICED,
          invoicedAt: new Date(),
        },
      });

      // Mark invoice as ISSUED
      const issuedInvoice = await tx.commissionInvoice.update({
        where: { id: newInvoice.id },
        data: {
          status: CommissionInvoiceStatus.ISSUED,
          issuedAt: new Date(),
        },
      });

      return {
        invoice: issuedInvoice,
        totalCommission,
        commissionCount: commissions.length,
      };
      });
    });

    this.logger.log(
      `Invoice ${invoice.invoiceNumber} created for trader ${traderId}: ${toNumber(totalCommission)} EGP (${commissionCount} SubOrders)`
    );

    await this.notifyInvoiceIssued(invoice);

    return { invoice, totalCommission: toNumber(totalCommission), commissionCount };
  }

  /**
   * Generate invoice for a specific trader
   */
  async generateInvoiceForTrader(traderId: string, periodStart: Date, periodEnd: Date): Promise<{ invoice: CommissionInvoice; totalCommission: number; commissionCount: number }> {
    this.logger.log(
      `Generating invoice for trader ${traderId} for period ${format(periodStart, 'yyyy-MM-dd')} to ${format(periodEnd, 'yyyy-MM-dd')}`
    );

    // 5. Set due date (30 days from now)
    const dueDate = addDays(new Date(), 30);

    // 1-8. Lock ACCRUED commissions in period, build the invoice, and update records
    // in one transaction so no phantom accrual can be skipped from invoicing.
    // Invoice-number allocation is read-max-then-insert; a concurrent collision
    // raises P2002 on the @unique column and the transaction retries with a
    // fresh number.
    const { invoice, totalCommission, commissionCount } = await retryOnUniqueCollision(async () => {
      const invoiceNumber = await this.generateInvoiceNumber();
      return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM commission_records
        WHERE traderId = ${traderId}
          AND status = ${CommissionStatus.ACCRUED}
          AND accruedAt >= ${periodStart}
          AND accruedAt <= ${periodEnd}
          -- See generateInvoiceForTraderNow: held-deposit cabin dues are netted.
          AND (cabinOrderId IS NULL OR cabinOrderId NOT IN (SELECT id FROM cabin_orders WHERE depositStatus = 'CONFIRMED'))
        FOR UPDATE
      `;
      const lockedIds = locked.map((r) => r.id);
      if (lockedIds.length === 0) {
        throw new BadRequestException(`No accrued commissions found for trader ${traderId} in this period`);
      }

      // 1. Find all ACCRUED commissions in period
      const commissions = await tx.commissionRecord.findMany({
        where: { id: { in: lockedIds } },
        include: {
          subOrder: {
            select: {
              id: true,
              orderId: true,
              total: true,
              deliveredAt: true,
            },
          },
          projectOrder: {
            select: {
              id: true,
              orderNumber: true,
              total: true,
              createdAt: true,
            },
          },
        },
        orderBy: { accruedAt: 'asc' },
      });

      // 2. Calculate total commission, net of any partial reversals from refund returns
      const totalCommission = round2(
        commissions.reduce(
          (acc, c) => acc.plus(toDecimal(c.margin).minus(c.reversedAmount ?? 0)),
          toDecimal(0),
        )
      );

      // 4. Build orders summary (SubOrders + ProjectOrders)
      const subOrdersSummary = commissions.map((c) => ({
        subOrderId: c.subOrderId,
        projectOrderId: c.projectOrderId,
        orderId: c.subOrder?.orderId || c.projectOrder?.id || c.orderId,
        orderNumber: c.projectOrder?.orderNumber || null,
        supplierPrice: c.supplierPrice,
        sellingPrice: c.sellingPrice,
        margin: c.margin,
        priceMargin: c.priceMargin,
        supplierCommission: c.supplierCommission,
        deliveredAt: c.subOrder?.deliveredAt || c.projectOrder?.createdAt || c.accruedAt,
      }));

      // Create invoice (DRAFT)
      const newInvoice = await tx.commissionInvoice.create({
        data: {
          invoiceNumber,
          traderId,
          periodStart,
          periodEnd,
          totalCommission: toNumber(totalCommission),
          subOrdersSummary: subOrdersSummary as any,
          status: CommissionInvoiceStatus.DRAFT,
          dueDate,
        },
      });

      // Link commission records to invoice and update their status
      await tx.commissionRecord.updateMany({
        where: {
          id: {
            in: commissions.map((c) => c.id),
          },
        },
        data: {
          invoiceId: newInvoice.id,
          status: CommissionStatus.INVOICED,
          invoicedAt: new Date(),
        },
      });

      // Mark invoice as ISSUED
      const issuedInvoice = await tx.commissionInvoice.update({
        where: { id: newInvoice.id },
        data: {
          status: CommissionInvoiceStatus.ISSUED,
          issuedAt: new Date(),
        },
      });

      return {
        invoice: issuedInvoice,
        totalCommission,
        commissionCount: commissions.length,
      };
      });
    });

    this.logger.log(
      `Invoice ${invoice.invoiceNumber} created for trader ${traderId}: ${toNumber(totalCommission)} EGP (${commissionCount} SubOrders)`
    );

    await this.notifyInvoiceIssued(invoice);

    return { invoice, totalCommission: toNumber(totalCommission), commissionCount };
  }

  /** Tell the supplier a dues invoice was issued. Never throws. */
  private async notifyInvoiceIssued(invoice: CommissionInvoice): Promise<void> {
    const amount = toNumber(round2(toDecimal(invoice.totalCommission ?? 0)));
    const due = invoice.dueDate ? format(invoice.dueDate, 'yyyy-MM-dd') : null;
    await this.commissionService.notifyTrader(
      invoice.traderId,
      'تم إصدار فاتورة مستحقات جديدة',
      `صدرت فاتورة المستحقات ${invoice.invoiceNumber} بمبلغ ${amount} ج${due ? ` وتاريخ استحقاقها ${due}` : ''}.`,
      { invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber, amount, dueDate: invoice.dueDate },
    );
  }

  /** An invoice as listed to its supplier: what is owed and when, nothing else. */
  toTraderInvoiceSummary(invoice: any) {
    return {
      id: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      number: invoice.invoiceNumber,
      amount: toNumber(round2(toDecimal(invoice.totalCommission ?? 0))),
      // Same value under the name the trader portal already reads.
      totalCommission: toNumber(round2(toDecimal(invoice.totalCommission ?? 0))),
      status: invoice.status,
      periodStart: invoice.periodStart,
      periodEnd: invoice.periodEnd,
      issuedAt: invoice.issuedAt,
      dueDate: invoice.dueDate,
      paidAt: invoice.paidAt,
      createdAt: invoice.createdAt,
    };
  }

  /** One invoice as shown to its supplier: per-order dues, no prices or margin breakdown. */
  toTraderInvoiceDetail(invoice: any) {
    return {
      ...this.toTraderInvoiceSummary(invoice),
      lines: (invoice.commissionRecords ?? []).map((r: any) => ({
        orderNumber: r.subOrder?.order?.orderNumber ?? null,
        amountOwedToSupplier: toNumber(round2(toDecimal(r.supplierPrice ?? 0))),
        duesAmount: toNumber(
          round2(Decimal.max(toDecimal(r.margin ?? 0).minus(r.reversedAmount ?? 0), 0))
        ),
        status: r.status,
        deliveredAt: r.subOrder?.deliveredAt ?? null,
      })),
    };
  }

  /**
   * Generate unique invoice number
   */
  private async generateInvoiceNumber(): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `COMM-${year}-`;

    // Get last invoice number for this year
    const lastInvoice = await this.prisma.commissionInvoice.findFirst({
      where: {
        invoiceNumber: {
          startsWith: prefix,
        },
      },
      orderBy: {
        invoiceNumber: 'desc',
      },
    });

    let nextNumber = 1;
    if (lastInvoice) {
      const lastNumber = parseInt(lastInvoice.invoiceNumber.split('-')[2]);
      nextNumber = lastNumber + 1;
    }

    return `${prefix}${String(nextNumber).padStart(4, '0')}`;
  }

  /**
   * Mark invoice as paid
   */
  async markInvoicePaid(invoiceId: string, paymentDate?: Date, receiptUrl?: string) {
    this.logger.log(`Marking invoice ${invoiceId} as paid`);

    const invoice = await this.prisma.commissionInvoice.findUnique({
      where: { id: invoiceId },
      include: {
        commissionRecords: true,
        trader: true,
      },
    });

    if (!invoice) {
      throw new NotFoundException(`Invoice ${invoiceId} not found`);
    }

    if (invoice.status === CommissionInvoiceStatus.PAID) {
      return invoice; // idempotent — already paid
    }

    if (invoice.status === CommissionInvoiceStatus.CANCELLED) {
      throw new BadRequestException('Cannot mark cancelled invoice as paid');
    }

    const paidAt = paymentDate || new Date();

    // Update invoice, commission records, and trader balance in transaction
    const { updatedInvoice: result, paidTotal, alreadyPaid } = await this.prisma.$transaction(async (tx) => {
      // Lock the trader row so concurrent payments/waivers/accruals cannot race
      // on the balance or fork the ledger chain.
      await lockTraderLedger(tx, invoice.traderId);

      // Re-read under the lock: a waiver or reversal may have lowered the total,
      // or a concurrent call may already have paid it.
      const fresh = (await tx.commissionInvoice.findUnique({ where: { id: invoiceId } })) ?? invoice;
      if (fresh.status === CommissionInvoiceStatus.PAID) {
        return { updatedInvoice: fresh, paidTotal: toDecimal(0), alreadyPaid: true };
      }
      if (fresh.status === CommissionInvoiceStatus.CANCELLED) {
        throw new BadRequestException('Cannot mark cancelled invoice as paid');
      }
      const total = toDecimal(fresh.totalCommission);

      const balanceBefore = await latestLedgerBalance(tx, invoice.traderId);
      const balanceAfter = round2(balanceBefore.minus(total));

      // Update invoice
      const updatedInvoice = await tx.commissionInvoice.update({
        where: { id: invoiceId },
        data: {
          status: CommissionInvoiceStatus.PAID,
          paidAt,
        },
      });

      // Only records still billed on this invoice become PAID — a record waived
      // or fully reversed while the invoice was open keeps that status.
      await tx.commissionRecord.updateMany({
        where: { invoiceId, status: CommissionStatus.INVOICED },
        data: {
          status: CommissionStatus.PAID,
          paidAt,
        },
      });

      // Decrease trader's commission balance atomically so concurrent accruals
      // are never overwritten by a stale absolute value.
      await tx.traderProfile.update({
        where: { id: invoice.traderId },
        data: {
          commissionBalance: { decrement: toNumber(total) },
        },
      });

      // Create ledger entry for PAID invoice (-)
      await tx.commissionLedgerEntry.create({
        data: {
          traderId: invoice.traderId,
          entryType: "PAID",
          amount: -toNumber(total), // Negative for payment
          balanceBefore: toNumber(balanceBefore),
          balanceAfter: toNumber(balanceAfter),
          invoiceId: invoiceId,
          description: `Payment for invoice ${invoice.invoiceNumber}`,
          createdAt: await nextLedgerTimestamp(tx, invoice.traderId),
        },
      });

      return { updatedInvoice, paidTotal: total, alreadyPaid: false };
    });

    if (alreadyPaid) {
      return result;
    }

    this.logger.log(
      `Invoice ${invoice.invoiceNumber} marked as paid: ${toNumber(paidTotal)} EGP (Trader: ${invoice.trader.companyName})`
    );

    await this.commissionService.notifyTrader(
      invoice.traderId,
      'تم تسجيل سداد الفاتورة',
      `تم تسجيل سداد فاتورة المستحقات ${invoice.invoiceNumber} بمبلغ ${toNumber(round2(paidTotal))} ج. شكراً لك.`,
      { invoiceId, invoiceNumber: invoice.invoiceNumber, amount: toNumber(round2(paidTotal)) },
    );

    // Balance dropped — lift the credit block if the trader is now under their limit
    await this.commissionService.checkCreditLimit(invoice.traderId);

    // Update trader ledger for the payment period
    try {
      const paymentPeriodStart = startOfMonth(paidAt);
      const paymentPeriodEnd = endOfMonth(paidAt);
      await this.traderLedgerService.updateLedgerForPeriod(
        invoice.traderId,
        paymentPeriodStart,
        paymentPeriodEnd
      );
      this.logger.log(`Ledger updated for payment period ${format(paymentPeriodStart, 'yyyy-MM')}`);
    } catch (error) {
      this.logger.error(`Failed to update ledger for payment: ${error.message}`);
      // Don't fail the transaction if ledger update fails
    }

    return result;
  }

  /**
   * Get invoice by ID
   */
  async getInvoice(id: string) {
    const invoice = await this.prisma.commissionInvoice.findUnique({
      where: { id },
      include: {
        trader: {
          select: {
            id: true,
            companyName: true,
            companySlug: true,
            phone: true,
            address: true,
            city: true,
          },
        },
        commissionRecords: {
          include: {
            subOrder: {
              select: {
                id: true,
                orderId: true,
                total: true,
                deliveredAt: true,
                order: { select: { orderNumber: true } },
              },
            },
          },
        },
      },
    });

    if (!invoice) {
      throw new NotFoundException(`Invoice ${id} not found`);
    }

    return invoice;
  }

  /**
   * Get all invoices (admin)
   */
  async getAllInvoices(filters?: {
    traderId?: string;
    status?: CommissionInvoiceStatus;
    startDate?: Date;
    endDate?: Date;
    page?: number;
    limit?: number;
  }) {
    const { traderId, status, startDate, endDate, page = 1, limit = 50 } = filters || {};

    const whereClause: any = {};

    if (traderId) {
      whereClause.traderId = traderId;
    }

    if (status) {
      whereClause.status = status;
    }

    if (startDate || endDate) {
      whereClause.periodStart = {};
      if (startDate) {
        whereClause.periodStart.gte = startDate;
      }
      if (endDate) {
        whereClause.periodStart.lte = endDate;
      }
    }

    const [invoices, total] = await Promise.all([
      this.prisma.commissionInvoice.findMany({
        where: whereClause,
        include: {
          trader: {
            select: {
              id: true,
              companyName: true,
              companySlug: true,
            },
          },
          _count: {
            select: {
              commissionRecords: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.commissionInvoice.count({ where: whereClause }),
    ]);

    return {
      invoices,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Get invoices for a trader
   */
  async getTraderInvoices(traderId: string, status?: CommissionInvoiceStatus) {
    const whereClause: any = { traderId };

    if (status) {
      whereClause.status = status;
    }

    return this.prisma.commissionInvoice.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Cancel invoice
   */
  async cancelInvoice(invoiceId: string, reason: string) {
    this.logger.log(`Cancelling invoice ${invoiceId}. Reason: ${reason}`);

    const invoice = await this.prisma.commissionInvoice.findUnique({
      where: { id: invoiceId },
      include: { commissionRecords: true },
    });

    if (!invoice) {
      throw new NotFoundException(`Invoice ${invoiceId} not found`);
    }

    if (invoice.status === CommissionInvoiceStatus.PAID) {
      throw new BadRequestException('Cannot cancel a paid invoice');
    }

    // Update invoice and revert commission records in transaction
    const result = await this.prisma.$transaction(async (tx) => {
      // Cancel invoice
      const cancelled = await tx.commissionInvoice.update({
        where: { id: invoiceId },
        data: {
          status: CommissionInvoiceStatus.CANCELLED,
          notes: `Cancelled. Reason: ${reason}`,
        },
      });

      // Revert the records still billed on it to ACCRUED; waived/reversed ones
      // keep their status.
      await tx.commissionRecord.updateMany({
        where: { invoiceId, status: CommissionStatus.INVOICED },
        data: {
          status: CommissionStatus.ACCRUED,
          invoiceId: null,
          invoicedAt: null,
        },
      });

      return cancelled;
    });

    this.logger.log(`Invoice ${invoice.invoiceNumber} cancelled`);

    return result;
  }

  /**
   * Generate invoice HTML
   */
  async generateInvoiceHTML(
    invoiceId: string,
    options: { forTrader?: boolean } = {}
  ): Promise<string> {
    // The supplier's copy hides the customer price and the margin breakdown:
    // it shows their own sales value and what they owe per order.
    const forTrader = options.forTrader === true;
    const invoice = await this.getInvoice(invoiceId);
    const company = await this.settingsService.getCompanyInfo();

    const traderContact = [invoice.trader?.city, invoice.trader?.address]
      .filter(Boolean)
      .join("، ");

    // Legacy records (pre dual-revenue) carry the whole margin as price spread
    const breakdownOf = (record: any) => {
      const priceMargin = toNumber(record.priceMargin ?? 0);
      const supplierCommission = toNumber(record.supplierCommission ?? 0);
      const hasBreakdown = priceMargin + supplierCommission > 0;
      return {
        priceMargin: hasBreakdown ? priceMargin : toNumber(record.margin),
        supplierCommission: hasBreakdown ? supplierCommission : 0,
      };
    };

    // Under the single-margin model the platform's commission IS the price
    // spread, and supplierCommission is always 0. Only invoices that still
    // contain records accrued under the old dual model need the extra column —
    // showing an empty "platform commission" beside the spread is what made the
    // old invoice read as a double charge.
    const hasLegacyCommission =
      !forTrader &&
      invoice.commissionRecords.some((r: any) => breakdownOf(r).supplierCommission > 0);

    const rows = invoice.commissionRecords
      .map((record: any) => {
        const b = breakdownOf(record);
        return `
          <tr>
            <td>${escapeHtml(
              record.subOrder?.order?.orderNumber ||
                record.subOrder?.orderId?.slice(0, 8) ||
                "—"
            )}</td>
            <td class="num">${formatEGP(toNumber(record.supplierPrice))}</td>${
              forTrader
                ? ""
                : `
            <td class="num">${formatEGP(toNumber(record.sellingPrice))}</td>
            <td class="num">${formatEGP(b.priceMargin)}</td>`
            }${
              hasLegacyCommission
                ? `<td class="num">${formatEGP(b.supplierCommission)}</td>`
                : ""
            }
            <td class="num">${formatEGP(toNumber(record.margin))}</td>
            <td>${
              record.subOrder?.deliveredAt
                ? formatInvoiceDate(record.subOrder.deliveredAt)
                : "—"
            }</td>
          </tr>`;
      })
      .join("");

    const totalPriceMargin = invoice.commissionRecords.reduce(
      (sum: number, r: any) => sum + breakdownOf(r).priceMargin,
      0
    );
    const totalSupplierCommission = invoice.commissionRecords.reduce(
      (sum: number, r: any) => sum + breakdownOf(r).supplierCommission,
      0
    );

    const bodyHtml = `
      <div class="info-grid">
        <div class="info-card">
          <h3>بيانات التاجر</h3>
          <div class="row"><span class="k">الشركة</span><span class="v">${escapeHtml(
            invoice.trader?.companyName || "غير متاح"
          )}</span></div>
          ${
            invoice.trader?.phone
              ? `<div class="row"><span class="k">الهاتف</span><span class="v">${escapeHtml(
                  invoice.trader.phone
                )}</span></div>`
              : ""
          }
          ${
            traderContact
              ? `<div class="row"><span class="k">العنوان</span><span class="v">${escapeHtml(
                  traderContact
                )}</span></div>`
              : ""
          }
        </div>
        <div class="info-card">
          <h3>بيانات الفاتورة</h3>
          <div class="row"><span class="k">تاريخ الإصدار</span><span class="v">${formatInvoiceDate(
            invoice.issuedAt || invoice.createdAt
          )}</span></div>
          <div class="row"><span class="k">الفترة</span><span class="v">${formatInvoiceDate(
            invoice.periodStart
          )} — ${formatInvoiceDate(invoice.periodEnd)}</span></div>
          <div class="row"><span class="k">الاستحقاق</span><span class="v">${formatInvoiceDate(
            invoice.dueDate
          )}</span></div>
          ${
            invoice.paidAt
              ? `<div class="row"><span class="k">تاريخ الدفع</span><span class="v">${formatInvoiceDate(
                  invoice.paidAt
                )}</span></div>`
              : ""
          }
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>رقم الطلب</th>
            <th class="num">${forTrader ? "قيمة مبيعاتك" : "سعر المورد"}</th>${
              forTrader
                ? ""
                : `
            <th class="num">سعر البيع</th>
            <th class="num">عمولة المنصة</th>`
            }${
              hasLegacyCommission
                ? `<th class="num">عمولة إضافية (نظام سابق)</th>`
                : ""
            }
            <th class="num">إجمالي المستحق</th>
            <th>تاريخ التسليم</th>
          </tr>
        </thead>
        <tbody>
          ${rows || `<tr><td colspan="${forTrader ? 4 : hasLegacyCommission ? 7 : 6}" style="text-align:center;color:#94a3b8;">لا توجد سجلات</td></tr>`}
        </tbody>
      </table>

      <div class="totals">
        <div class="box">
          <div class="line"><span>عدد السجلات</span><span class="v">${
            invoice.commissionRecords.length
          }</span></div>
          ${
            forTrader
              ? ""
              : `<div class="line"><span>إجمالي عمولة المنصة</span><span class="v">${formatEGP(
                  totalPriceMargin
                )}</span></div>`
          }
          ${
            hasLegacyCommission
              ? `<div class="line"><span>إجمالي العمولة الإضافية (نظام سابق)</span><span class="v">${formatEGP(
                  totalSupplierCommission
                )}</span></div>`
              : ""
          }
          <div class="grand"><span>إجمالي المستحق للمنصة</span><span class="v">${formatEGP(
            toNumber(invoice.totalCommission)
          )}</span></div>
        </div>
      </div>

      ${
        invoice.notes
          ? `<div class="note"><strong>ملاحظات:</strong> ${escapeHtml(
              invoice.notes
            )}</div>`
          : ""
      }
    `;

    return renderInvoiceShell({
      documentTitle: "فاتورة عمولة",
      documentSubtitle: "COMMISSION INVOICE",
      invoiceNumber: invoice.invoiceNumber,
      statusHtml: statusBadge(invoice.status),
      company,
      bodyHtml,
      footerNote: "هذه فاتورة عمولة مستحقة على المنصة مقابل المبيعات المسلَّمة.",
    });
  }

  /**
   * Render the commission invoice as a real PDF buffer.
   */
  async exportInvoicePDF(
    invoiceId: string,
    options: { forTrader?: boolean } = {}
  ): Promise<Buffer> {
    const html = await this.generateInvoiceHTML(invoiceId, options);
    return htmlToPdf(html);
  }

  /**
   * Check for overdue invoices and update their status
   */
  async checkOverdueInvoices() {
    const now = new Date();

    const overdueInvoices = await this.prisma.commissionInvoice.findMany({
      where: {
        status: CommissionInvoiceStatus.ISSUED,
        dueDate: {
          lt: now,
        },
      },
    });

    if (overdueInvoices.length === 0) {
      this.logger.log('No overdue invoices found');
      return [];
    }

    this.logger.log(`Found ${overdueInvoices.length} overdue invoices`);

    // Update status to OVERDUE
    await this.prisma.commissionInvoice.updateMany({
      where: {
        id: {
          in: overdueInvoices.map((i) => i.id),
        },
      },
      data: {
        status: CommissionInvoiceStatus.OVERDUE,
      },
    });

    for (const invoice of overdueInvoices) {
      await this.commissionService.notifyTrader(
        invoice.traderId,
        'فاتورة مستحقات متأخرة السداد',
        `تجاوزت فاتورة المستحقات ${invoice.invoiceNumber} (${toNumber(round2(toDecimal(invoice.totalCommission)))} ج) موعد استحقاقها. برجاء السداد في أقرب وقت لتجنب إيقاف استقبال الطلبات.`,
        { invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber, dueDate: invoice.dueDate },
      );
    }

    return overdueInvoices;
  }
}
