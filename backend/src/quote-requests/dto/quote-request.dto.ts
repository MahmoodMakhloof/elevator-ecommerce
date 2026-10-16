import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { QuotePaymentPreference, QuoteRequestStatus } from '@prisma/client';
import { EGYPTIAN_MOBILE, normaliseEgyptianMobile } from '../../partner-applications/phone.util';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
/** Optional text: trimmed, and "" means "not given". */
const optionalText = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const v = value.trim();
  return v === '' ? undefined : v;
};

export const MAX_QUOTE_LINES = 100;
export const MAX_LINE_QUANTITY = 9999;

export class QuoteRequestLineDto {
  @ApiProperty() @IsUUID()
  itemId!: string;

  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) @Max(MAX_LINE_QUANTITY)
  quantity!: number;
}

/** The storefront's "send the cart as a quote request" form. No account needed. */
export class CreateQuoteRequestDto {
  @ApiProperty({ type: [QuoteRequestLineDto] })
  @ValidateNested({ each: true })
  @Type(() => QuoteRequestLineDto)
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_QUOTE_LINES)
  items!: QuoteRequestLineDto[];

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

  @ApiProperty() @Transform(trim) @IsString() @MinLength(5) @MaxLength(500)
  address!: string;

  @ApiPropertyOptional()
  @Transform(optionalText)
  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(500)
  locationUrl?: string;

  @ApiPropertyOptional() @Transform(optionalText) @IsOptional() @IsString() @MaxLength(1000)
  notes?: string;

  @ApiProperty({ enum: QuotePaymentPreference }) @IsEnum(QuotePaymentPreference)
  paymentPreference!: QuotePaymentPreference;

  /** Honeypot: a hidden field people never fill. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500)
  website?: string;
}

export class QuoteRequestListQueryDto {
  @ApiPropertyOptional({ enum: QuoteRequestStatus }) @IsOptional() @IsEnum(QuoteRequestStatus)
  status?: QuoteRequestStatus;

  /** Reference, name or phone. */
  @ApiPropertyOptional() @Transform(optionalText) @IsOptional() @IsString() @MaxLength(100)
  search?: string;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  page?: number;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
  limit?: number;
}

export class QuoteLinePriceDto {
  @ApiProperty() @IsUUID()
  id!: string;

  /** What the customer pays per unit. */
  @ApiProperty() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(99_999_999)
  unitPrice!: number;

  /** What Montra pays its source per unit (internal). */
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(99_999_999)
  unitCost?: number;

  @ApiPropertyOptional() @Transform(optionalText) @IsOptional() @IsString() @MaxLength(500)
  sourceNote?: string;
}

/** The team's answer: a price per line plus delivery terms. */
export class SendQuoteDto {
  @ApiProperty({ type: [QuoteLinePriceDto] })
  @ValidateNested({ each: true })
  @Type(() => QuoteLinePriceDto)
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_QUOTE_LINES)
  lines!: QuoteLinePriceDto[];

  @ApiProperty() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(9_999_999)
  shippingFee!: number;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(365)
  deliveryDays?: number;

  /** How long the prices hold, in days. */
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(60)
  validDays?: number;

  @ApiPropertyOptional() @Transform(optionalText) @IsOptional() @IsString() @MaxLength(1000)
  customerNote?: string;

  @ApiPropertyOptional() @Transform(optionalText) @IsOptional() @IsString() @MaxLength(2000)
  adminNotes?: string;

  /** Send even though the margin is under the floor. */
  @ApiPropertyOptional() @IsOptional() @IsBoolean()
  confirmLowMargin?: boolean;
}

export const ADMIN_STATUS_TARGETS = ['ACCEPTED', 'PREPARING', 'SHIPPED', 'DELIVERED', 'CANCELLED'] as const;
export type AdminStatusTarget = (typeof ADMIN_STATUS_TARGETS)[number];

export class UpdateQuoteStatusDto {
  @ApiProperty({ enum: ADMIN_STATUS_TARGETS }) @IsIn(ADMIN_STATUS_TARGETS)
  status!: AdminStatusTarget;

  @ApiPropertyOptional() @Transform(optionalText) @IsOptional() @IsString() @MaxLength(500)
  reason?: string;
}

export class UpdateQuotePaymentDto {
  @ApiProperty() @IsBoolean()
  paid!: boolean;
}

export class UpdateQuoteNotesDto {
  @ApiPropertyOptional() @Transform(optionalText) @IsOptional() @IsString() @MaxLength(2000)
  adminNotes?: string;
}

/**
 * How a customer opens their request: the private link token, or the
 * reference plus the mobile it was sent with, or (signed in) its id.
 */
export class QuoteAccessDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(16) @MaxLength(100)
  token?: string;

  @ApiPropertyOptional({ example: 'QR-AB12CD' }) @IsOptional() @IsString() @MaxLength(20)
  reference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => normaliseEgyptianMobile(value))
  @IsString()
  @Matches(EGYPTIAN_MOBILE, { message: 'phone must be an Egyptian mobile number (01xxxxxxxxx)' })
  phone?: string;

  @ApiPropertyOptional() @IsOptional() @IsUUID()
  id?: string;
}

export class DeclineQuoteAccessDto extends QuoteAccessDto {
  @ApiPropertyOptional() @Transform(optionalText) @IsOptional() @IsString() @MaxLength(500)
  reason?: string;
}
