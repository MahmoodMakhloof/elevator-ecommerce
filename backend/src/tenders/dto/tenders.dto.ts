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
import {
  TENDER_BUILDING_TYPES,
  TENDER_FILES_MAX,
  TENDER_PROGRESS,
  TENDER_SCALE_LIMITS,
  TENDER_SERVICE_PATTERN,
  TENDER_SERVICES_MAX,
  TENDER_VALUE_BANDS,
} from '../tender-policy';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const upper = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value);

export class TenderAttachmentDto {
  /** Echoed from the upload/prefill response; ignored (the URL identifies the file). */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  id?: string;

  /** A URL returned by POST /tender-files (…/tender-files/<filename>). */
  @ApiProperty()
  @IsString()
  @MaxLength(500)
  url!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  size?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  mime?: string;
}

export class TenderItemDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  itemId?: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  specs?: string;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  @Min(0.001)
  @Max(1_000_000)
  quantity!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(30)
  unit?: string;
}

/** The B↔C contract: POST /tenders and TendersService.createDraft. */
export class CreateTenderDto {
  @ApiProperty({ example: 'تركيب 4 مصاعد لبرج سكني' })
  @Transform(trim)
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(10_000)
  description?: string;

  @ApiProperty({ isArray: true, type: String, description: 'Service category slugs (GET /service-categories) and/or SUPPLY, OTHER' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(TENDER_SERVICES_MAX)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  @Matches(TENDER_SERVICE_PATTERN, { each: true })
  services!: string[];

  @ApiProperty({ example: 'EG' })
  @Transform(upper)
  @Matches(/^[A-Z]{2}$/)
  countryCode!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  regionId?: string;

  @ApiProperty({ example: '2026-12-31T12:00:00.000Z' })
  @IsDateString()
  deadline!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  siteVisitNote?: string;

  @ApiPropertyOptional({ type: [TenderAttachmentDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(TENDER_FILES_MAX)
  @ValidateNested({ each: true })
  @Type(() => TenderAttachmentDto)
  attachments?: TenderAttachmentDto[];

  @ApiPropertyOptional({ type: [TenderItemDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => TenderItemDto)
  items?: TenderItemDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  sourceProjectId?: string;

  // Optional scale shown in the teaser before companies pay the entry fee.
  @ApiPropertyOptional({ enum: TENDER_BUILDING_TYPES }) @IsOptional() @IsIn(TENDER_BUILDING_TYPES as unknown as string[]) buildingType?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(TENDER_SCALE_LIMITS.floorsMax) floors?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(TENDER_SCALE_LIMITS.elevatorsMax) elevatorsCount?: number;
  @ApiPropertyOptional({ enum: TENDER_VALUE_BANDS, description: "Project value band in the tender's currency" }) @IsOptional() @IsIn(TENDER_VALUE_BANDS as unknown as string[]) valueBand?: string;
}

/** Edit a DRAFT (or unpaid PENDING_PAYMENT) tender; fields as in create, all optional. */
export class UpdateTenderDto {
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MinLength(3) @MaxLength(200) title?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(10_000) description?: string;

  @ApiPropertyOptional({ isArray: true, type: String })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(TENDER_SERVICES_MAX)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  @Matches(TENDER_SERVICE_PATTERN, { each: true })
  services?: string[];

  @ApiPropertyOptional() @IsOptional() @Transform(upper) @Matches(/^[A-Z]{2}$/) countryCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() regionId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() deadline?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(2000) siteVisitNote?: string;

  @ApiPropertyOptional({ type: [TenderAttachmentDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(TENDER_FILES_MAX)
  @ValidateNested({ each: true })
  @Type(() => TenderAttachmentDto)
  attachments?: TenderAttachmentDto[];

  @ApiPropertyOptional({ type: [TenderItemDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => TenderItemDto)
  items?: TenderItemDto[];

  // Optional scale shown in the teaser before companies pay the entry fee.
  @ApiPropertyOptional({ enum: TENDER_BUILDING_TYPES }) @IsOptional() @IsIn(TENDER_BUILDING_TYPES as unknown as string[]) buildingType?: string | null;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(TENDER_SCALE_LIMITS.floorsMax) floors?: number | null;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(TENDER_SCALE_LIMITS.elevatorsMax) elevatorsCount?: number | null;
  @ApiPropertyOptional({ enum: TENDER_VALUE_BANDS, description: "Project value band in the tender's currency" }) @IsOptional() @IsIn(TENDER_VALUE_BANDS as unknown as string[]) valueBand?: string | null;
}

/** «المشروع ماشي؟» — POST /tenders/:id/progress (owner) and /bidder/tenders/:id/progress (winner). */
export class ProgressDto {
  @ApiProperty({ enum: TENDER_PROGRESS })
  @IsIn(TENDER_PROGRESS as unknown as string[])
  status!: (typeof TENDER_PROGRESS)[number];
}

export class PayDto {
  @ApiProperty({ enum: ['WALLET', 'BANK_TRANSFER'] })
  @IsIn(['WALLET', 'BANK_TRANSFER'])
  method!: 'WALLET' | 'BANK_TRANSFER';
}

export class ReceiptDto {
  @ApiProperty({ description: 'URL returned by POST /upload/receipt' })
  @IsString()
  @MaxLength(500)
  proofImageUrl!: string;
}

export class ReasonDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class RequiredReasonDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  reason!: string;
}

export class AdminCancelDto extends RequiredReasonDto {
  /** Default: the owner rule (refund only if nobody joined). */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  refundCreationFee?: boolean;
}

export class MarkRefundedDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  reference!: string;
}

export class AwardDto {
  @ApiProperty()
  @IsUUID()
  bidId!: string;
}

export class ReviewDto {
  @ApiProperty({ minimum: 1, maximum: 5 })
  @Type(() => Number)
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

export class BidBreakdownDto {
  @ApiProperty({ description: 'One of the tender services (category slug, SUPPLY or OTHER)' })
  @IsString()
  @MaxLength(60)
  @Matches(TENDER_SERVICE_PATTERN)
  service!: string;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000)
  amount!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class BidLineDto {
  @ApiProperty()
  @IsUUID()
  tenderItemId!: string;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000)
  unitPrice!: number;
}

export class SubmitBidDto {
  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  @Min(0.001)
  @Max(10_000_000_000)
  totalAmount!: number;

  @ApiPropertyOptional({ type: [BidBreakdownDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(TENDER_SERVICES_MAX)
  @ValidateNested({ each: true })
  @Type(() => BidBreakdownDto)
  breakdown?: BidBreakdownDto[];

  @ApiPropertyOptional({ type: [BidLineDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => BidLineDto)
  lines?: BidLineDto[];

  @ApiPropertyOptional({ description: 'Delivery / execution time in days' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3650)
  executionDays?: number;

  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(200) warranty?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(2000) paymentTerms?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(4000) notes?: string;

  @ApiPropertyOptional({ type: [TenderAttachmentDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => TenderAttachmentDto)
  attachments?: TenderAttachmentDto[];
}

export class PageQueryDto {
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
}

export class BrowseQueryDto extends PageQueryDto {
  @ApiPropertyOptional() @IsOptional() @Transform(upper) @Matches(/^[A-Z]{2}$/) countryCode?: string;
  @ApiPropertyOptional({ description: 'Category slug, SUPPLY or OTHER' }) @IsOptional() @IsString() @MaxLength(60) @Matches(TENDER_SERVICE_PATTERN) service?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() regionId?: string;
}

export class FeesQueryDto {
  @ApiProperty() @Transform(upper) @Matches(/^[A-Z]{2}$/) countryCode!: string;
}

export class AdminListQueryDto extends PageQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsIn(['DRAFT', 'PENDING_PAYMENT', 'OPEN', 'CLOSED', 'AWARDED', 'CANCELLED', 'EXPIRED_NO_BIDS']) status?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(upper) @Matches(/^[A-Z]{2}$/) countryCode?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(100) q?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['true', 'false']) hidden?: string;
}

export class AdminPaymentsQueryDto extends PageQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['PENDING', 'RECEIPT_SUBMITTED', 'CONFIRMED', 'REJECTED', 'CANCELLED', 'REFUNDED', 'REFUND_DUE'])
  status?: string;
}
