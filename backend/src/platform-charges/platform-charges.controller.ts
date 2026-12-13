import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ChargeListQueryDto, ChargeReasonDto, ChargeReceiptDto, UsedFeaturedChargeDto } from './dto/platform-charges.dto';
import { PlatformChargeIssuerService } from './platform-charge-issuer.service';
import { PlatformChargesService } from './platform-charges.service';

/**
 * The payer's side of «المورّد يدفع لمونترا»: the invoices Montra issued to me
 * (used-market featuring, maintenance-contract commission), pay by wallet or
 * attach a transfer receipt. Owner-only: a delegated team member is a different
 * user and sees none of the business's invoices.
 */
@ApiTags('platform-charges')
@Controller('me/platform-charges')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER')
@ApiBearerAuth()
export class PlatformChargesController {
  constructor(
    private readonly charges: PlatformChargesService,
    private readonly issuer: PlatformChargeIssuerService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'My Montra invoices (default: everything except waived), with the open total, payment methods and bank details' })
  list(@CurrentUser('id') userId: string, @Query() q: ChargeListQueryDto) {
    return this.charges.mine(userId, q);
  }

  @Get(':id')
  get(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.charges.getMine(userId, id);
  }

  @Post('used-featured')
  @ApiOperation({ summary: 'Ask to feature one of my used listings: creates (or returns the open) invoice' })
  usedFeatured(@CurrentUser('id') userId: string, @Body() dto: UsedFeaturedChargeDto) {
    return this.issuer.purchaseUsedFeatured(userId, dto.listingId);
  }

  @Post(':id/receipt')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Attach a bank-transfer receipt (POST /upload/receipt first); one receipt backs one invoice' })
  receipt(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ChargeReceiptDto) {
    return this.charges.submitReceipt(userId, id, dto.proofImageUrl);
  }

  @Post(':id/pay-wallet')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Pay an open invoice from the wallet (EGP): debit + CONFIRMED + entitlement in one transaction' })
  payWallet(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.charges.payWithWallet(userId, id);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Withdraw an unpaid invoice I asked for (a commission bill cannot be withdrawn)' })
  cancel(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.charges.cancel(userId, id);
  }
}

/** Admin: the receipts queue, the receivable summary, confirm / reject / waive. */
@ApiTags('admin')
@Controller('admin/platform-charges')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class PlatformChargesAdminController {
  constructor(
    private readonly charges: PlatformChargesService,
    private readonly issuer: PlatformChargeIssuerService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Invoices by status (default: receipts waiting for confirmation)' })
  list(@Query() q: ChargeListQueryDto) {
    return this.charges.adminList(q);
  }

  @Get('summary')
  @ApiOperation({ summary: 'Receivable summary per kind / status / currency, and how many are overdue' })
  summary() {
    return this.charges.summary();
  }

  @Post('run-contract-commissions')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Issue the contract commission invoices now (the daily job does the same; re-running creates nothing twice)' })
  runContracts() {
    return this.issuer.issueContractCommissions();
  }

  @Post(':id/confirm')
  @HttpCode(HttpStatus.OK)
  confirm(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') adminId: string) {
    return this.charges.confirm(id, adminId);
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  reject(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ChargeReasonDto, @CurrentUser('id') adminId: string) {
    return this.charges.reject(id, adminId, dto.reason);
  }

  @Post(':id/void')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Waive an unpaid invoice (a mistake, a cancelled contract, a goodwill waiver)' })
  voidCharge(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ChargeReasonDto, @CurrentUser('id') adminId: string) {
    return this.charges.voidCharge(id, adminId, dto.reason);
  }
}
