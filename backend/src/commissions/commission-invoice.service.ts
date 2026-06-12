import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { escapeHtml } from '../common/html.util';
import { CommissionStatus, CommissionInvoiceStatus } from '@prisma/client';
import { startOfMonth, endOfMonth, addDays, format } from 'date-fns';
import { TraderLedgerService } from './trader-ledger.service';
import { CommissionService } from './commission.service';

@Injectable()
export class CommissionInvoiceService {
  private readonly logger = new Logger(CommissionInvoiceService.name);

  constructor(
    private prisma: PrismaService,
    private traderLedgerService: TraderLedgerService,
    private commissionService: CommissionService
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
      },
      _count: true,
    });

    this.logger.log(`Found ${tradersWithCommissions.length} traders with accrued commissions`);

    const results = [];

    for (const { traderId } of tradersWithCommissions) {
      try {
        const invoice = await this.generateInvoiceForTraderNow(traderId);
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
   * Generate invoice for a specific trader with all current ACCRUED commissions
   * Used for manual invoice generation (not waiting for end of month)
   */
  async generateInvoiceForTraderNow(traderId: string) {
    this.logger.log(`Generating invoice for trader ${traderId} with all current ACCRUED commissions`);

    // Find all ACCRUED commissions (no date filter)
    const commissions = await this.prisma.commissionRecord.findMany({
      where: {
        traderId,
        status: CommissionStatus.ACCRUED,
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

    if (commissions.length === 0) {
      throw new BadRequestException(`No accrued commissions found for trader ${traderId}`);
    }

    // Calculate total commission, net of any partial reversals from refund returns
    const totalCommission = commissions.reduce((sum, c) => sum + (c.margin - (c.reversedAmount || 0)), 0);

    // Generate invoice number
    const invoiceNumber = await this.generateInvoiceNumber();

    // Build orders summary (SubOrders + ProjectOrders)
    const subOrdersSummary = commissions.map((c) => ({
      subOrderId: c.subOrderId,
      projectOrderId: c.projectOrderId,
      orderId: c.subOrder?.orderId || c.projectOrder?.id || c.orderId,
      orderNumber: c.projectOrder?.orderNumber || null,
      supplierPrice: c.supplierPrice,
      sellingPrice: c.sellingPrice,
      margin: c.margin,
      deliveredAt: c.subOrder?.deliveredAt || c.projectOrder?.createdAt || c.accruedAt,
    }));

    // Set period to cover all commissions (from first to last)
    const periodStart = commissions[0].accruedAt;
    const periodEnd = commissions[commissions.length - 1].accruedAt;

    // Set due date (30 days from now)
    const dueDate = addDays(new Date(), 30);

    // Create invoice and update records in transaction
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

    return invoice;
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

    if (commissions.length === 0) {
      throw new BadRequestException(`No accrued commissions found for trader ${traderId} in this period`);
    }

    // 2. Calculate total commission, net of any partial reversals from refund returns
    const totalCommission = commissions.reduce((sum, c) => sum + (c.margin - (c.reversedAmount || 0)), 0);

    // 3. Generate invoice number (COMM-YYYY-NNN)
    const invoiceNumber = await this.generateInvoiceNumber();

    // 4. Build orders summary (SubOrders + ProjectOrders)
    const subOrdersSummary = commissions.map((c) => ({
      subOrderId: c.subOrderId,
      projectOrderId: c.projectOrderId,
      orderId: c.subOrder?.orderId || c.projectOrder?.id || c.orderId,
      orderNumber: c.projectOrder?.orderNumber || null,
      supplierPrice: c.supplierPrice,
      sellingPrice: c.sellingPrice,
      margin: c.margin,
      deliveredAt: c.subOrder?.deliveredAt || c.projectOrder?.createdAt || c.accruedAt,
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
      // Get current balance from previous ledger entries (if any)
      const previousEntry = await tx.commissionLedgerEntry.findFirst({
        where: { traderId: invoice.traderId },
        orderBy: { createdAt: 'desc' },
      });

      const balanceBefore = previousEntry?.balanceAfter || 0;
      const balanceAfter = balanceBefore - invoice.totalCommission;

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
          commissionBalance: balanceAfter,
        },
      });

      // Create ledger entry for PAID invoice (-)
      await tx.commissionLedgerEntry.create({
        data: {
          traderId: invoice.traderId,
          entryType: "PAID",
          amount: -invoice.totalCommission, // Negative for payment
          balanceBefore,
          balanceAfter,
          invoiceId: invoiceId,
          description: `Payment for invoice ${invoice.invoiceNumber}`,
        },
      });

      return updatedInvoice;
    });

    this.logger.log(
      `Invoice ${invoice.invoiceNumber} marked as paid: ${invoice.totalCommission} EGP (Trader: ${invoice.trader.companyName})`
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
   * Generate invoice HTML
   */
  async generateInvoiceHTML(invoiceId: string): Promise<string> {
    const invoice = await this.getInvoice(invoiceId);

    const html = `
<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>فاتورة العمولة - ${invoice.invoiceNumber}</title>
  <style>
    body {
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      direction: rtl;
      margin: 0;
      padding: 20px;
      background: #f5f5f5;
    }
    .invoice-container {
      max-width: 800px;
      margin: 0 auto;
      background: white;
      padding: 40px;
      box-shadow: 0 0 10px rgba(0,0,0,0.1);
    }
    .header {
      border-bottom: 3px solid #2563eb;
      padding-bottom: 20px;
      margin-bottom: 30px;
    }
    .header h1 {
      color: #2563eb;
      margin: 0;
      font-size: 32px;
    }
    .invoice-info {
      display: flex;
      justify-content: space-between;
      margin-bottom: 30px;
      flex-wrap: wrap;
    }
    .info-section {
      flex: 1;
      min-width: 200px;
      margin-bottom: 20px;
    }
    .info-section h3 {
      color: #374151;
      margin-bottom: 10px;
    }
    .info-section p {
      margin: 5px 0;
      color: #6b7280;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 30px 0;
    }
    th, td {
      padding: 12px;
      text-align: right;
      border-bottom: 1px solid #e5e7eb;
    }
    th {
      background: #f9fafb;
      font-weight: bold;
      color: #374151;
    }
    .total-section {
      margin-top: 30px;
      text-align: left;
    }
    .total-row {
      display: flex;
      justify-content: space-between;
      padding: 10px 0;
      border-bottom: 1px solid #e5e7eb;
    }
    .total-row.final {
      font-size: 20px;
      font-weight: bold;
      color: #2563eb;
      border-bottom: 3px solid #2563eb;
      margin-top: 10px;
    }
    .footer {
      margin-top: 40px;
      padding-top: 20px;
      border-top: 1px solid #e5e7eb;
      text-align: center;
      color: #6b7280;
      font-size: 14px;
    }
    .status-badge {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 12px;
      font-size: 14px;
      font-weight: 500;
    }
    .status-ISSUED {
      background: #dbeafe;
      color: #1e40af;
    }
    .status-PAID {
      background: #d1fae5;
      color: #065f46;
    }
    .status-OVERDUE {
      background: #fee2e2;
      color: #991b1b;
    }
    @media print {
      body { background: white; }
      .invoice-container { box-shadow: none; }
    }
  </style>
</head>
<body>
  <div class="invoice-container">
    <div class="header">
      <h1>فاتورة العمولة</h1>
      <p>رقم الفاتورة: ${invoice.invoiceNumber}</p>
      <p>الحالة: <span class="status-badge status-${invoice.status}">${invoice.status}</span></p>
    </div>

    <div class="invoice-info">
      <div class="info-section">
        <h3>معلومات التاجر</h3>
        <p><strong>اسم الشركة:</strong> ${escapeHtml(invoice.trader.companyName || "غير متاح")}</p>
      </div>
      <div class="info-section">
        <h3>معلومات الفاتورة</h3>
        <p><strong>تاريخ الإصدار:</strong> ${new Date(invoice.issuedAt || invoice.createdAt).toLocaleDateString("ar-EG")}</p>
        <p><strong>الفترة:</strong> ${new Date(invoice.periodStart).toLocaleDateString("ar-EG")} - ${new Date(invoice.periodEnd).toLocaleDateString("ar-EG")}</p>
        <p><strong>تاريخ الاستحقاق:</strong> ${new Date(invoice.dueDate).toLocaleDateString("ar-EG")}</p>
        ${invoice.paidAt ? `<p><strong>تاريخ الدفع:</strong> ${new Date(invoice.paidAt).toLocaleDateString("ar-EG")}</p>` : ""}
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>رقم الطلب</th>
          <th>سعر المورد</th>
          <th>سعر البيع</th>
          <th>العمولة</th>
          <th>تاريخ التسليم</th>
        </tr>
      </thead>
      <tbody>
        ${invoice.commissionRecords.map((record: any) => `
          <tr>
            <td>${record.subOrder?.orderId?.slice(0, 8) || "N/A"}</td>
            <td>${record.supplierPrice.toFixed(2)} جنيه</td>
            <td>${record.sellingPrice.toFixed(2)} جنيه</td>
            <td>${record.margin.toFixed(2)} جنيه</td>
            <td>${record.subOrder?.deliveredAt ? new Date(record.subOrder.deliveredAt).toLocaleDateString("ar-EG") : "N/A"}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>

    <div class="total-section">
      <div class="total-row">
        <span>عدد السجلات:</span>
        <span>${invoice.commissionRecords.length}</span>
      </div>
      <div class="total-row final">
        <span>إجمالي العمولة:</span>
        <span>${invoice.totalCommission.toFixed(2)} جنيه</span>
      </div>
    </div>

    ${invoice.notes ? `
    <div style="margin-top: 30px; padding: 15px; background: #f9fafb; border-radius: 5px;">
      <strong>ملاحظات:</strong>
      <p>${escapeHtml(invoice.notes)}</p>
    </div>
    ` : ""}

    <div class="footer">
      <p>شكراً لعملك معنا</p>
    </div>
  </div>
</body>
</html>
    `;
    return html;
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
