import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsDateString, IsIn, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { SOURCE_CHANNELS } from '../growth-kpis';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const upper = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value);

/** Period (YYYY-MM-DD, UTC days) + the five filters of the growth dashboard. */
export class GrowthKpiQueryDto {
  @ApiPropertyOptional({ example: '2026-11-10' }) @IsOptional() @IsDateString() from?: string;
  @ApiPropertyOptional({ example: '2026-12-09' }) @IsOptional() @IsDateString() to?: string;
  @ApiPropertyOptional({ example: 'EG' }) @IsOptional() @Transform(upper) @Matches(/^[A-Z]{2}$/) countryCode?: string;
  @ApiPropertyOptional({ description: 'Governorate / region id (PartRequest.regionId)' }) @IsOptional() @IsString() @MaxLength(64) regionId?: string;
  @ApiPropertyOptional({ enum: SOURCE_CHANNELS, description: 'Only requests that came through this channel' }) @IsOptional() @Transform(upper) @IsIn([...SOURCE_CHANNELS]) channel?: string;
  @ApiPropertyOptional({ description: 'Category id; its sub-categories are included' }) @IsOptional() @IsString() @MaxLength(64) categoryId?: string;
}

export class SpendQueryDto {
  @ApiPropertyOptional({ example: 'EG' }) @IsOptional() @Transform(upper) @Matches(/^[A-Z]{2}$/) countryCode?: string;
}

export class CreateSpendDto {
  @ApiProperty({ enum: SOURCE_CHANNELS }) @Transform(upper) @IsIn([...SOURCE_CHANNELS]) channel!: string;
  @ApiPropertyOptional({ description: 'utm_campaign or QR campaign this spend belongs to; empty = the whole channel' })
  @IsOptional() @Transform(trim) @IsString() @MaxLength(120) campaign?: string;
  @ApiProperty({ example: 'EG', description: 'The currency is taken from the country' }) @Transform(upper) @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @ApiProperty({ example: 5000 }) @Type(() => Number) @IsNumber({ maxDecimalPlaces: 4 }) @Min(0.0001) @Max(1_000_000_000) amount!: number;
  @ApiProperty({ example: '2026-12-01' }) @IsDateString() periodStart!: string;
  @ApiProperty({ example: '2026-12-07' }) @IsDateString() periodEnd!: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MinLength(1) @MaxLength(300) note?: string;
}
