import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class ConciergeStatusQueryDto {
  @ApiProperty({ example: 'EG' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z]{2}$/)
  countryCode!: string;
}

/** POST /admin/concierge/offers — an offer entered on behalf of a trader who quoted on WhatsApp. */
export class ConciergeOfferDto {
  @ApiProperty()
  @IsUUID()
  requestId!: string;

  @ApiProperty({ description: 'The trader who gave the price (a light trader is fine; create one first if needed).' })
  @IsUUID()
  traderId!: string;

  @ApiProperty({ description: "The trader's price, in the request country's currency (the cost on a Montra offer)." })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(1_000_000_000)
  price!: number;

  @ApiProperty({ enum: ['TRADER', 'MONTRA'], description: "TRADER: shown under the trader's name. MONTRA: shown as «مونترا» with a margin." })
  @IsIn(['TRADER', 'MONTRA'])
  display!: 'TRADER' | 'MONTRA';

  @ApiPropertyOptional({ description: 'MONTRA only: what the customer pays. Beats marginPercent.' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(1_000_000_000)
  sellPrice?: number;

  @ApiPropertyOptional({ description: 'MONTRA only: margin percent on the cost. Default: the country setting.' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  marginPercent?: number;

  @ApiPropertyOptional({ description: 'Required for a registered (non-light) trader: they agreed to have their price used.' })
  @IsOptional()
  @IsBoolean()
  traderConsent?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isAgent?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  origin?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(240)
  warrantyMonths?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(365)
  deliveryDays?: number;

  @ApiPropertyOptional({ description: 'Shown to the customer (contacts in it are masked until they choose).' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  note?: string;

  @ApiPropertyOptional({ description: 'How long the offer stays valid, hours (1–168, default 24).' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(168)
  validHours?: number;
}

export class ConciergeDealsQueryDto {
  @ApiPropertyOptional({ enum: ['PENDING_PICKUP', 'PICKED_UP', 'DELIVERED', 'CANCELLED', 'ACTIVE'] })
  @IsOptional()
  @IsIn(['PENDING_PICKUP', 'PICKED_UP', 'DELIVERED', 'CANCELLED', 'ACTIVE'])
  status?: 'PENDING_PICKUP' | 'PICKED_UP' | 'DELIVERED' | 'CANCELLED' | 'ACTIVE';
}

export class ConciergeFulfilmentDto {
  @ApiProperty({ enum: ['PICKED_UP', 'DELIVERED', 'CANCELLED'] })
  @IsIn(['PICKED_UP', 'DELIVERED', 'CANCELLED'])
  status!: 'PICKED_UP' | 'DELIVERED' | 'CANCELLED';

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ConciergeReportQueryDto {
  @ApiPropertyOptional({ description: 'Weeks to show (1–52, default 12)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(52)
  weeks?: number;

  @ApiPropertyOptional({ example: 'EG' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z]{2}$/)
  countryCode?: string;
}
