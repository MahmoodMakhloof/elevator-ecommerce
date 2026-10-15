import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsEmail, IsEnum, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { PartnerApplicationKind, PartnerApplicationStatus } from '@prisma/client';
import { EGYPTIAN_MOBILE, normaliseEgyptianMobile } from '../phone.util';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
/** Optional text: trimmed, and "" means "not given". */
const optionalText = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const v = value.trim();
  return v === '' ? undefined : v;
};

export class CreatePartnerApplicationDto {
  @ApiProperty({ enum: PartnerApplicationKind })
  @IsEnum(PartnerApplicationKind)
  kind!: PartnerApplicationKind;

  @ApiProperty() @Transform(trim) @IsString() @MinLength(2) @MaxLength(150)
  companyName!: string;

  @ApiProperty() @Transform(trim) @IsString() @MinLength(2) @MaxLength(100)
  contactName!: string;

  @ApiProperty({ example: '01012345678' })
  @Transform(({ value }) => normaliseEgyptianMobile(value))
  @IsString()
  @Matches(EGYPTIAN_MOBILE, { message: 'phone must be an Egyptian mobile number (01xxxxxxxxx)' })
  phone!: string;

  @ApiPropertyOptional() @Transform(optionalText) @IsOptional() @IsEmail() @MaxLength(191)
  email?: string;

  @ApiProperty() @Transform(trim) @IsString() @MinLength(2) @MaxLength(60)
  governorate!: string;

  @ApiPropertyOptional() @Transform(optionalText) @IsOptional() @IsString() @MaxLength(80)
  city?: string;

  @ApiPropertyOptional() @Transform(optionalText) @IsOptional() @IsString() @MaxLength(50)
  commercialRecord?: string;

  @ApiPropertyOptional() @Transform(optionalText) @IsOptional() @IsString() @MaxLength(500)
  specialties?: string;

  @ApiPropertyOptional() @Transform(optionalText) @IsOptional() @IsString() @MaxLength(1000)
  message?: string;

  /** Honeypot: a hidden field people never fill. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500)
  website?: string;
}

export class PartnerApplicationListQueryDto {
  @ApiPropertyOptional({ enum: PartnerApplicationStatus }) @IsOptional() @IsEnum(PartnerApplicationStatus)
  status?: PartnerApplicationStatus;

  @ApiPropertyOptional({ enum: PartnerApplicationKind }) @IsOptional() @IsEnum(PartnerApplicationKind)
  kind?: PartnerApplicationKind;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  page?: number;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
  limit?: number;
}

export class UpdatePartnerApplicationDto {
  @ApiPropertyOptional({ enum: PartnerApplicationStatus }) @IsOptional() @IsEnum(PartnerApplicationStatus)
  status?: PartnerApplicationStatus;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000)
  adminNotes?: string;
}

