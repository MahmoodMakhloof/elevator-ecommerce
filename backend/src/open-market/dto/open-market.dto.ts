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
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { MAX_IMAGES, MAX_OPTIONS } from '../open-market.util';
import { MAX_LINE_IMAGES, MAX_LINES } from '../market-lines';
import { MAX_OFFER_FILES, MAX_REQUEST_FILES } from '../market-files';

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

/** One line of a quote request: a part or a service. */
export class PartRequestLineDto {
  @ApiPropertyOptional({ enum: ['PART', 'SERVICE'], default: 'PART' })
  @IsOptional()
  @IsIn(['PART', 'SERVICE'])
  kind?: 'PART' | 'SERVICE';

  @ApiProperty({ example: 'كارتة تحكم مونارك NICE3000' })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name!: string;

  @ApiPropertyOptional({ example: 2, default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100000)
  quantity?: number;

  @ApiPropertyOptional({ example: 'متر' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(20)
  unit?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  brand?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  partNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @ApiPropertyOptional({ type: [String], description: 'URLs from POST /upload/image (our storage only)' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_LINE_IMAGES)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  images?: string[];

  /** Used for matching (union of the request and line categories). */
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoryId?: string;
}

export class CreatePartRequestDto {
  /**
   * Optional when `lines` are given (defaults to the first line's name) or when a photo
   * or voice note is attached (the server then sets a neutral MSA title, see API_V2.md).
   */
  @ApiPropertyOptional({ example: 'ماكينة مونتناري 10 حصان' })
  @ValidateIf((o: CreatePartRequestDto) => (!o.lines?.length && !o.images?.length && !o.voiceNoteUrl) || o.title !== undefined)
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional({ type: [PartRequestLineDto], description: `1..${MAX_LINES} parts/services; omit for a single-part request` })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_LINES)
  @ValidateNested({ each: true })
  @Type(() => PartRequestLineDto)
  lines?: PartRequestLineDto[];

  @ApiPropertyOptional({ type: [String], description: 'URLs from POST /market/files (private; xlsx/xls/csv/pdf/docx/doc/images)' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_REQUEST_FILES)
  @IsString({ each: true })
  @MaxLength(300, { each: true })
  attachments?: string[];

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
  /** WHATSAPP only from the bot (server side, never over HTTP). */
  source?: 'APP' | 'WEB' | 'WHATSAPP';

  /** «أقبل قطع مستعملة»: sellers of matching used listings are told too, and matching listings show on the request. */
  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  acceptUsed?: boolean;
}

/** POST /market/requests/:id/deal — «اشتريت؟ من مين؟ بكام تقريبًا؟» */
export class MarketDealAnswerDto {
  @ApiProperty({ enum: ['BOUGHT', 'NOT_YET', 'BOUGHT_ELSEWHERE', 'GAVE_UP'] })
  @IsIn(['BOUGHT', 'NOT_YET', 'BOUGHT_ELSEWHERE', 'GAVE_UP'])
  outcome!: 'BOUGHT' | 'NOT_YET' | 'BOUGHT_ELSEWHERE' | 'GAVE_UP';

  /** BOUGHT: one of the traders whose contact I revealed (optional when there is only one). */
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  traderId?: string;

  /** Approximate amount paid, in the request currency (optional). */
  @ApiPropertyOptional({ example: 12500 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(1e12)
  amount?: number;

  /** BOUGHT_ELSEWHERE: who they bought from (shop / person, free text, optional). */
  @ApiPropertyOptional({ maxLength: 150, example: 'محل النور للمصاعد' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  sellerName?: string;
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

  /** Replaces the lines. Line categories outside the request's current ones are ignored (repost to change matching). */
  @ApiPropertyOptional({ type: [PartRequestLineDto] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_LINES)
  @ValidateNested({ each: true })
  @Type(() => PartRequestLineDto)
  lines?: PartRequestLineDto[];

  /** Replaces the attached files ([] removes them). */
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_REQUEST_FILES)
  @IsString({ each: true })
  @MaxLength(300, { each: true })
  attachments?: string[];
}

/** A trader's price for one line of the request. */
export class OfferLineDto {
  /** The request line number (`lines[].no`, 1-based). */
  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  @Max(MAX_LINES)
  line!: number;

  /** Unit price in the request country's currency; the subtotal is unitPrice × the line quantity. */
  @ApiProperty({ example: 1200 })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(100_000_000_000)
  unitPrice!: number;

  /** Offering an alternative (another brand/model), described in `note`. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  alternative?: boolean;

  @ApiPropertyOptional({ example: 'متوفر — صناعة إيطالية' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  note?: string;

  @ApiPropertyOptional({ example: 3 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  leadTimeDays?: number;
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
  /** Several prices for the one part: single-line requests only. Use `lines` otherwise. */
  @ApiPropertyOptional({ type: [OfferOptionDto] })
  @ValidateIf((o: SubmitOfferDto) => o.options !== undefined || !o.lines)
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_OPTIONS)
  @ValidateNested({ each: true })
  @Type(() => OfferOptionDto)
  options?: OfferOptionDto[];

  /** Per-line prices for any subset of the request lines (partial offers allowed). */
  @ApiPropertyOptional({ type: [OfferLineDto] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_LINES)
  @ValidateNested({ each: true })
  @Type(() => OfferLineDto)
  lines?: OfferLineDto[];

  /** With `lines`: defaults to the sum of the priced lines; may be lower (bundle discount), never higher. */
  @ApiPropertyOptional({ example: 15000 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(100_000_000_000)
  total?: number;

  /**
   * Optional file from POST /market/files (e.g. the customer's sheet with prices). Only the request owner sees it.
   * On an edit: omitted keeps the current file, `[]` removes it, `[url]` replaces it.
   */
  @ApiPropertyOptional({ type: [String], maxItems: MAX_OFFER_FILES })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_OFFER_FILES)
  @IsString({ each: true })
  @MaxLength(300, { each: true })
  attachments?: string[];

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

  /**
   * «سعر PRO»: these prices are professional prices. Only for a requester who is a
   * verified technician/company (`requester.proType` set), else 400 PRO_PRICE_NOT_ALLOWED.
   * On an edit, omitted keeps the current value (docs/API_V2.md).
   */
  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  proPrice?: boolean;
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
