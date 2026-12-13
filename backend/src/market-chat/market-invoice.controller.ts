import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { UserThrottle, UserThrottleGuard } from '../common/throttle/user-throttle.guard';
import { SignMarketMediaInterceptor } from '../open-market/sign-media.interceptor';
import { MarketInvoiceService } from './market-invoice.service';
import {
  INVOICE_ADDRESS_MAX,
  INVOICE_DISPUTE_MAX,
  INVOICE_MAX_LINES,
  INVOICE_NAME_MAX,
  INVOICE_NOTE_MAX,
  INVOICE_PRICE_MAX,
  INVOICE_QTY_MAX,
  INVOICE_SHIP_PHOTOS_MAX,
  INVOICE_TERMS_MAX,
  INVOICE_VALID_DAYS_MAX,
} from './market-invoice';

const READ = { limit: 240, ttl: 60_000, name: 'market-invoice-read' };
const WRITE = { limit: 60, ttl: 60_000, name: 'market-invoice-write' };

class LineDto {
  @IsString()
  @MaxLength(INVOICE_NAME_MAX * 2)
  name!: string;

  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(INVOICE_QTY_MAX)
  qty!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(INVOICE_PRICE_MAX)
  unitPrice!: number;
}

class IssueInvoiceDto {
  @IsArray()
  @ArrayMaxSize(INVOICE_MAX_LINES)
  @ValidateNested({ each: true })
  @Type(() => LineDto)
  lines!: LineDto[];

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(INVOICE_PRICE_MAX)
  deliveryFee?: number;

  @IsOptional()
  @IsIn(['DELIVERY', 'PICKUP'])
  fulfilment?: 'DELIVERY' | 'PICKUP';

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  deliveryDays?: number;

  @IsOptional()
  @IsString()
  @MaxLength(INVOICE_TERMS_MAX * 2)
  terms?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(INVOICE_VALID_DAYS_MAX)
  validDays?: number;
}

class PayWalletDto {
  @IsOptional()
  @IsString()
  @MaxLength(INVOICE_ADDRESS_MAX * 2)
  deliveryAddress?: string;
}

class ReceiptDto extends PayWalletDto {
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  proofImageUrl!: string;
}

class ShipDto {
  @IsOptional()
  @IsString()
  @MaxLength(INVOICE_NOTE_MAX * 2)
  note?: string;

  /** Private market photo links (`url` of POST /market/files/photo). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(INVOICE_SHIP_PHOTOS_MAX + 2)
  @IsString({ each: true })
  photos?: string[];
}

class DisputeDto {
  @IsString()
  @MinLength(3)
  @MaxLength(INVOICE_DISPUTE_MAX * 2)
  reason!: string;
}

/**
 * The chat invoice over REST (docs/OPEN_MARKET.md «الفاتورة والدفع داخل المحادثة»). Customers and traders share these
 * routes; each party reads its own view of an invoice (the customer never sees the trader, the trader never sees
 * Montra's service fee). A stranger gets 404.
 */
@ApiTags('market-chat')
@Controller('market/chat')
@UseInterceptors(SignMarketMediaInterceptor)
@SkipThrottle()
@UseGuards(JwtAuthGuard, RolesGuard, UserThrottleGuard)
@UserThrottle(READ)
@Roles('CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER')
@ApiBearerAuth()
export class MarketInvoiceController {
  constructor(private readonly invoices: MarketInvoiceService) {}

  @Get('threads/:threadId/invoices')
  @ApiOperation({ summary: 'The invoices of a thread, as the viewer reads them (newest first)' })
  list(@CurrentUser() user: { id: string; role: string }, @Param('threadId', ParseUUIDPipe) threadId: string) {
    return this.invoices.listForThread(threadId, user);
  }

  @Post('threads/:threadId/invoices')
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Trader: send an invoice in the chat (a new one supersedes the open one until it is paid)' })
  issue(@CurrentUser() user: { id: string; role: string }, @Param('threadId', ParseUUIDPipe) threadId: string, @Body() dto: IssueInvoiceDto) {
    return this.invoices.issue(threadId, user, dto);
  }

  @Get('invoices/:id')
  @ApiOperation({ summary: 'One invoice, as the viewer reads it' })
  get(@CurrentUser() user: { id: string; role: string }, @Param('id', ParseUUIDPipe) id: string) {
    return this.invoices.viewFor(id, user);
  }

  @Post('invoices/:id/withdraw')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Trader: withdraw an unpaid invoice' })
  withdraw(@CurrentUser() user: { id: string; role: string }, @Param('id', ParseUUIDPipe) id: string) {
    return this.invoices.withdraw(id, user);
  }

  @Post('invoices/:id/pay-wallet')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Customer: pay the invoice from the wallet balance (Montra holds the money until receipt)' })
  payWallet(@CurrentUser() user: { id: string; role: string }, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PayWalletDto) {
    return this.invoices.payWithWallet(id, user, dto);
  }

  @Post('invoices/:id/receipt')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Customer: attach the bank-transfer / InstaPay receipt (POST /upload/receipt first); Montra confirms it' })
  receipt(@CurrentUser() user: { id: string; role: string }, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReceiptDto) {
    return this.invoices.submitReceipt(id, user, dto);
  }

  @Post('invoices/:id/ship')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Trader: mark the paid order shipped / ready for pickup (optional note and photos)' })
  ship(@CurrentUser() user: { id: string; role: string }, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ShipDto) {
    return this.invoices.ship(id, user, dto);
  }

  @Post('invoices/:id/confirm-receipt')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Customer: confirm the goods arrived (releases the trader after the hold window)' })
  confirm(@CurrentUser() user: { id: string; role: string }, @Param('id', ParseUUIDPipe) id: string) {
    return this.invoices.confirmReceipt(id, user);
  }

  @Post('invoices/:id/dispute')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Customer: open a dispute (Montra decides: release / refund to wallet / partial)' })
  dispute(@CurrentUser() user: { id: string; role: string }, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DisputeDto) {
    return this.invoices.dispute(id, user, dto);
  }
}

class RejectDto {
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

class ResolveDto {
  @IsIn(['RELEASE', 'REFUND', 'PARTIAL'])
  resolution!: 'RELEASE' | 'REFUND' | 'PARTIAL';

  /** PARTIAL: what the trader gets (0 < x < the invoice's trader total). */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  traderAmount?: number;

  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  note!: string;
}

class AdminListDto {
  @IsOptional()
  @IsIn(['QUEUE', 'DISPUTES', 'HELD', 'SETTLED'])
  group?: 'QUEUE' | 'DISPUTES' | 'HELD' | 'SETTLED';

  @IsOptional()
  @IsString()
  @MaxLength(24)
  status?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  threadId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

/** Admin / finance: Montra confirms the customer's payment, decides disputes and sees what it holds and what it released. */
@ApiTags('admin')
@Controller('admin/market-payments')
@UseInterceptors(SignMarketMediaInterceptor)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'FINANCE')
@ApiBearerAuth()
export class MarketPaymentsAdminController {
  constructor(private readonly invoices: MarketInvoiceService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Held money, queue and dispute counts, settled totals' })
  summary() {
    return this.invoices.adminSummary();
  }

  @Get('invoices')
  @ApiOperation({ summary: 'Chat invoices: group = QUEUE (receipts to confirm) | DISPUTES | HELD | SETTLED' })
  list(@Query() q: AdminListDto) {
    return this.invoices.adminList(q);
  }

  @Get('invoices/:id')
  @ApiOperation({ summary: 'One invoice, everything' })
  one(@Param('id', ParseUUIDPipe) id: string) {
    return this.invoices.adminOne(id);
  }

  @Post('invoices/:id/confirm')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirm the customer\'s transfer: the invoice becomes PAID, Montra holds the money, both sides are told' })
  confirm(@CurrentUser('id') adminId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.invoices.adminConfirm(id, adminId);
  }

  @Post('invoices/:id/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject the receipt (reason required): the invoice is payable again' })
  reject(@CurrentUser('id') adminId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectDto) {
    return this.invoices.adminReject(id, adminId, dto.reason);
  }

  @Post('invoices/:id/resolve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Decide a dispute (or release early / refund a paid order): RELEASE to the trader, REFUND to the customer wallet, PARTIAL' })
  resolve(@CurrentUser('id') adminId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ResolveDto) {
    return this.invoices.adminResolve(id, adminId, dto);
  }
}
