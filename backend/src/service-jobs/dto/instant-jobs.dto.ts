import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Direct payment methods of the first release (cash or a transfer straight to the technician). */
export const DIRECT_PAYMENT_METHODS = ['CASH', 'TRANSFER_TO_TECH'] as const;
export const MAX_REPORT_PARTS = 30;
export const MAX_REPORT_PHOTOS = 8;

export class AcceptInstantDto {
  @ApiPropertyOptional({ description: 'Minutes until I arrive' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1440)
  etaMinutes?: number;
}

export class CancelInstantDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class ConfirmInstantPaymentDto {
  @ApiProperty({ description: 'What I paid the technician (prefilled with his report total)', example: 350 })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(100_000_000)
  amountPaid!: number;

  @ApiProperty({ enum: DIRECT_PAYMENT_METHODS })
  @IsIn(DIRECT_PAYMENT_METHODS as unknown as string[])
  method!: (typeof DIRECT_PAYMENT_METHODS)[number];
}

/** Through-Montra payment: from the wallet, or by bank transfer / InstaPay with a receipt an admin confirms. */
export const MONTRA_PAYMENT_METHODS = ['WALLET', 'BANK_TRANSFER'] as const;

export class PayInstantJobDto {
  @ApiProperty({ enum: MONTRA_PAYMENT_METHODS })
  @IsIn(MONTRA_PAYMENT_METHODS as unknown as string[])
  method!: (typeof MONTRA_PAYMENT_METHODS)[number];

  @ApiPropertyOptional({ description: 'BANK_TRANSFER: the URL returned by POST /upload/receipt' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  proofImageUrl?: string;
}

export class RejectJobPaymentDto {
  @ApiProperty({ minLength: 3, maxLength: 500 })
  @Transform(trim)
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

export class ReportPartDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  @Max(10_000)
  qty!: number;

  @ApiProperty({ example: 120 })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(100_000_000)
  unitPrice!: number;
}

/** PUT /provider/instant/:jobId/report */
export class InstantReportDto {
  @ApiProperty({ description: 'What was found (or why no work was done)' })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(4000)
  findings!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(4000)
  workDone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(4000)
  recommendations?: string;

  @ApiPropertyOptional({ type: [String], description: 'URLs from POST /upload/image' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_REPORT_PHOTOS)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  photos?: string[];

  @ApiPropertyOptional({ type: [ReportPartDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_REPORT_PARTS)
  @ValidateNested({ each: true })
  @Type(() => ReportPartDto)
  parts?: ReportPartDto[];

  @ApiPropertyOptional({ description: 'Labour (workmanship) price; 0 or omitted when only the visit is charged' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(100_000_000)
  labour?: number;

  @ApiPropertyOptional({ description: 'Visit (inspection) fee' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(100_000_000)
  visitFee?: number;
}

export class AdminInstantListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(16)
  state?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @MaxLength(2)
  country?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  page?: number;

  @ApiPropertyOptional({ default: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

/** POST /service-jobs/:id/instant/dispute and POST /provider/instant/:jobId/dispute */
export class DisputeInstantDto {
  @ApiProperty({ description: 'What is wrong (read by the admin who decides)' })
  @Transform(trim)
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  reason!: string;
}

export const DISPUTE_RESOLUTIONS = ['CONFIRM', 'ADJUST', 'CANCEL', 'REFUND'] as const;

/** POST /admin/services/instant/jobs/:id/resolve-dispute (ADMIN or FINANCE) */
export class ResolveInstantDisputeDto {
  @ApiProperty({ enum: DISPUTE_RESOLUTIONS, description: 'CONFIRM = the paid amount stands · ADJUST = set the amount (through Montra: the difference goes back to the customer wallet) · CANCEL = cancel the job · REFUND = through Montra only: cancel and return everything to the customer wallet' })
  @IsIn(DISPUTE_RESOLUTIONS as unknown as string[])
  resolution!: (typeof DISPUTE_RESOLUTIONS)[number];

  @ApiPropertyOptional({ description: 'The new confirmed amount (ADJUST only)' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(100_000_000)
  amount?: number;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  note!: string;
}

export class AdminSettlementsQueryDto {
  @ApiPropertyOptional({ description: 'ISO date, inclusive' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  from?: string;

  @ApiPropertyOptional({ description: 'ISO date, inclusive' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  to?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @MaxLength(2)
  country?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  page?: number;

  @ApiPropertyOptional({ default: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class EarningsQueryDto {
  @ApiPropertyOptional({ description: 'ISO date (default: 30 days ago)' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  from?: string;

  @ApiPropertyOptional({ description: 'ISO date (default: now)' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  to?: string;
}
