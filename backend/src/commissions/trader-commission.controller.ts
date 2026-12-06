import { MemberAccess } from '../business/member-access';
import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Res,
  UseGuards,
  ParseUUIDPipe,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { CommissionInvoiceService } from './commission-invoice.service';
import { TraderLedgerService } from './trader-ledger.service';
import { CommissionInvoiceStatus } from '@prisma/client';
import { clampQueryInt } from './query-limit.util';
import { CommissionPaymentsService } from './commission-payments.service';
import { SubmitCommissionTransferDto } from './dto/commission-payment.dto';

@Controller('trader/commissions')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('TRADER', 'CABIN_MANUFACTURER')
export class TraderCommissionController {
  constructor(
    private prisma: PrismaService,
    private commissionInvoiceService: CommissionInvoiceService,
    private traderLedgerService: TraderLedgerService,
    private payments: CommissionPaymentsService
  ) {}

  // ── «سدّد المستحقات» (docs/STORE.md "Trader dues") ──

  @MemberAccess('money.read')
  @Get('invoices/:id/pay-options')
  async payOptions(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.payments.payOptions(await this.getTraderIdFromUser(user.id), id);
  }

  /** Bank-transfer receipt for one invoice; finance confirms it in admin. */
  @Post('invoices/:id/pay')
  async payByTransfer(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitCommissionTransferDto
  ) {
    return this.payments.submitTransfer(await this.getTraderIdFromUser(user.id), user.id, id, dto);
  }

  /** Close one invoice against money the platform holds for this trader. */
  @Post('invoices/:id/pay-from-held')
  async payFromHeld(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.payments.payFromHeld(await this.getTraderIdFromUser(user.id), user.id, id);
  }

  @MemberAccess('money.read')
  @Get('payments')
  async myPayments(@CurrentUser() user: any) {
    return this.payments.listForTrader(await this.getTraderIdFromUser(user.id));
  }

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
  // INVOICES ENDPOINTS
  // ============================================

  /**
   * Get my commission invoices
   */
  @MemberAccess('money.read')
  @Get('invoices')
  async getMyInvoices(
    @CurrentUser() user: any,
    @Query('status') status?: CommissionInvoiceStatus
  ) {
    const traderId = await this.getTraderIdFromUser(user.id);
    const invoices = await this.commissionInvoiceService.getTraderInvoices(traderId, status);
    // Supplier-safe: the stored per-order summary carries selling prices and
    // margin, so the list only exposes what is owed and when.
    return invoices.map((inv) => this.commissionInvoiceService.toTraderInvoiceSummary(inv));
  }

  /**
   * Get specific invoice
   */
  @MemberAccess('money.read')
  @Get('invoices/:id')
  async getInvoice(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    const traderId = await this.getTraderIdFromUser(user.id);
    const invoice = await this.commissionInvoiceService.getInvoice(id);

    // Ensure trader owns this invoice
    if (invoice.traderId !== traderId) {
      throw new NotFoundException('Invoice not found');
    }

    return this.commissionInvoiceService.toTraderInvoiceDetail(invoice);
  }

  /**
   * Download invoice PDF
   */
  @MemberAccess('money.read')
  @Get('invoices/:id/pdf')
  // Each call spins up a headless-Chromium render; cap it per client.
  @Throttle({ default: { limit: 5, ttl: 60000 } })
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

    const pdf = await this.commissionInvoiceService.exportInvoicePDF(id, { forTrader: true });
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
  @MemberAccess('money.read')
  @Get('ledger')
  async getMyLedger(
    @CurrentUser() user: any,
    @Query('year') year?: string,
    @Query('month') month?: string,
    @Query('limit') limit?: string
  ) {
    const traderId = await this.getTraderIdFromUser(user.id);

    if (year && month) {
      const y = parseInt(year, 10);
      const m = parseInt(month, 10);
      if (!Number.isFinite(y) || !Number.isFinite(m) || y < 2000 || y > 2100 || m < 0 || m > 12) {
        throw new BadRequestException('Invalid year/month');
      }
      return this.traderLedgerService.getLedgerForTrader(traderId, y, m);
    }

    // Every row is rebuilt from the ledger chain, so the window is capped at
    // two years of months.
    return this.traderLedgerService.getLedgerHistory(
      traderId,
      clampQueryInt(limit, 12, 1, 24)
    );
  }

  /**
   * Where I stand with the platform: what I owe, what I am owed, credit usage,
   * unpaid invoices and the latest statement lines. No margin or rates.
   */
  @MemberAccess('money.read')
  @Get('position')
  async getMyPosition(@CurrentUser() user: any) {
    const traderId = await this.getTraderIdFromUser(user.id);
    return this.traderLedgerService.getTraderPosition(traderId);
  }

  /**
   * My statement in neutral wording (DUES_ADDED, DUES_REVERSED, DUES_WAIVED,
   * INVOICE_PAID, HELD_MONEY_CREDITED, PAYOUT), newest first, paginated.
   */
  @MemberAccess('money.read')
  @Get('statement')
  async getMyStatement(
    @CurrentUser() user: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string
  ) {
    const traderId = await this.getTraderIdFromUser(user.id);
    return this.traderLedgerService.getTraderStatement(
      traderId,
      clampQueryInt(page, 1, 1, 100000),
      clampQueryInt(limit, 50, 1, 200)
    );
  }

  // The old /records, /records/:id, /balance and /ledger-entries routes were
  // removed: they carried selling prices and margin, and the portal now reads
  // /position and /statement instead.
}
