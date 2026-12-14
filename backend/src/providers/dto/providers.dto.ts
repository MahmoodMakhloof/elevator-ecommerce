import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { PROVIDER_PHASES } from '../provider-policy';
import { COMMISSION_BASES, DISPATCH_MODES, JOB_PAYMENT_MODES, VISIT_FEE_POLICIES } from '../../service-jobs/instant/instant-policy';
import { ValidateNested } from 'class-validator';
import { SERVICE_CATEGORY_GROUPS } from '../service-categories';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const upper = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value);

export const MAX_PORTFOLIO = 12;

/** PUT /provider/profile — creates or replaces my public profile. */
export class UpsertProviderProfileDto {
  @ApiProperty({ example: 'م. أحمد للمصاعد' })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  displayName!: string;

  @ApiPropertyOptional({ description: 'URL from POST /upload/image' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  logo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  bio?: string;

  @ApiProperty({ example: 'EG' })
  @Transform(upper)
  @Matches(/^[A-Z]{2}$/)
  countryCode!: string;

  @ApiPropertyOptional({ description: 'Where I work from (instant jobs rank by distance)' })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  baseLatitude?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  baseLongitude?: number;

  @ApiPropertyOptional({ description: 'Covers every region of the country' })
  @IsOptional()
  @IsBoolean()
  coversWholeCountry?: boolean;

  @ApiPropertyOptional({ type: [String], description: 'Region ids from GET /geo/countries/:code/regions' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(60)
  @IsUUID('all', { each: true })
  regionIds?: string[];

  @ApiProperty({ type: [String], description: 'ServiceCategory ids (GET /service-categories)' })
  @IsArray()
  @ArrayMaxSize(40)
  @IsUUID('all', { each: true })
  categoryIds!: string[];

  @ApiPropertyOptional({ type: [String], example: ['Otis', 'Kone'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  brands?: string[];

  @ApiPropertyOptional({ example: 8 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(70)
  yearsExperience?: number;

  @ApiPropertyOptional({ type: [String], description: `Work photos (our uploads), at most ${MAX_PORTFOLIO}` })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_PORTFOLIO)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  portfolio?: string[];

  @ApiPropertyOptional({ description: 'false pauses new jobs' })
  @IsOptional()
  @IsBoolean()
  acceptingJobs?: boolean;

  @ApiPropertyOptional({ description: 'With the «other» category: which other services (free text, public)', example: 'عزل الآبار ضد المياه' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  otherServices?: string;
}

/** PUT /provider/works/:categoryId — «أعمال سابقة» of one service: caption + up to 8 photos (our uploads). */
export class SaveProviderWorkDto {
  @ApiPropertyOptional({ example: 'تركيب مصعد 8 أدوار في المعادي، 2025' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  caption?: string | null;

  @ApiProperty({ type: [String], description: 'Photo URLs from POST /upload/image, in display order (at most 8)' })
  @IsArray()
  @ArrayMaxSize(8)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  photos!: string[];
}

/** POST /admin/services/works/photos/:id/hide — the reason is optional (shown to the provider). */
export class AdminHideWorkPhotoDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  reason?: string;
}

/** GET /providers — the public directory. */
export class DirectoryQueryDto {
  @ApiPropertyOptional({ example: 'EG' })
  @IsOptional()
  @Transform(upper)
  @Matches(/^[A-Z]{2}$/)
  countryCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  regionId?: string;

  @ApiPropertyOptional({ description: 'ServiceCategory id' })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ enum: SERVICE_CATEGORY_GROUPS, description: 'Any category of this group' })
  @IsOptional()
  @IsIn(SERVICE_CATEGORY_GROUPS as unknown as string[])
  group?: (typeof SERVICE_CATEGORY_GROUPS)[number];

  @ApiPropertyOptional({ example: 'Otis' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  brand?: string;

  @ApiPropertyOptional({ enum: ['TECHNICIAN', 'COMPANY'] })
  @IsOptional()
  @IsIn(['TECHNICIAN', 'COMPANY'])
  kind?: 'TECHNICIAN' | 'COMPANY';

  @ApiPropertyOptional({ example: 4 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(5)
  minRating?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

export class PageQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class RateProviderDto {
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

// ── subscriptions ───────────────────────────────────────────────────────────

export class CreateSubscriptionDto {
  @ApiProperty({ minimum: 1, maximum: 12, example: 1 })
  @IsInt()
  @Min(1)
  @Max(12)
  months!: number;

  @ApiProperty({ enum: ['WALLET', 'BANK_TRANSFER'] })
  @IsIn(['WALLET', 'BANK_TRANSFER'])
  method!: 'WALLET' | 'BANK_TRANSFER';

  @ApiPropertyOptional({ description: 'Client idempotency key (or the Idempotency-Key header): a retried WALLET purchase within 10 minutes replays' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9._:-]{8,80}$/)
  idempotencyKey?: string;
}

export class SubscriptionReceiptDto {
  @ApiProperty({ description: 'URL from POST /upload/receipt' })
  @IsString()
  @MaxLength(500)
  proofImageUrl!: string;
}

// ── reports ─────────────────────────────────────────────────────────────────

export const SERVICE_REPORT_TARGETS = ['OFFER', 'PROVIDER', 'JOB', 'CUSTOMER'] as const;
export const SERVICE_REPORT_REASONS = ['SPAM', 'MISLEADING', 'ABUSIVE', 'FRAUD', 'NO_RESPONSE', 'PROHIBITED', 'OTHER'] as const;

/** POST /service-reports. Customers: OFFER (offerId) or PROVIDER (providerId). Providers: JOB or CUSTOMER (jobId). */
export class CreateServiceReportDto {
  @ApiProperty({ enum: SERVICE_REPORT_TARGETS })
  @IsIn(SERVICE_REPORT_TARGETS as unknown as string[])
  targetType!: (typeof SERVICE_REPORT_TARGETS)[number];

  @ApiProperty({ enum: SERVICE_REPORT_REASONS })
  @IsIn(SERVICE_REPORT_REASONS as unknown as string[])
  reason!: (typeof SERVICE_REPORT_REASONS)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  note?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  offerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  providerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  jobId?: string;
}

// ── admin ───────────────────────────────────────────────────────────────────

export class AdminProvidersQueryDto extends PageQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(upper)
  @Matches(/^[A-Z]{2}$/)
  countryCode?: string;

  @ApiPropertyOptional({ enum: ['active', 'muted', 'hidden', 'unverified'] })
  @IsOptional()
  @IsIn(['active', 'muted', 'hidden', 'unverified'])
  status?: 'active' | 'muted' | 'hidden' | 'unverified';

  @ApiPropertyOptional({ enum: ['FREE', 'SUBSCRIBED', 'EXEMPT'] })
  @IsOptional()
  @IsIn(['FREE', 'SUBSCRIBED', 'EXEMPT'])
  tier?: 'FREE' | 'SUBSCRIBED' | 'EXEMPT';
}

export class AdminReasonDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(500)
  reason!: string;
}

export class AdminMuteDto extends AdminReasonDto {
  @ApiPropertyOptional({ description: 'ISO date; omit for an open-ended mute' })
  @IsOptional()
  @IsDateString()
  until?: string;
}

export class AdminTierDto {
  @ApiProperty({ enum: ['FREE', 'SUBSCRIBED', 'EXEMPT'] })
  @IsIn(['FREE', 'SUBSCRIBED', 'EXEMPT'])
  tier!: 'FREE' | 'SUBSCRIBED' | 'EXEMPT';

  @ApiPropertyOptional({ description: 'ISO date; SUBSCRIBED needs it in the future (a manual grant)' })
  @IsOptional()
  @IsDateString()
  subscribedUntil?: string;
}

/** Switch 1 (technicians): INSTANT dispatch. Every field optional; bounds mirror the settings registry. */
export class AdminInstantSettingsDto {
  @ApiPropertyOptional({ enum: DISPATCH_MODES })
  @IsOptional()
  @IsIn(DISPATCH_MODES as unknown as string[])
  dispatchMode?: (typeof DISPATCH_MODES)[number];

  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(30) @Max(900)
  acceptWindowSeconds?: number;

  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(50)
  waveSize?: number;

  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(20)
  maxWaves?: number;

  @ApiPropertyOptional() @IsOptional() @IsBoolean()
  fallbackToOffers?: boolean;

  @ApiPropertyOptional({ description: '0 = region only' }) @IsOptional() @IsInt() @Min(0) @Max(500)
  radiusKm?: number;

  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(10)
  maxActivePerProvider?: number;

  @ApiPropertyOptional() @IsOptional() @IsBoolean()
  shareContactsAfterAccept?: boolean;

  @ApiPropertyOptional({ enum: VISIT_FEE_POLICIES })
  @IsOptional()
  @IsIn(VISIT_FEE_POLICIES as unknown as string[])
  visitFeePolicy?: (typeof VISIT_FEE_POLICIES)[number];

  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(720)
  autoConfirmPaymentHours?: number;

  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(15) @Max(1440)
  noShowMinutes?: number;

  @ApiPropertyOptional({ description: 'Profit switch: Montra commission on instant jobs created from now on (default false)' }) @IsOptional() @IsBoolean()
  jobCommissionEnabled?: boolean;

  @ApiPropertyOptional({ example: 5, description: 'Percent, 0–100, at most 2 decimals; frozen on each job when it is created' })
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100)
  jobCommissionPercent?: number;

  @ApiPropertyOptional({ enum: COMMISSION_BASES })
  @IsOptional()
  @IsIn(COMMISSION_BASES as unknown as string[])
  jobCommissionBase?: (typeof COMMISSION_BASES)[number];

  @ApiPropertyOptional({ description: '0 = settle as soon as paid' }) @IsOptional() @IsInt() @Min(0) @Max(720)
  disputeWindowHours?: number;

  @ApiPropertyOptional({ example: { EG: 500 }, description: 'Open commission dues per country above which a technician is not offered instant jobs ({} = no limit)' })
  @IsOptional() @IsObject()
  providerDuesLimit?: Record<string, number>;

  @ApiPropertyOptional({ enum: JOB_PAYMENT_MODES, description: 'Profit switch: who the customer pays for new EGP instant jobs (default DIRECT_CASH)' })
  @IsOptional()
  @IsIn(JOB_PAYMENT_MODES as unknown as string[])
  jobPayment?: (typeof JOB_PAYMENT_MODES)[number];
}

export class AdminProviderSettingsDto {
  @ApiPropertyOptional({ enum: PROVIDER_PHASES })
  @IsOptional()
  @IsIn(PROVIDER_PHASES as unknown as string[])
  phase?: (typeof PROVIDER_PHASES)[number];

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  freeJobsPerMonth?: number;

  @ApiPropertyOptional({ example: { EG: 300, SA: 99 }, description: 'Monthly price per country, in its currency' })
  @IsOptional()
  @IsObject()
  subscriptionPrices?: Record<string, number>;

  @ApiPropertyOptional({ example: 7 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  jobTtlDays?: number;

  @ApiPropertyOptional({ description: 'Profit switch: maintenance contracts billed in-app (default false)' })
  @IsOptional()
  @IsBoolean()
  contractBilling?: boolean;

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  contractCommissionPercent?: number;

  @ApiPropertyOptional({ type: AdminInstantSettingsDto, description: 'INSTANT («فني فوري») dispatch switch and knobs' })
  @IsOptional()
  @ValidateNested()
  @Type(() => AdminInstantSettingsDto)
  instant?: AdminInstantSettingsDto;

  @ApiPropertyOptional({ description: '`version` the settings read returned; a newer stored value answers 409 SETTINGS_STALE' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  expectedVersion?: string;

  @ApiPropertyOptional({ description: 'Typed confirmations (a switch plan id, e.g. `market.phase:QUOTA`) to open a profit switch before its date or with unmet gates; audit-logged. See GET /admin/monetization/readiness.' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  confirmOpen?: string[];
}

export class AdminJobsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: ['OPEN', 'CLOSED', 'EXPIRED', 'CANCELLED'] })
  @IsOptional()
  @IsIn(['OPEN', 'CLOSED', 'EXPIRED', 'CANCELLED'])
  status?: 'OPEN' | 'CLOSED' | 'EXPIRED' | 'CANCELLED';

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(upper)
  @Matches(/^[A-Z]{2}$/)
  countryCode?: string;

  @ApiPropertyOptional({ description: 'ServiceCategory id' })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ description: '"true": jobs without any offer' })
  @IsOptional()
  @IsIn(['true', 'false'])
  noOffers?: 'true' | 'false';

  @ApiPropertyOptional({ description: '"true": hidden by moderation only' })
  @IsOptional()
  @IsIn(['true', 'false'])
  hidden?: 'true' | 'false';

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class AdminSubscriptionsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: ['PENDING', 'RECEIPT_SUBMITTED', 'ACTIVE', 'REJECTED', 'CANCELLED'] })
  @IsOptional()
  @IsIn(['PENDING', 'RECEIPT_SUBMITTED', 'ACTIVE', 'REJECTED', 'CANCELLED'])
  status?: 'PENDING' | 'RECEIPT_SUBMITTED' | 'ACTIVE' | 'REJECTED' | 'CANCELLED';
}

export class AdminReportsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: ['OPEN', 'RESOLVED', 'DISMISSED'] })
  @IsOptional()
  @IsIn(['OPEN', 'RESOLVED', 'DISMISSED'])
  status?: 'OPEN' | 'RESOLVED' | 'DISMISSED';

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(upper)
  @Matches(/^[A-Z]{2}$/)
  countryCode?: string;

  @ApiPropertyOptional({ enum: SERVICE_REPORT_TARGETS })
  @IsOptional()
  @IsIn(SERVICE_REPORT_TARGETS as unknown as string[])
  targetType?: (typeof SERVICE_REPORT_TARGETS)[number];
}

export class ResolveServiceReportDto {
  @ApiProperty({ enum: ['DISMISS', 'NONE', 'HIDE_CONTENT', 'MUTE_PROVIDER', 'HIDE_PROVIDER', 'HIDE_REVIEW'] })
  @IsIn(['DISMISS', 'NONE', 'HIDE_CONTENT', 'MUTE_PROVIDER', 'HIDE_PROVIDER', 'HIDE_REVIEW'])
  action!: 'DISMISS' | 'NONE' | 'HIDE_CONTENT' | 'MUTE_PROVIDER' | 'HIDE_PROVIDER' | 'HIDE_REVIEW';

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  note?: string;

  @ApiPropertyOptional({ description: 'MUTE_PROVIDER: ISO date; omit for open-ended' })
  @IsOptional()
  @IsDateString()
  muteUntil?: string;

  @ApiPropertyOptional({ description: 'HIDE_REVIEW: the review to hide' })
  @IsOptional()
  @IsUUID()
  reviewId?: string;
}

export class AdminReviewsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ description: '"true": hidden only' })
  @IsOptional()
  @IsIn(['true', 'false'])
  hidden?: 'true' | 'false';

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  providerId?: string;
}

export class AdminReviewVisibilityDto {
  @ApiProperty()
  @IsBoolean()
  isPublic!: boolean;
}

export class AdminKpisQueryDto {
  @ApiPropertyOptional({ example: '2026-11-01' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;

  @ApiPropertyOptional({ example: '2026-11-30' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(upper)
  @Matches(/^[A-Z]{2}$/)
  countryCode?: string;
}

// ── service categories (admin) ──────────────────────────────────────────────

export class CategoriesQueryDto {
  @ApiPropertyOptional({ example: 'EG', description: 'Only categories offered in this country' })
  @IsOptional()
  @Transform(upper)
  @Matches(/^[A-Z]{2}$/)
  countryCode?: string;
}

export class CreateServiceCategoryDto {
  @ApiProperty({ example: 'scaffolding' })
  @Transform(trim)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  @MaxLength(60)
  slug!: string;

  @ApiProperty({ example: 'سقالات' })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  nameAr!: string;

  @ApiProperty({ example: 'Scaffolding' })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  nameEn!: string;

  @ApiPropertyOptional({ example: { fr: 'Échafaudage' } })
  @IsOptional()
  @IsObject()
  translations?: Record<string, string>;

  @ApiPropertyOptional({ example: 'grid-outline' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  icon?: string;

  @ApiPropertyOptional({ enum: SERVICE_CATEGORY_GROUPS })
  @IsOptional()
  @IsIn(SERVICE_CATEGORY_GROUPS as unknown as string[])
  group?: (typeof SERVICE_CATEGORY_GROUPS)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ type: [String], description: 'ISO2 codes where offered; [] = every country' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @Matches(/^[A-Za-z]{2}$/, { each: true })
  countries?: string[];
}

export class UpdateServiceCategoryDto extends PartialType(CreateServiceCategoryDto) {}
