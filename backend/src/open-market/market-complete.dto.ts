import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ArrayMaxSize, IsArray } from 'class-validator';
import { DEAL_OUTCOMES } from './market-deals';
import { MARKET_PHASES } from './market-phase';

const upper = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value);
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || undefined : value);

/** POST /used/reveals/:revealId/deal — «اشتريت الإعلان ده؟» */
export class UsedDealAnswerDto {
  @ApiProperty({ enum: DEAL_OUTCOMES })
  @IsIn(DEAL_OUTCOMES as unknown as string[])
  outcome!: (typeof DEAL_OUTCOMES)[number];

  @ApiPropertyOptional({ description: 'Approximate amount paid, in the listing currency' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(1e12)
  amount?: number;
}

export class PageQueryDto {
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1000)
  page?: number;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
  limit?: number;
}

/** PATCH /admin/market/settings */
export class MarketSettingsDto {
  @ApiPropertyOptional({ enum: MARKET_PHASES })
  @IsOptional()
  @IsIn(MARKET_PHASES as unknown as string[])
  phase?: (typeof MARKET_PHASES)[number];

  @ApiPropertyOptional({ description: 'Free NEW offers per trader per month in QUOTA/SUBSCRIPTION' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10_000)
  freeOffersPerMonth?: number;

  @ApiPropertyOptional({ description: 'Monthly subscription price per country: { "EG": 500 }' })
  @IsOptional()
  @IsObject()
  subscriptionPrices?: Record<string, number>;

  @ApiPropertyOptional({ description: 'Awake hours without offers before the rescue (1–72, default 6)' })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(72)
  rescueHours?: number;

  @ApiPropertyOptional({ description: 'WhatsApp fallback for an unopened request, minutes (1–1440)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1440)
  whatsappFallbackMinutes?: number;

  @ApiPropertyOptional({ description: 'Trader reminder, hours (1–72)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(72)
  traderReminderHours?: number;

  @ApiPropertyOptional({ description: 'Trader reply link lifetime, hours (1–720)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(720)
  traderLinkTtlHours?: number;

  @ApiPropertyOptional({ description: 'Replies one trader link accepts, offer + edits (1–20)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  traderLinkMaxReplies?: number;

  @ApiPropertyOptional({ description: 'Minutes the link may still edit the sent offer (0–1440; 0 = no edits)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1440)
  traderLinkEditWindowMinutes?: number;

  @ApiPropertyOptional({ description: 'Customer tracking link lifetime, hours (1–2160)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2160)
  trackLinkTtlHours?: number;

  @ApiPropertyOptional({ description: 'Requests one admin may open for customers per hour (1–500)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  conciergeRequestsPerHour?: number;

  @ApiPropertyOptional({ description: 'Manual concierge per country: { "EG": true } (anything else = off)' })
  @IsOptional()
  @IsObject()
  conciergeEnabled?: Record<string, boolean>;

  @ApiPropertyOptional({ description: 'Default Montra margin percent per country: { "EG": 10 }' })
  @IsOptional()
  @IsObject()
  conciergeMarginPercent?: Record<string, number>;

  @ApiPropertyOptional({ description: 'Montra contact number per country for Montra-branded offers: { "EG": "+201000000000" }' })
  @IsOptional()
  @IsObject()
  conciergeContactPhone?: Record<string, string>;

  @ApiPropertyOptional({ description: 'Market mode per country: { "EG": "MANAGED" } (OPEN | MANAGED; not listed = OPEN).' })
  @IsOptional()
  @IsObject()
  mode?: Record<string, string>;

  @ApiPropertyOptional({ description: 'In-app chat of the managed market on/off' })
  @IsOptional()
  @IsBoolean()
  chatEnabled?: boolean;

  @ApiPropertyOptional({ description: 'Masked contact attempts after which a user is flagged (1–100)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  chatMaskFlagThreshold?: number;

  @ApiPropertyOptional({ description: 'Chat messages one user may send per minute (1–120)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(120)
  chatMessagesPerMinute?: number;

  @ApiPropertyOptional({ description: 'Managed market: invoice + pay through Montra in the chat on/off' })
  @IsOptional()
  @IsBoolean()
  paymentEnabled?: boolean;

  @ApiPropertyOptional({ description: 'Managed market: days after «shipped» before the receipt is assumed (1–30)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  autoReceiptDays?: number;

  @ApiPropertyOptional({ description: 'Managed market: hours Montra holds the money after the receipt (0–720)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(720)
  holdHours?: number;

  @ApiPropertyOptional({ description: 'Managed market profit switch: Montra commission percent on the customer price (0–30, 2 decimals; 0 = free)' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(30)
  commissionPercent?: number;

  @ApiPropertyOptional({ description: 'Managed market: the commission percent the channel «close» button applies (0–30)' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(30)
  closeCommissionPercent?: number;

  @ApiPropertyOptional({ description: 'Unmet-demand list window, days (1–365)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  unmetWindowDays?: number;

  @ApiPropertyOptional({ description: 'Open requests sent to a trader added from a supplier task (1–50)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  supplierTaskBackfillMax?: number;

  @ApiPropertyOptional({ description: 'App download link on the reply-link page (https, empty = site /download)' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  traderLinkAppUrl?: string;

  @ApiPropertyOptional({ description: 'Customer WhatsApp offer notice gap, minutes (5–1440)' })
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(1440)
  customerWhatsappBatchMinutes?: number;

  @ApiPropertyOptional({ description: 'Admin stale-request alert, hours (1–72)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(72)
  staleAlertHours?: number;

  @ApiPropertyOptional({ description: 'Request lifetime, hours (6–720)' })
  @IsOptional()
  @IsInt()
  @Min(6)
  @Max(720)
  requestTtlHours?: number;

  @ApiPropertyOptional({ description: 'Rate-the-trader delay, hours (1–720)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(720)
  reviewRequestDelayHours?: number;

  @ApiPropertyOptional({ description: 'Trader deal question delay, hours (1–720)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(720)
  traderDealAskHours?: number;

  @ApiPropertyOptional({ description: 'Widen after, minutes (5–1440)' })
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(1440)
  widenAfterMinutes?: number;

  @ApiPropertyOptional({ description: 'Offers that stop widening (1–20)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  widenMinOffers?: number;

  @ApiPropertyOptional({ description: 'Max extra traders per step (1–100)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  widenMaxExtraTraders?: number;

  @ApiPropertyOptional({ description: 'Max widening steps (1–5)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  widenMaxSteps?: number;

  @ApiPropertyOptional({ description: 'Auto-widen requests without enough offers (same country only)' })
  @IsOptional()
  @IsBoolean()
  widenEnabled?: boolean;

  @ApiPropertyOptional({ description: 'Founding traders allowed per country (1–1000)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  foundingMaxPerCountry?: number;

  @ApiPropertyOptional({ description: 'Founding free period, months (1–60)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  foundingFreeMonths?: number;

  @ApiPropertyOptional({ description: 'Plan-ends-soon notice, days before (1–90)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(90)
  planExpiryNoticeDays?: number;

  @ApiPropertyOptional({ description: 'Founding priority window, minutes (1–120)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(120)
  priorityWindowMinutes?: number;

  @ApiPropertyOptional({ description: 'Min founding matches to hold a request back (1–50)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  priorityMinFounding?: number;

  @ApiPropertyOptional({ description: 'Founding traders hear about new requests first' })
  @IsOptional()
  @IsBoolean()
  priorityEnabled?: boolean;

  @ApiPropertyOptional({ description: 'Featured trader placement on/off (off: no purchase, badge or ranking)' })
  @IsOptional()
  @IsBoolean()
  featuredEnabled?: boolean;

  @ApiPropertyOptional({ description: 'Traders featured at once per category and country (1–50)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  featuredMaxPerCategory?: number;

  @ApiPropertyOptional({ description: 'Monthly featured price per country, optionally per category: { "EG": { "*": 300, "<categoryId>": 500 } }' })
  @IsOptional()
  @IsObject()
  featuredPrices?: Record<string, number | Record<string, number>>;

  @ApiPropertyOptional({ description: '`version` the settings read returned; a newer stored value answers 409 SETTINGS_STALE' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  expectedVersion?: string;

  @ApiPropertyOptional({ description: 'Typed confirmations (a switch plan id, e.g. `market.phase:QUOTA`) to open a profit switch before its date or with unmet gates; audit-logged. See GET /admin/monetization/readiness.' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  confirmOpen?: string[];
}

export class MarketSubscriptionsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: ['PENDING', 'RECEIPT_SUBMITTED', 'ACTIVE', 'REJECTED', 'CANCELLED'] })
  @IsOptional()
  @IsIn(['PENDING', 'RECEIPT_SUBMITTED', 'ACTIVE', 'REJECTED', 'CANCELLED'])
  status?: string;
}

export class RejectSubscriptionDto {
  @ApiProperty() @IsString() @MaxLength(1000)
  reason!: string;
}

export class TraderPlanDto {
  @ApiProperty({ enum: ['FREE', 'SUBSCRIBED', 'EXEMPT'] })
  @IsIn(['FREE', 'SUBSCRIBED', 'EXEMPT'])
  tier!: 'FREE' | 'SUBSCRIBED' | 'EXEMPT';
}

export class DealsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: ['OPEN', 'USED'] }) @IsOptional() @IsIn(['OPEN', 'USED'])
  market?: string;

  @ApiPropertyOptional({ enum: DEAL_OUTCOMES }) @IsOptional() @IsIn(DEAL_OUTCOMES as unknown as string[])
  outcome?: string;

  @ApiPropertyOptional() @Transform(upper) @IsOptional() @Matches(/^[A-Z]{2}$/)
  countryCode?: string;
}

export class RangeQueryDto {
  @ApiPropertyOptional({ example: '2026-11-01' }) @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;

  @ApiPropertyOptional({ example: '2026-11-30' }) @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to?: string;

  @ApiPropertyOptional() @Transform(upper) @IsOptional() @Matches(/^[A-Z]{2}$/)
  countryCode?: string;
}

export class PriceQueryDto extends RangeQueryDto {
  @ApiPropertyOptional({ description: 'Free-text part name' }) @Transform(trim) @IsOptional() @IsString() @MaxLength(120)
  q?: string;

  @ApiPropertyOptional({ description: 'Catalog item (its name is the query)' }) @IsOptional() @IsUUID()
  itemId?: string;

  @ApiPropertyOptional({ description: 'Drill-down: the group key (normalized part name)' }) @Transform(trim) @IsOptional() @IsString() @MaxLength(200)
  key?: string;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(500)
  limit?: number;
}

// ── featured placement («ظهور مميز») ────────────────────────────────────────

/** POST /trader/market/featured */
export class CreateFeaturedDto {
  @ApiProperty() @IsUUID()
  categoryId!: string;

  @ApiProperty({ minimum: 1, maximum: 12, example: 1 })
  @IsInt()
  @Min(1)
  @Max(12)
  months!: number;

  @ApiProperty({ enum: ['WALLET', 'BANK_TRANSFER'] })
  @IsIn(['WALLET', 'BANK_TRANSFER'])
  method!: 'WALLET' | 'BANK_TRANSFER';

  @ApiPropertyOptional({ description: 'Client idempotency key (or the Idempotency-Key header): a retried WALLET purchase within 10 minutes replays' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9._:-]{8,80}$/)
  idempotencyKey?: string;
}

/** POST /admin/market/featured — manual placement (free, active at once). */
export class AdminCreateFeaturedDto {
  @ApiProperty() @IsUUID()
  traderId!: string;

  @ApiProperty() @IsUUID()
  categoryId!: string;

  @ApiProperty({ minimum: 1, maximum: 12 })
  @IsInt()
  @Min(1)
  @Max(12)
  months!: number;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300)
  note?: string;
}

export class FeaturedQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: ['PENDING', 'RECEIPT_SUBMITTED', 'ACTIVE', 'REJECTED', 'CANCELLED'] })
  @IsOptional()
  @IsIn(['PENDING', 'RECEIPT_SUBMITTED', 'ACTIVE', 'REJECTED', 'CANCELLED'])
  status?: string;
}
