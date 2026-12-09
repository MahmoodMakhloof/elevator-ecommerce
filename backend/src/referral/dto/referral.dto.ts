import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDateString, IsIn, IsOptional, Matches } from 'class-validator';

const upper = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value);

export class ReferralReportQueryDto {
  @ApiPropertyOptional({ example: '2026-11-10' }) @IsOptional() @IsDateString() from?: string;
  @ApiPropertyOptional({ example: '2026-12-09' }) @IsOptional() @IsDateString() to?: string;
  @ApiPropertyOptional({ example: 'EG' }) @IsOptional() @Transform(upper) @Matches(/^[A-Z]{2}$/) countryCode?: string;
}

export class ReferralMeQueryDto {
  @ApiPropertyOptional({ enum: ['ar', 'en'] }) @IsOptional() @IsIn(['ar', 'en']) locale?: 'ar' | 'en';
}
