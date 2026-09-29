import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { MaintenanceSubscriptionStatus } from '@prisma/client';
import { ToBoolean } from '../../common/decorators/to-boolean.decorator';

const UPLOAD_URL = /^(?:https?:\/\/[^\s]+|\/uploads\/[^\s]+)$/;

export class AdminMaintenanceListQueryDto {
  @ApiPropertyOptional({ enum: MaintenanceSubscriptionStatus })
  @IsOptional() @IsEnum(MaintenanceSubscriptionStatus) status?: MaintenanceSubscriptionStatus;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) q?: string;
  /** Only contracts with an invoice receipt waiting for review. */
  @ApiPropertyOptional() @IsOptional() @ToBoolean() @IsBoolean() needsAction?: boolean;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}

export class UpdateVisitDto {
  @ApiPropertyOptional() @IsOptional() @IsDateString() scheduledFor?: string;
  /** Free text, Montra-branded (never a supplier's identity). Empty string clears it. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) technicianName?: string;
}

export class AddVisitDto {
  @ApiProperty() @IsDateString() scheduledFor: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) technicianName?: string;
}

export class CompleteVisitDto {
  @ApiProperty() @IsString() @MinLength(5) @MaxLength(8000) report: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional() @IsArray() @ArrayMaxSize(10)
  @IsString({ each: true }) @MaxLength(500, { each: true }) @Matches(UPLOAD_URL, { each: true })
  photoUrls?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) technicianName?: string;
}
