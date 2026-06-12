import {
  Controller,
  Get,
  Param,
  Query,
  Res,
  UseGuards,
  ParseUUIDPipe,
  NotFoundException,
} from '@nestjs/common';
import { Response } from 'express';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { CommissionService } from './commission.service';
import { CommissionInvoiceService } from './commission-invoice.service';
import { TraderLedgerService } from './trader-ledger.service';
import { CommissionInvoiceStatus } from '@prisma/client';

@Controller('trader/commissions')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('TRADER', 'CABIN_MANUFACTURER')
export class TraderCommissionController {
  constructor(
    private prisma: PrismaService,
    private commissionService: CommissionService,
    private commissionInvoiceService: CommissionInvoiceService,
    private traderLedgerService: TraderLedgerService
  ) {}

  /**
   * Helper method to get trader ID from user
   */
  private async getTraderIdFromUser(userId: string): Promise<string> {
    const trader = await this.prisma.traderProfile.findUnique({
      where: { userId },
    });

    if (!trader) {
      throw new NotFoundException('Trader profile not found');
    }

    return trader.id;
  }

  // ============================================
  // COMMISSION RECORDS ENDPOINTS
  // ============================================

  /**
   * Quote the banded platform commission for a supplier price.
   * Lets the listing form show "سعرك / عمولة المنصة / صافيك" live.
   */
  @Get('quote')
  async quoteCommission(@Query('price') price?: string) {
    const supplierPrice = Number(price);
    return this.commissionService.quoteSupplierCommission(
      Number.isFinite(supplierPrice) ? supplierPrice : 0
    );
  }

  /**
   * Get my commission records
   */
  @Get('records')
  async getMyCommissions(
    @CurrentUser() user: any,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string
  ) {
    const traderId = await this.getTraderIdFromUser(user.id);

    return this.commissionService.getTraderCommissionSummary(
      traderId,
      startDate ? new Date(startDate) : undefined,
      endDate ? new Date(endDate) : undefined
    );
  }

  /**
   * Get specific commission record
   */
  @Get('records/:id')
  async getCommissionRecord(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string
  ) {
    const traderId = await this.getTraderIdFromUser(user.id);
    const record = await this.commissionService.getCommissionRecord(id);

    // Ensure trader owns this commission record
    if (record.traderId !== traderId) {
      throw new NotFoundException('Commission record not found');
    }

    return record;
  }

  // ============================================
  // INVOICES ENDPOINTS
  // ============================================

  /**
   * Get my commission invoices
   */
  @Get('invoices')
  async getMyInvoices(
    @CurrentUser() user: any,
    @Query('status') status?: CommissionInvoiceStatus
  ) {
    const traderId = await this.getTraderIdFromUser(user.id);
    return this.commissionInvoiceService.getTraderInvoices(traderId, status);
  }

  /**
   * Get specific invoice
   */
  @Get('invoices/:id')
  async getInvoice(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    const traderId = await this.getTraderIdFromUser(user.id);
    const invoice = await this.commissionInvoiceService.getInvoice(id);

    // Ensure trader owns this invoice
    if (invoice.traderId !== traderId) {
      throw new NotFoundException('Invoice not found');
    }

    return invoice;
  }

  /**
   * Download invoice PDF
   */
  @Get('invoices/:id/pdf')
  async downloadInvoicePDF(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response
  ) {
    const traderId = await this.getTraderIdFromUser(user.id);
    const invoice = await this.commissionInvoiceService.getInvoice(id);

    // Ensure trader owns this invoice
    if (invoice.traderId !== traderId) {
      throw new NotFoundException('Invoice not found');
    }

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
   * Get my ledger history
   */
  @Get('ledger')
  async getMyLedger(
    @CurrentUser() user: any,
    @Query('year') year?: string,
    @Query('month') month?: string,
    @Query('limit') limit?: string
  ) {
    const traderId = await this.getTraderIdFromUser(user.id);

    if (year && month) {
      return this.traderLedgerService.getLedgerForTrader(
        traderId,
        parseInt(year),
        parseInt(month)
      );
    }

    return this.traderLedgerService.getLedgerHistory(
      traderId,
      limit ? parseInt(limit) : undefined
    );
  }

  /**
   * Get my current balance
   */
  @Get('balance')
  async getMyBalance(@CurrentUser() user: any) {
    const traderId = await this.getTraderIdFromUser(user.id);
    return this.traderLedgerService.getTraderBalance(traderId);
  }

  /**
   * Get my ledger entries
   */
  @Get('ledger-entries')
  async getMyLedgerEntries(
    @CurrentUser() user: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    const traderId = await this.getTraderIdFromUser(user.id);
    
    if (page && limit) {
      return this.traderLedgerService.getLedgerEntriesPaginated(
        traderId,
        parseInt(page),
        parseInt(limit)
      );
    }
    const limitNum = limit ? parseInt(limit) : 100;
    return this.traderLedgerService.getLedgerEntries(traderId, limitNum);
  }
}
