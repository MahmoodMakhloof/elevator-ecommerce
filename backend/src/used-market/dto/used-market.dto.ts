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
} from 'class-validator';
import { REPORT_REASONS, REPORT_STATUSES } from '../../market-reports/dto/market-report.dto';

/** Market reasons plus «اتباع خلاص» (ALREADY_SOLD: the listing is already sold). */
export const USED_REPORT_REASONS = [...REPORT_REASONS, 'ALREADY_SOLD'] as const;
import {
  LISTING_STATUSES,
  MAX_DOCUMENTS,
  MAX_IMAGES,
  PRICE_MODES,
  USED_CONDITIONS,
  type ListingStatus,
  type PriceMode,
  type UsedConditionCode,
} from '../used-policy';

const text = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const v = value.trim();
  return v === '' ? undefined : v;
};
const upper = ({ value }: { value: unknown }) => (typeof value === 'string' && value.trim() ? value.trim().toUpperCase() : undefined);
const nullableNumber = ({ value }: { value: unknown }) => (value === '' || value === null ? null : value === undefined ? undefined : Number(value));

export class CreateListingDto {
  @ApiProperty({ maxLength: 150 })
  @Transform(text)
  @IsString()
  @MinLength(3)
  @MaxLength(150)
  title!: string;

  @ApiProperty({ description: 'A used-market category (GET /used/categories)' })
  @IsUUID()
  categoryId!: string;

  @ApiPropertyOptional({ maxLength: 80 }) @Transform(text) @IsOptional() @IsString() @MaxLength(80)
  brand?: string | null;

  @ApiPropertyOptional({ maxLength: 80 }) @Transform(text) @IsOptional() @IsString() @MaxLength(80)
  model?: string | null;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1950) @Max(2100)
  year?: number | null;

  @ApiPropertyOptional({ enum: USED_CONDITIONS })
  @IsOptional()
  @IsIn(USED_CONDITIONS as unknown as string[])
  condition?: UsedConditionCode | null;

  @ApiPropertyOptional({ default: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000)
  quantity?: number;

  @ApiPropertyOptional({ enum: PRICE_MODES, default: 'FIXED', description: 'NEGOTIABLE = «قابل للتفاوض»' })
  @IsOptional()
  @IsIn(PRICE_MODES as unknown as string[])
  priceMode?: PriceMode;

  @ApiProperty({ description: 'In the country currency (always required)' })
  @Transform(nullableNumber)
  @IsNumber()
  price!: number;

  @ApiProperty({ example: 'EG' }) @Transform(upper) @Matches(/^[A-Z]{2}$/)
  countryCode!: string;

  @ApiPropertyOptional() @IsOptional() @IsUUID()
  regionId?: string | null;

  @ApiPropertyOptional({ maxLength: 100 }) @Transform(text) @IsOptional() @IsString() @MaxLength(100)
  city?: string | null;

  @ApiProperty({ maxLength: 4000 }) @Transform(text) @IsString() @MinLength(3) @MaxLength(4000)
  description!: string;

  @ApiProperty({ type: [String], description: 'POST /upload/image URLs (1–10)' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_IMAGES)
  @IsString({ each: true })
  images!: string[];

  @ApiPropertyOptional({ type: [String], description: 'POST /market/files URLs (private: inspection certificate…), ≤ 3' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_DOCUMENTS)
  @IsString({ each: true })
  documents?: string[];
}

/** Every field optional; country cannot change (repost instead). */
export class UpdateListingDto {
  @ApiPropertyOptional() @Transform(text) @IsOptional() @IsString() @MinLength(3) @MaxLength(150)
  title?: string;

  @ApiPropertyOptional() @IsOptional() @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional() @Transform(text) @IsOptional() @IsString() @MaxLength(80)
  brand?: string | null;

  @ApiPropertyOptional() @Transform(text) @IsOptional() @IsString() @MaxLength(80)
  model?: string | null;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1950) @Max(2100)
  year?: number | null;

  @ApiPropertyOptional({ enum: USED_CONDITIONS }) @IsOptional() @IsIn(USED_CONDITIONS as unknown as string[])
  condition?: UsedConditionCode | null;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000)
  quantity?: number;

  @ApiPropertyOptional({ enum: PRICE_MODES }) @IsOptional() @IsIn(PRICE_MODES as unknown as string[])
  priceMode?: PriceMode;

  @ApiPropertyOptional() @Transform(nullableNumber) @IsOptional() @IsNumber()
  price?: number | null;

  @ApiPropertyOptional() @IsOptional() @IsUUID()
  regionId?: string | null;

  @ApiPropertyOptional() @Transform(text) @IsOptional() @IsString() @MaxLength(100)
  city?: string | null;

  @ApiPropertyOptional() @Transform(text) @IsOptional() @IsString() @MinLength(3) @MaxLength(4000)
  description?: string;

  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(MAX_IMAGES) @IsString({ each: true })
  images?: string[];

  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(MAX_DOCUMENTS) @IsString({ each: true })
  documents?: string[];
}

export class ListingStatusDto {
  @ApiProperty({ enum: ['ACTIVE', 'RESERVED', 'SOLD'] })
  @IsIn(['ACTIVE', 'RESERVED', 'SOLD'])
  status!: 'ACTIVE' | 'RESERVED' | 'SOLD';

  /** SOLD: what it sold for (optional), in the listing currency. */
  @ApiPropertyOptional({ example: 45000 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(1e12)
  soldPrice?: number;

  /** SOLD: the buyer — one of the contacts who revealed my number on this listing (GET /used/me/listings/:id/contacts). */
  @ApiPropertyOptional({ description: 'UsedContactReveal id of the buyer' })
  @IsOptional()
  @IsUUID()
  buyerRevealId?: string;

  /** SOLD: sold to someone outside Montra. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  soldOutside?: boolean;
}

export const BROWSE_SORTS = ['newest', 'priceAsc', 'priceDesc'] as const;

export class UsedAlternativesDto {
  @ApiProperty({ description: 'Store catalog item id' }) @IsUUID()
  itemId!: string;

  @ApiPropertyOptional({ description: 'ISO country of the customer (limits listings to it)' }) @Transform(text) @IsOptional() @IsString() @Matches(/^[A-Za-z]{2}$/)
  countryCode?: string;
}

export class BrowseListingsDto {
  @ApiPropertyOptional() @Transform(text) @IsOptional() @IsString() @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ description: 'A used-market category' }) @IsOptional() @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional() @Transform(text) @IsOptional() @IsString() @MaxLength(80)
  brand?: string;

  @ApiPropertyOptional({ enum: USED_CONDITIONS }) @IsOptional() @IsIn(USED_CONDITIONS as unknown as string[])
  condition?: UsedConditionCode;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(0)
  minPrice?: number;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(0)
  maxPrice?: number;

  @ApiPropertyOptional({ example: 'EG' }) @Transform(upper) @IsOptional() @Matches(/^[A-Z]{2}$/)
  countryCode?: string;

  @ApiPropertyOptional() @IsOptional() @IsUUID()
  regionId?: string;

  @ApiPropertyOptional({ description: 'A seller user id' }) @IsOptional() @IsUUID()
  sellerId?: string;

  @ApiPropertyOptional({ enum: BROWSE_SORTS }) @IsOptional() @IsIn(BROWSE_SORTS as unknown as string[])
  sort?: (typeof BROWSE_SORTS)[number];

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  page?: number;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50)
  limit?: number;
}

export class PageDto {
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  page?: number;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50)
  limit?: number;
}

export class MyListingsDto extends PageDto {
  @ApiPropertyOptional({ enum: LISTING_STATUSES }) @IsOptional() @IsIn(LISTING_STATUSES as unknown as string[])
  status?: ListingStatus;
}

export class ReviewDto {
  @ApiProperty({ minimum: 1, maximum: 5 }) @Type(() => Number) @IsInt() @Min(1) @Max(5)
  rating!: number;

  @ApiPropertyOptional({ maxLength: 1000 }) @Transform(text) @IsOptional() @IsString() @MaxLength(1000)
  comment?: string;
}

export const USED_REPORT_TARGETS = ['LISTING', 'SELLER', 'WANTED'] as const;
export type UsedReportTargetType = (typeof USED_REPORT_TARGETS)[number];

/** POST /used/reports: a listing, a seller (user id), or a wanted ad. */
export class CreateUsedReportDto {
  @ApiProperty({ enum: USED_REPORT_TARGETS }) @IsIn(USED_REPORT_TARGETS as unknown as string[])
  targetType!: UsedReportTargetType;

  @ApiProperty({ enum: USED_REPORT_REASONS }) @IsIn(USED_REPORT_REASONS as unknown as string[])
  reason!: (typeof USED_REPORT_REASONS)[number];

  @ApiPropertyOptional({ maxLength: 1000 }) @Transform(text) @IsOptional() @IsString() @MaxLength(1000)
  note?: string;

  @ApiPropertyOptional() @IsOptional() @IsUUID()
  listingId?: string;

  @ApiPropertyOptional() @IsOptional() @IsUUID()
  sellerUserId?: string;

  @ApiPropertyOptional() @IsOptional() @IsUUID()
  wantedId?: string;
}

// ── wanted ads ──────────────────────────────────────────────────────────────

export class CreateWantedDto {
  @ApiProperty({ maxLength: 150 }) @Transform(text) @IsString() @MinLength(3) @MaxLength(150)
  title!: string;

  @ApiPropertyOptional({ maxLength: 2000 }) @Transform(text) @IsOptional() @IsString() @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional({ description: 'A used-market category' }) @IsOptional() @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional() @Transform(text) @IsOptional() @IsString() @MaxLength(80)
  brand?: string;

  @ApiPropertyOptional() @Transform(nullableNumber) @IsOptional() @IsNumber() @Min(0)
  maxBudget?: number | null;

  @ApiProperty({ example: 'EG' }) @Transform(upper) @Matches(/^[A-Z]{2}$/)
  countryCode!: string;

  @ApiPropertyOptional() @IsOptional() @IsUUID()
  regionId?: string;
}

export class BrowseWantedDto extends PageDto {
  @ApiPropertyOptional() @Transform(upper) @IsOptional() @Matches(/^[A-Z]{2}$/)
  countryCode?: string;

  @ApiPropertyOptional() @IsOptional() @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ description: '1: only ads in the categories of my live listings' }) @IsOptional() @IsIn(['0', '1', 'true', 'false'])
  matching?: string;
}

export class WantedReplyDto {
  @ApiPropertyOptional({ description: 'One of my live listings' }) @IsOptional() @IsUUID()
  listingId?: string;

  @ApiPropertyOptional({ maxLength: 500 }) @Transform(text) @IsOptional() @IsString() @MaxLength(500)
  note?: string;
}

// ── admin ───────────────────────────────────────────────────────────────────

export class AdminListingsDto extends PageDto {
  @ApiPropertyOptional({ enum: [...LISTING_STATUSES, 'HIDDEN', 'FRAUD'] })
  @IsOptional()
  @IsIn([...LISTING_STATUSES, 'HIDDEN', 'FRAUD'])
  status?: ListingStatus | 'HIDDEN' | 'FRAUD';

  @ApiPropertyOptional() @IsOptional() @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional() @Transform(upper) @IsOptional() @Matches(/^[A-Z]{2}$/)
  countryCode?: string;

  @ApiPropertyOptional() @Transform(text) @IsOptional() @IsString() @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ description: '1: safety categories and flagged listings only' }) @IsOptional() @IsIn(['0', '1', 'true', 'false'])
  safety?: string;

  @ApiPropertyOptional({ description: '1: listings with a photo identical to another seller\'s listing' }) @IsOptional() @IsIn(['0', '1', 'true', 'false'])
  duplicates?: string;

  @ApiPropertyOptional() @IsOptional() @IsUUID()
  sellerId?: string;
}

export class AdminReasonDto {
  @ApiProperty() @Transform(text) @IsString() @MinLength(3) @MaxLength(500)
  reason!: string;
}

export class AdminFraudDto extends AdminReasonDto {
  @ApiPropertyOptional({ description: 'Also mute the seller (indefinitely unless muteUntil)' })
  @IsOptional()
  @IsIn([true, false, 'true', 'false', '1', '0'])
  muteSeller?: boolean | string;

  @ApiPropertyOptional() @IsOptional() @IsDateString()
  muteUntil?: string;
}

export class AdminMuteDto extends AdminReasonDto {
  @ApiPropertyOptional() @IsOptional() @IsDateString()
  until?: string;
}

export class AdminFeatureDto {
  @ApiProperty({ description: '0 removes the flag' }) @Type(() => Number) @IsInt() @Min(0) @Max(90)
  days!: number;
}

export class AdminReportsDto extends PageDto {
  @ApiPropertyOptional({ enum: REPORT_STATUSES }) @IsOptional() @IsIn(REPORT_STATUSES as unknown as string[])
  status?: (typeof REPORT_STATUSES)[number];

  @ApiPropertyOptional({ enum: USED_REPORT_TARGETS }) @IsOptional() @IsIn(USED_REPORT_TARGETS as unknown as string[])
  targetType?: UsedReportTargetType;

  @ApiPropertyOptional() @Transform(upper) @IsOptional() @Matches(/^[A-Z]{2}$/)
  countryCode?: string;
}

export const USED_RESOLVE_ACTIONS = ['DISMISS', 'NONE', 'HIDE_CONTENT', 'MUTE_SELLER', 'MARK_FRAUD', 'HIDE_REVIEW'] as const;

export class ResolveUsedReportDto {
  @ApiProperty({ enum: USED_RESOLVE_ACTIONS }) @IsIn(USED_RESOLVE_ACTIONS as unknown as string[])
  action!: (typeof USED_RESOLVE_ACTIONS)[number];

  @ApiPropertyOptional() @Transform(text) @IsOptional() @IsString() @MinLength(3) @MaxLength(500)
  note?: string;

  @ApiPropertyOptional() @IsOptional() @IsDateString()
  muteUntil?: string;

  @ApiPropertyOptional({ description: 'HIDE_REVIEW: a review of the reported seller' }) @IsOptional() @IsUUID()
  reviewId?: string;
}

export class AdminKpisDto {
  @ApiPropertyOptional({ example: '2026-11-01' }) @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;

  @ApiPropertyOptional({ example: '2026-11-30' }) @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to?: string;

  @ApiPropertyOptional() @Transform(upper) @IsOptional() @Matches(/^[A-Z]{2}$/)
  countryCode?: string;
}

export class ReviewVisibilityDto {
  @ApiProperty() @IsIn([true, false])
  isPublic!: boolean;
}

export class AdminWantedDto extends PageDto {
  @ApiPropertyOptional() @Transform(upper) @IsOptional() @Matches(/^[A-Z]{2}$/)
  countryCode?: string;

  @ApiPropertyOptional({ enum: ['OPEN', 'CLOSED', 'EXPIRED', 'HIDDEN'] }) @IsOptional() @IsIn(['OPEN', 'CLOSED', 'EXPIRED', 'HIDDEN'])
  status?: 'OPEN' | 'CLOSED' | 'EXPIRED' | 'HIDDEN';
}

export class AdminReviewsDto extends PageDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID()
  sellerId?: string;

  @ApiPropertyOptional() @IsOptional() @IsIn(['0', '1', 'true', 'false'])
  hidden?: string;
}

// ── categories (admin) ──────────────────────────────────────────────────────

export class CategoryDto {
  @ApiProperty({ example: 'machines-motors' }) @Transform(text) @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) @MaxLength(60)
  slug!: string;

  @ApiProperty() @Transform(text) @IsString() @MinLength(2) @MaxLength(100)
  nameAr!: string;

  @ApiProperty() @Transform(text) @IsString() @MinLength(2) @MaxLength(100)
  nameEn!: string;

  @ApiPropertyOptional({ description: 'Ionicons name for the apps' }) @Transform(text) @IsOptional() @IsString() @MaxLength(60)
  icon?: string;

  @ApiPropertyOptional() @IsOptional() @IsBoolean()
  safetyCritical?: boolean;

  @ApiPropertyOptional() @IsOptional() @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100000)
  sortOrder?: number;
}

export class UpdateCategoryDto {
  @ApiPropertyOptional() @Transform(text) @IsOptional() @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) @MaxLength(60)
  slug?: string;

  @ApiPropertyOptional() @Transform(text) @IsOptional() @IsString() @MinLength(2) @MaxLength(100)
  nameAr?: string;

  @ApiPropertyOptional() @Transform(text) @IsOptional() @IsString() @MinLength(2) @MaxLength(100)
  nameEn?: string;

  @ApiPropertyOptional() @Transform(text) @IsOptional() @IsString() @MaxLength(60)
  icon?: string | null;

  @ApiPropertyOptional() @IsOptional() @IsBoolean()
  safetyCritical?: boolean;

  @ApiPropertyOptional() @IsOptional() @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100000)
  sortOrder?: number;
}

export class ReorderCategoriesDto {
  @ApiProperty({ type: [String], description: 'Category ids in the new order' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  ids!: string[];
}
