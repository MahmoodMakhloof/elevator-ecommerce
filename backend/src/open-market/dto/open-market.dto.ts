import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { MAX_IMAGES, MAX_OPTIONS } from '../open-market.util';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class PartRequestSpecsDto {
  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1000)
  horsepower?: number;

  @ApiPropertyOptional({ example: '1 m/s' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  speed?: string;

  /** Only authorised-agent (وكيل) goods. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  agentOnly?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  withInstallation?: boolean;
}

export class CreatePartRequestDto {
  @ApiProperty({ example: 'ماكينة مونتناري 10 حصان' })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(4000)
  description?: string;

  @ApiPropertyOptional({ type: [String], description: 'URLs from POST /upload/image (our storage only; anything else is 400)' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_IMAGES)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  images?: string[];

  @ApiPropertyOptional({ description: 'URL from POST /upload/voice-note (uploads/voice/… on our storage only)' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  voiceNoteUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ example: 'Montanari' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  brand?: string;

  @ApiPropertyOptional({ type: PartRequestSpecsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PartRequestSpecsDto)
  specs?: PartRequestSpecsDto;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10000)
  quantity?: number;

  /** Where the part is delivered: chosen by the customer, not taken from their phone. */
  @ApiProperty({ example: 'EG' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z]{2}$/)
  countryCode!: string;

  @ApiPropertyOptional({ description: 'From GET /geo/countries/:code/regions' })
  @IsOptional()
  @IsUUID()
  regionId?: string;

  @ApiPropertyOptional({ example: 'منوف' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  city?: string;

  @ApiPropertyOptional({ enum: ['APP', 'WEB'] })
  @IsOptional()
  @IsIn(['APP', 'WEB'])
  source?: 'APP' | 'WEB';
}

/**
 * Editable details of an open request without offers. Category and country
 * stay fixed (they decide who was notified): repost to change them.
 */
export class UpdatePartRequestDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(4000)
  description?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_IMAGES)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  images?: string[];

  @ApiPropertyOptional({ description: 'Empty string removes the voice note' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  voiceNoteUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  brand?: string;

  @ApiPropertyOptional({ type: PartRequestSpecsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PartRequestSpecsDto)
  specs?: PartRequestSpecsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10000)
  quantity?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  city?: string;
}

export class OfferOptionDto {
  @ApiPropertyOptional({ example: 'سرعتين' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  label?: string;

  /** In the request country's currency (up to 3 decimals for KWD/BHD/OMR/JOD). */
  @ApiProperty({ example: 85000 })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(100_000_000_000)
  price!: number;
}

export class SubmitOfferDto {
  @ApiProperty({ type: [OfferOptionDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_OPTIONS)
  @ValidateNested({ each: true })
  @Type(() => OfferOptionDto)
  options!: OfferOptionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isAgent?: boolean;

  @ApiPropertyOptional({ example: 'إيطالي' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  origin?: string;

  @ApiPropertyOptional({ example: 12 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(120)
  warrantyMonths?: number;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  deliveryDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  note?: string;

  @ApiPropertyOptional({ description: 'Defaults to 24 hours; at most 7 days' })
  @IsOptional()
  @IsDateString()
  validUntil?: string;
}

export class SetServedCountriesDto {
  /** Countries the trader also exports to (its own country is always served). */
  @ApiProperty({ type: [String], example: ['SA', 'LY'] })
  @IsArray()
  @ArrayMaxSize(30)
  @Matches(/^[A-Z]{2}$/, { each: true })
  countryCodes!: string[];
}

export class SetTraderCategoriesDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  categoryIds!: string[];
}

export class RegisterDeviceDto {
  @ApiProperty({ example: 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]' })
  @IsString()
  @MaxLength(255)
  token!: string;

  @ApiProperty({ enum: ['ios', 'android'] })
  @IsIn(['ios', 'android'])
  platform!: 'ios' | 'android';
}

export class RateOfferDto {
  @ApiProperty({ minimum: 1, maximum: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  comment?: string;
}

export class ListQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class TraderInboxQueryDto extends ListQueryDto {
  /** new/offered: open requests; closed: no longer open; history: every request I offered on. */
  @ApiPropertyOptional({ enum: ['new', 'offered', 'closed', 'history'] })
  @IsOptional()
  @IsIn(['new', 'offered', 'closed', 'history'])
  tab?: 'new' | 'offered' | 'closed' | 'history';
}

export class AdminPartRequestQueryDto extends ListQueryDto {
  @ApiPropertyOptional({ enum: ['OPEN', 'CLOSED', 'EXPIRED', 'CANCELLED'] })
  @IsOptional()
  @IsIn(['OPEN', 'CLOSED', 'EXPIRED', 'CANCELLED'])
  status?: 'OPEN' | 'CLOSED' | 'EXPIRED' | 'CANCELLED';

  /** Only open requests that still have no offer. */
  @ApiPropertyOptional()
  @IsOptional()
  // Read from the raw query: implicit conversion would turn "false" into true.
  @Transform(({ obj, key }) => obj[key] === true || String(obj[key]).toLowerCase() === 'true')
  @IsBoolean()
  noOffers?: boolean;

  @ApiPropertyOptional({ example: 'EG' })
  @IsOptional()
  @Matches(/^[A-Z]{2}$/)
  countryCode?: string;

  @ApiPropertyOptional({ description: 'Reference, title or phone' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  search?: string;
}
