import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

export const REPORT_TARGETS = ['OFFER', 'TRADER', 'REQUEST', 'CUSTOMER'] as const;
export const REPORT_REASONS = ['SPAM', 'MISLEADING', 'ABUSIVE', 'FRAUD', 'NO_RESPONSE', 'PROHIBITED', 'OTHER'] as const;
export const REPORT_STATUSES = ['OPEN', 'RESOLVED', 'DISMISSED'] as const;
/** DISMISS closes without action; the others resolve it, applying the action. */
export const RESOLVE_ACTIONS = ['DISMISS', 'NONE', 'HIDE_CONTENT', 'MUTE_TRADER', 'HIDE_REVIEW'] as const;

export type ReportTarget = (typeof REPORT_TARGETS)[number];
export type ReportReason = (typeof REPORT_REASONS)[number];
export type ResolveAction = (typeof RESOLVE_ACTIONS)[number];

const optionalText = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const v = value.trim();
  return v === '' ? undefined : v;
};
const upper = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value);

/**
 * POST /market/reports.
 * Customer: OFFER (offerId) or TRADER (offerId, or traderId of a trader who sent them an offer).
 * Trader: REQUEST or CUSTOMER (requestId of a request sent to them).
 */
export class CreateMarketReportDto {
  @ApiProperty({ enum: REPORT_TARGETS })
  @IsIn(REPORT_TARGETS as unknown as string[])
  targetType!: ReportTarget;

  @ApiProperty({ enum: REPORT_REASONS })
  @IsIn(REPORT_REASONS as unknown as string[])
  reason!: ReportReason;

  @ApiPropertyOptional({ maxLength: 1000 })
  @Transform(optionalText)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;

  @ApiPropertyOptional() @IsOptional() @IsUUID()
  offerId?: string;

  @ApiPropertyOptional() @IsOptional() @IsUUID()
  requestId?: string;

  @ApiPropertyOptional() @IsOptional() @IsUUID()
  traderId?: string;
}

export class AdminReportsQueryDto {
  @ApiPropertyOptional({ enum: REPORT_STATUSES })
  @IsOptional()
  @IsIn(REPORT_STATUSES as unknown as string[])
  status?: (typeof REPORT_STATUSES)[number];

  @ApiPropertyOptional({ enum: REPORT_TARGETS })
  @IsOptional()
  @IsIn(REPORT_TARGETS as unknown as string[])
  targetType?: ReportTarget;

  @ApiPropertyOptional({ example: 'EG' })
  @IsOptional()
  @Transform(upper)
  @Matches(/^[A-Z]{2}$/)
  countryCode?: string;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  page?: number;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
  limit?: number;
}

export class ResolveReportDto {
  @ApiProperty({ enum: RESOLVE_ACTIONS })
  @IsIn(RESOLVE_ACTIONS as unknown as string[])
  action!: ResolveAction;

  /** Kept on the report; also the moderation reason shown to the owner of hidden content. */
  @ApiPropertyOptional()
  @Transform(optionalText)
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  note?: string;

  /** MUTE_TRADER: muted until (omitted = until unmuted). */
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  muteUntil?: string;

  /** HIDE_REVIEW: the open-market review to hide (one of the report's request). */
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  reviewId?: string;
}
