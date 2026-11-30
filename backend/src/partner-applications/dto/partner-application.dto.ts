import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PartnerApplicationKind, PartnerApplicationStatus } from '@prisma/client';
import { parsePhone } from '../../common/phone/international-phone';
import { ARAB_COUNTRIES } from '../../geo/countries.data';

const COUNTRY_CODES = ARAB_COUNTRIES.map((c) => c.code);
const upper = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value);
const upperList = ({ value }: { value: unknown }) =>
  Array.isArray(value) ? value.map((v) => (typeof v === 'string' ? v.trim().toUpperCase() : v)) : value;

/**
 * Any mobile → E.164 ("+966512345678"). Local numbers ("0512345678") are read in
 * the applicant's country (countryCode, default Egypt). Invalid input is kept
 * as typed so validation rejects it with its original value.
 */
export function normaliseApplicantPhone(value: unknown, countryCode: unknown): unknown {
  if (typeof value !== 'string') return value;
  const cc = typeof countryCode === 'string' && /^[a-zA-Z]{2}$/.test(countryCode.trim()) ? countryCode.trim().toUpperCase() : 'EG';
  return parsePhone(value, cc)?.e164 ?? value.trim();
}
export const E164 = /^\+[1-9]\d{7,14}$/;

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

  /** Mobile, local to countryCode ("01012345678", "0512345678") or international ("+966512345678"). Stored as E.164. */
  @ApiProperty({ example: '+966512345678' })
  @Transform(({ value, obj }) => normaliseApplicantPhone(value, obj?.countryCode))
  @IsString()
  @Matches(E164, { message: 'phone must be a valid mobile number' })
  phone!: string;

  /** Where the business works (ISO2). Default EG. */
  @ApiPropertyOptional({ example: 'SA', default: 'EG' })
  @IsOptional()
  @Transform(upper)
  @IsIn(COUNTRY_CODES)
  countryCode?: string;

  /** Open-market categories the applicant sells (ids from GET /categories). */
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  categoryIds?: string[];

  /** Other countries the applicant exports to (ISO2). */
  @ApiPropertyOptional({ type: [String], example: ['AE', 'KW'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(22)
  @Transform(upperList)
  @IsIn(COUNTRY_CODES, { each: true })
  servedCountries?: string[];

  @ApiPropertyOptional() @Transform(optionalText) @IsOptional() @IsEmail() @MaxLength(191)
  email?: string;

  /** Region / governorate as text. Required unless regionId is given (its name is used). */
  @ApiPropertyOptional() @Transform(optionalText) @IsOptional() @IsString() @MinLength(2) @MaxLength(60)
  governorate?: string;

  /** A region of countryCode from GET /geo/countries/:code/regions. */
  @ApiPropertyOptional() @IsOptional() @IsUUID()
  regionId?: string;

  /**
   * Proof that the applicant owns the phone (POST /auth/otp/proof, purpose
   * partner-application). Optional (the web form has none); the business app
   * always sends it. An invalid or expired proof is refused.
   */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(600)
  phoneProof?: string;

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

  @ApiPropertyOptional({ example: 'SA' }) @IsOptional() @Transform(upper) @Matches(/^[A-Z]{2}$/)
  countryCode?: string;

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

/**
 * POST /admin/partner-applications/:id/approve — creates the trader account
 * from the application. Every field overrides the application's value.
 */
export class ApprovePartnerApplicationDto {
  @ApiPropertyOptional({ example: 'SA' }) @IsOptional() @Transform(upper) @Matches(/^[A-Z]{2}$/)
  countryCode?: string;

  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(200) @IsUUID('all', { each: true })
  interestCategoryIds?: string[];

  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(30) @Transform(upperList) @Matches(/^[A-Z]{2}$/, { each: true })
  servedCountries?: string[];

  @ApiPropertyOptional() @Transform(optionalText) @IsOptional() @IsString() @MaxLength(150)
  companyName?: string;

  @ApiPropertyOptional() @Transform(optionalText) @IsOptional() @IsString() @MaxLength(100)
  name?: string;

  @ApiPropertyOptional() @Transform(optionalText) @IsOptional() @IsEmail() @MaxLength(191)
  email?: string;

  @ApiPropertyOptional() @Transform(optionalText) @IsOptional() @IsString() @MaxLength(1000)
  adminNotes?: string;
}

/** GET /partner-applications/status — the applicant checks where the application stands. */
export class PartnerApplicationStatusQueryDto {
  @ApiProperty({ example: 'PA-7K2Q9X' })
  @Transform(upper)
  @Matches(/^PA-[A-Z0-9]{6}$/)
  ref!: string;

  /** The phone the application was sent with (local to countryCode or international). */
  @ApiProperty({ example: '+966512345678' })
  @Transform(({ value, obj }) => normaliseApplicantPhone(value, obj?.countryCode))
  @IsString()
  @Matches(E164, { message: 'phone must be a valid mobile number' })
  phone!: string;

  @ApiPropertyOptional({ example: 'SA' }) @IsOptional() @Transform(upper) @Matches(/^[A-Z]{2}$/)
  countryCode?: string;
}
