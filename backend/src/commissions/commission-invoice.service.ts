import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CommissionStatus, CommissionInvoiceStatus } from '@prisma/client';
import { startOfMonth, endOfMonth, addDays, format } from 'date-fns';

@Injectable()
export class CommissionInvoiceService {
  private readonly logger = new Logger(CommissionInvoiceService.name);

  constructor(private prisma: PrismaService) {}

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
      },
      _count: true,
    });

    this.logger.log(`Found ${tradersWithCommissions.length} traders with accrued commissions`);

    const results = [];

    for (const { traderId } of tradersWithCommissions) {
      try {
        const invoice = await this.generateInvoiceForTrader(traderId, periodStart, periodEnd);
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
   * Generate invoice for a specific trader
   */
  async generateInvoiceForTrader(traderId: string, periodStart: Date, periodEnd: Date) {
    this.logger.log(
      `Generating invoice for trader ${traderId} for period ${format(periodStart, 'yyyy-MM-dd')} to ${format(periodEnd, 'yyyy-MM-dd')}`
    );

    // 1. Find all ACCRUED commissions in period
    const commissions = await this.prisma.commissionRecord.findMany({
      where: {
        traderId,
        status: CommissionStatus.ACCRUED,
        accruedAt: {
          gte: periodStart,
          lte: periodEnd,
        },
      },
      include: {
        subOrder: {
          select: {
            id: true,
            orderId: true,
            total: true,
            deliveredAt: true,
          },
        },
      },
      orderBy: { accruedAt: 'asc' },
    });

    if (commissions.length === 0) {
      throw new BadRequestException(`No accrued commissions found for trader ${traderId} in this period`);
    }

    // 2. Calculate total commission
    const totalCommission = commissions.reduce((sum, c) => sum + c.commissionAmount, 0);

    // 3. Generate invoice number (COMM-YYYY-NNN)
    const invoiceNumber = await this.generateInvoiceNumber();

    // 4. Build subOrders summary
    const subOrdersSummary = commissions.map((c) => ({
      subOrderId: c.subOrderId,
      orderId: c.subOrder.orderId,
      baseAmount: c.baseAmount,
      commissionRate: c.commissionRate,
      commissionAmount: c.commissionAmount,
      deliveredAt: c.subOrder.deliveredAt,
    }));

    // 5. Set due date (30 days from now)
    const dueDate = addDays(new Date(), 30);

    // 3-8. Create invoice and update records in transaction
    const invoice = await this.prisma.$transaction(async (tx) => {
      // Create invoice (DRAFT)
      const newInvoice = await tx.commissionInvoice.create({
        data: {
          invoiceNumber,
          traderId,
          periodStart,
          periodEnd,
          totalCommission,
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

      return issuedInvoice;
    });

    this.logger.log(
      `Invoice ${invoice.invoiceNumber} created for trader ${traderId}: ${totalCommission} EGP (${commissions.length} SubOrders)`
    );

    // 9. Send email to trader (TODO: implement email service)
    // await this.emailService.sendCommissionInvoice(traderId, invoice);

    return invoice;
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
      throw new BadRequestException('Invoice is already paid');
    }

    if (invoice.status === CommissionInvoiceStatus.CANCELLED) {
      throw new BadRequestException('Cannot mark cancelled invoice as paid');
    }

    const paidAt = paymentDate || new Date();

    // Update invoice, commission records, and trader balance in transaction
    const result = await this.prisma.$transaction(async (tx) => {
      // Update invoice
      const updatedInvoice = await tx.commissionInvoice.update({
        where: { id: invoiceId },
        data: {
          status: CommissionInvoiceStatus.PAID,
          paidAt,
        },
      });

      // Update all commission records to PAID
      await tx.commissionRecord.updateMany({
        where: { invoiceId },
        data: {
          status: CommissionStatus.PAID,
          paidAt,
        },
      });

      // Decrease trader's commission balance
      await tx.traderProfile.update({
        where: { id: invoice.traderId },
        data: {
          commissionBalance: {
            decrement: invoice.totalCommission,
          },
        },
      });

      return updatedInvoice;
    });

    this.logger.log(
      `Invoice ${invoice.invoiceNumber} marked as paid: ${invoice.totalCommission} EGP (Trader: ${invoice.trader.companyName})`
    );

    // TODO: Update trader ledger
    // await this.traderLedgerService.updateLedgerForPayment(...)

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

      // Revert commission records to ACCRUED
      await tx.commissionRecord.updateMany({
        where: { invoiceId },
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
   * Export invoice as PDF (placeholder)
   * TODO: Implement PDF generation
   */
  async exportInvoicePDF(invoiceId: string): Promise<string> {
    const invoice = await this.getInvoice(invoiceId);

    // TODO: Generate PDF using a library like puppeteer or pdfkit
    // For now, return a placeholder URL
    const pdfUrl = `/api/invoices/${invoiceId}/pdf`;

    // Update invoice with PDF URL
    await this.prisma.commissionInvoice.update({
      where: { id: invoiceId },
      data: { pdfUrl },
    });

    return pdfUrl;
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

    // TODO: Send reminder notifications
    // for (const invoice of overdueInvoices) {
    //   await this.notificationService.sendOverdueInvoiceReminder(invoice.traderId, invoice);
    // }

    return overdueInvoices;
  }
}
