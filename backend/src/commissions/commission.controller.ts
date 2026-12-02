import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  Body,
  UseGuards,
  ParseUUIDPipe,
  BadRequestException,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CommissionService } from './commission.service';
import { CommissionInvoiceService } from './commission-invoice.service';
import { TraderLedgerService } from './trader-ledger.service';
import { CommissionStatus, CommissionInvoiceStatus } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { toNumber } from '../common/money.util';
import { clampQueryInt } from './query-limit.util';
import {
  IsString,
  IsNumber,
  IsInt,
  Max,
  IsOptional,
  IsDateString,
  IsIn,
  IsNotEmpty,
  MaxLength,
  Min,
} from 'class-validator';

// DTOs
class WaiveCommissionDto {
  @IsString()
  reason: string;
}

class GenerateLedgersDto {
  @IsInt()
  @Min(2000)
  @Max(2100)
  year: number;

  @IsInt()
  @Min(0)
  @Max(11)
  month: number; // 0-11 (JavaScript month)
}

class GenerateInvoicesDto {
  @IsNumber()
  year: number;

  @IsNumber()
  month: number; // 0-11 (JavaScript month)
}

class MarkInvoicePaidDto {
  // Typed string on purpose. The global ValidationPipe runs with
  // enableImplicitConversion, which turns a `Date`-typed field into a Date
  // object BEFORE validation — and @IsDateString rejects anything that is not a
  // string. Every real payment therefore failed with a 400. The handler
  // converts it with `new Date()`.
  @IsOptional()
  @IsDateString()
  paymentDate?: string;

  @IsOptional()
  @IsString()
  receiptUrl?: string;
}

class CancelInvoiceDto {
  @IsString()
  reason: string;
}

export const SUPPLIER_PAYOUT_METHODS = ['BANK_TRANSFER', 'INSTAPAY', 'CASH', 'WALLET', 'OTHER'] as const;

class RecordSupplierPayoutDto {
  /** Defaults to everything the platform currently owes the supplier. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount?: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  reference: string;

  @IsIn(SUPPLIER_PAYOUT_METHODS as unknown as string[])
  method: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

@Controller('admin/commissions')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class CommissionController {
  constructor(
    private commissionService: CommissionService,
    private commissionInvoiceService: CommissionInvoiceService,
    private traderLedgerService: TraderLedgerService
  ) {}

  // ============================================
  // COMMISSION RECORDS ENDPOINTS
  // ============================================

  /**
   * Get all commission records
   */
  @Get('records')
  async getAllCommissions(
    @Query('traderId') traderId?: string,
    @Query('status') status?: CommissionStatus,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.commissionService.getAllCommissionRecords({
      traderId,
      status,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      page: clampQueryInt(page, 1, 1, 100000),
      limit: clampQueryInt(limit, 50, 1, 200),
    });
  }

  /**
   * Get specific commission record
   */
  @Get('records/:id')
  async getCommissionRecord(@Param('id', ParseUUIDPipe) id: string) {
    return this.commissionService.getCommissionRecord(id);
  }

  /**
   * Waive commission
   */
  @Patch('records/:id/waive')
  async waiveCommission(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: WaiveCommissionDto,
    @CurrentUser() user: any
  ) {
    return this.commissionService.waiveCommission(id, dto.reason, user.id);
  }

  // ============================================
  // SUPPLIER PAYOUTS (money the platform holds for suppliers)
  // ============================================

  /**
   * Suppliers the platform currently owes (held deposits/prepayments net of
   * their dues), excluding cabin escrow that is settled per order.
   */
  @Get('supplier-payables')
  async getSupplierPayables() {
    return this.commissionService.listSupplierPayables();
  }

  /**
   * Record a transfer to a supplier. Idempotent on the transfer reference;
   * open dues are netted out of the held money in the same transaction.
   */
  @Post('traders/:traderId/payouts')
  async recordSupplierPayout(
    @Param('traderId', ParseUUIDPipe) traderId: string,
    @Body() dto: RecordSupplierPayoutDto,
    @CurrentUser() user: any
  ) {
    return this.commissionService.recordSupplierPayout(traderId, dto, user.id);
  }

  /**
   * Get trader commission summary
   */
  @Get('traders/:traderId/summary')
  async getTraderSummary(
    @Param('traderId', ParseUUIDPipe) traderId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string
  ) {
    return this.commissionService.getTraderCommissionSummary(
      traderId,
      startDate ? new Date(startDate) : undefined,
      endDate ? new Date(endDate) : undefined
    );
  }

  /**
   * Check if trader has accrued commissions (for manual invoice generation)
   */
  @Get('traders/:traderId/has-accrued')
  async hasAccruedCommissions(@Param('traderId', ParseUUIDPipe) traderId: string) {
    const count = await this.commissionService.countAccruedCommissions(traderId);
    return {
      hasAccrued: count > 0,
      count,
    };
  }

  // ============================================
  // INVOICES ENDPOINTS
  // ============================================

  /**
   * Get all commission invoices
   */
  @Get('invoices')
  async getAllInvoices(
    @Query('traderId') traderId?: string,
    @Query('status') status?: CommissionInvoiceStatus,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    return this.commissionInvoiceService.getAllInvoices({
      traderId,
      status,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      page: clampQueryInt(page, 1, 1, 100000),
      limit: clampQueryInt(limit, 50, 1, 200),
    });
  }

  /**
   * Get specific invoice
   */
  @Get('invoices/:id')
  async getInvoice(@Param('id', ParseUUIDPipe) id: string) {
    return this.commissionInvoiceService.getInvoice(id);
  }

  /**
   * Generate invoices for a period
   */
  @Post('invoices/generate')
  async generateInvoices(@Body() dto: GenerateInvoicesDto) {
    if (dto.month < 0 || dto.month > 11) {
      throw new BadRequestException('Month must be between 0 and 11');
    }
    return this.commissionInvoiceService.generateMonthlyInvoices(dto.year, dto.month);
  }

  /**
   * Generate invoices for all traders with ACCRUED commissions (manual, no date filter)
   */
  @Post('invoices/generate-for-all')
  async generateInvoicesForAll() {
    return this.commissionInvoiceService.generateInvoicesForAllTraders();
  }

  /**
   * Generate invoice for a specific trader with all current ACCRUED commissions
   * Manual invoice generation (doesn't wait for end of month)
   */
  @Post('invoices/generate-for-trader/:traderId')
  async generateInvoiceForTrader(@Param('traderId', ParseUUIDPipe) traderId: string) {
    const { invoice, totalCommission, commissionCount } =
      await this.commissionInvoiceService.generateInvoiceForTraderNow(traderId);
    return { ...invoice, totalCommission, commissionCount };
  }

  /**
   * Mark invoice as paid
   */
  @Patch('invoices/:id/mark-paid')
  async markInvoicePaid(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MarkInvoicePaidDto
  ) {
    return this.commissionInvoiceService.markInvoicePaid(
      id,
      dto.paymentDate ? new Date(dto.paymentDate) : undefined,
      dto.receiptUrl
    );
  }

  /**
   * Cancel invoice
   */
  @Patch('invoices/:id/cancel')
  async cancelInvoice(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelInvoiceDto
  ) {
    return this.commissionInvoiceService.cancelInvoice(id, dto.reason);
  }

  /**
   * Get invoice HTML
   */
  @Get('invoices/:id/html')
  async getInvoiceHTML(@Param('id', ParseUUIDPipe) id: string) {
    return this.commissionInvoiceService.generateInvoiceHTML(id);
  }

  /**
   * Export invoice as PDF
   */
  @Get('invoices/:id/pdf')
  async exportInvoicePDF(
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response
  ) {
    const invoice = await this.commissionInvoiceService.getInvoice(id);
    const pdf = await this.commissionInvoiceService.exportInvoicePDF(id);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${invoice.invoiceNumber}.pdf"`,
      'Content-Length': pdf.length,
    });
    res.end(pdf);
  }

  // ============================================
  // LEDGER ENDPOINTS
  // ============================================

  /**
   * Get trader ledger for specific period
   */
  @Get('traders/:traderId/ledger')
  async getTraderLedger(
    @Param('traderId', ParseUUIDPipe) traderId: string,
    @Query('year') year?: string,
    @Query('month') month?: string
  ) {
    if (year && month) {
      return this.traderLedgerService.getLedgerForTrader(
        traderId,
        parseInt(year),
        parseInt(month)
      );
    }
    return this.traderLedgerService.getLedgerHistory(traderId);
  }

  /**
   * Get trader balance
   */
  @Get('traders/:traderId/balance')
  async getTraderBalance(@Param('traderId', ParseUUIDPipe) traderId: string) {
    return this.traderLedgerService.getTraderBalance(traderId);
  }

  /**
   * Recalculate all ledgers for a trader
   */
  @Post('traders/:traderId/ledger/recalculate')
  async recalculateLedgers(@Param('traderId', ParseUUIDPipe) traderId: string) {
    return this.traderLedgerService.recalculateAllLedgers(traderId);
  }

  /**
   * Verify ledger balance integrity
   */
  @Get('traders/:traderId/ledger/verify')
  async verifyLedgerBalance(@Param('traderId', ParseUUIDPipe) traderId: string) {
    return this.traderLedgerService.verifyLedgerBalance(traderId);
  }

  /**
   * Reconcile every trader: balance recomputed from the ledger vs the cached
   * commissionBalance (docs/MONEY.md). Read-only.
   */
  @Get('ledger/reconcile')
  async reconcileLedgers() {
    return this.traderLedgerService.reconcileAllTraders();
  }

  /**
   * Get ledger summary for a period (all traders)
   */
  @Get('ledger/summary')
  async getLedgerSummary(@Query('year') year: string, @Query('month') month: string) {
    if (!year || !month) {
      throw new BadRequestException('Year and month are required');
    }
    return this.traderLedgerService.getLedgerSummary(parseInt(year), parseInt(month));
  }

  /**
   * Generate ledgers for all traders for a month
   */
  @Post('ledger/generate')
  async generateLedgers(@Body() dto: GenerateLedgersDto) {
    return this.traderLedgerService.generateAllLedgersForMonth(dto.year, dto.month);
  }

  /**
   * Get all ledger entries for a trader
   */
  @Get('traders/:traderId/ledger-entries')
  async getLedgerEntries(
    @Param('traderId', ParseUUIDPipe) traderId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    if (page && limit) {
      return this.traderLedgerService.getLedgerEntriesPaginated(
        traderId,
        clampQueryInt(page, 1, 1, 100000),
        clampQueryInt(limit, 50, 1, 200)
      );
    }
    return this.traderLedgerService.getLedgerEntries(
      traderId,
      clampQueryInt(limit, 100, 1, 500)
    );
  }

  /**
   * Export ledger entries as CSV
   */
  @Get('traders/:traderId/ledger-entries/export')
  async exportLedgerEntries(
    @Param('traderId', ParseUUIDPipe) traderId: string,
    @Res() res: Response,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string
  ) {
    const csv = await this.traderLedgerService.exportLedgerEntriesToCSV(
      traderId,
      startDate ? new Date(startDate) : undefined,
      endDate ? new Date(endDate) : undefined
    );

    const filename = `ledger-entries-${traderId}-${new Date().toISOString().split('T')[0]}.csv`;
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  }

  // ============================================
  // REPORTS ENDPOINTS
  // ============================================

  /**
   * Platform-wide commission summary
   */
  @Get('reports/summary')
  async getPlatformSummary(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string
  ) {
    // Get all commission records for the period
    const { records } = await this.commissionService.getAllCommissionRecords({
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      limit: 10000, // Large limit for summary
    });

    const summary = {
      totalCommissions: 0,
      totalAccrued: 0,
      totalInvoiced: 0,
      totalPaid: 0,
      totalWaived: 0,
      recordCount: records.length,
    };

    records.forEach((record) => {
      summary.totalCommissions += toNumber(record.margin);
      switch (record.status) {
        case CommissionStatus.ACCRUED:
          summary.totalAccrued += toNumber(record.margin);
          break;
        case CommissionStatus.INVOICED:
          summary.totalInvoiced += toNumber(record.margin);
          break;
        case CommissionStatus.PAID:
          summary.totalPaid += toNumber(record.margin);
          break;
        case CommissionStatus.WAIVED:
          summary.totalWaived += toNumber(record.margin);
          break;
      }
    });

    return summary;
  }
}
