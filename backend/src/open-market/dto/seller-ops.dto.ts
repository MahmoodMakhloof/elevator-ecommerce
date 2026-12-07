import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export const DECLINE_REASONS = ['OUT_OF_STOCK', 'NOT_MY_CATEGORY', 'PRICE_UNKNOWN', 'OTHER'] as const;
export type DeclineReason = (typeof DECLINE_REASONS)[number];

/** POST /market/trader/requests/:id/decline — body optional (old clients send none). */
export class DeclineRequestDto {
  @ApiPropertyOptional({ enum: DECLINE_REASONS })
  @IsOptional()
  @IsIn(DECLINE_REASONS as unknown as string[])
  reason?: DeclineReason;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsString()
  @MaxLength(500)
  note?: string;
}

export const TRADER_DEAL_OUTCOMES = ['SOLD', 'NOT_SOLD'] as const;

/** POST /market/trader/offers/:offerId/deal — the trader's own «هل تمت الصفقة؟» answer. */
export class TraderDealReportDto {
  @ApiProperty({ enum: TRADER_DEAL_OUTCOMES })
  @IsIn(TRADER_DEAL_OUTCOMES as unknown as string[])
  outcome!: (typeof TRADER_DEAL_OUTCOMES)[number];

  @ApiPropertyOptional({ description: 'Approximate sold price, request country currency (SOLD only)' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(1_000_000_000)
  amount?: number;
}
