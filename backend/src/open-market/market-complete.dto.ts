import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';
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

  @ApiPropertyOptional({ description: '`version` the settings read returned; a newer stored value answers 409 SETTINGS_STALE' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  expectedVersion?: string;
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
