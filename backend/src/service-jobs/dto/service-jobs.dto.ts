import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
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

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export const MAX_JOB_IMAGES = 6;

/** Quick facts about the elevator (all optional: many customers do not know them). */
export class ElevatorDetailsDto {
  @ApiPropertyOptional({ enum: ['PASSENGER', 'FREIGHT', 'HOSPITAL', 'HOME', 'ESCALATOR', 'OTHER'] })
  @IsOptional()
  @IsIn(['PASSENGER', 'FREIGHT', 'HOSPITAL', 'HOME', 'ESCALATOR', 'OTHER'])
  type?: string;

  @ApiPropertyOptional({ example: 8 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  floors?: number;

  @ApiPropertyOptional({ example: 630 })
  @IsOptional()
  @IsInt()
  @Min(50)
  @Max(20000)
  loadKg?: number;

  @ApiPropertyOptional({ example: 12 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  ageYears?: number;

  @ApiPropertyOptional({ description: 'Machine room: true / false / unknown (omit)' })
  @IsOptional()
  @IsBoolean()
  machineRoom?: boolean;
}

/** POST /service-jobs — «اطلب فني». */
export class CreateServiceJobDto {
  @ApiProperty({ description: 'ServiceCategory id (GET /service-categories?countryCode=)' })
  @IsUUID()
  categoryId!: string;

  @ApiProperty({ example: 'المصعد متوقف بين الدورين' })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional({ description: 'Required with the «other» category: which service (free text)', example: 'عزل البئر' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  otherService?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(4000)
  description?: string;

  @ApiPropertyOptional({ type: ElevatorDetailsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ElevatorDetailsDto)
  elevator?: ElevatorDetailsDto;

  @ApiPropertyOptional({ example: 'Otis' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  brand?: string;

  @ApiPropertyOptional({ type: [String], description: 'URLs from POST /upload/image' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_JOB_IMAGES)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  images?: string[];

  @ApiPropertyOptional({ description: 'URL from POST /upload/voice-note' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  voiceNoteUrl?: string;

  @ApiProperty({ example: 'EG' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z]{2}$/)
  countryCode!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  regionId?: string;

  @ApiPropertyOptional({ example: 'منوف' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  city?: string;

  @ApiPropertyOptional({ example: 'هذا الأسبوع، صباحًا' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  preferredTime?: string;

  @ApiPropertyOptional({ example: '2026-12-05' })
  @IsOptional()
  @IsDateString()
  preferredDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  urgent?: boolean;

  @ApiPropertyOptional({ enum: ['APP', 'WEB'] })
  @IsOptional()
  @IsIn(['APP', 'WEB'])
  source?: 'APP' | 'WEB';

  @ApiPropertyOptional({ description: 'Where the job is (instant dispatch ranks technicians by distance); both or neither' })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @ApiPropertyOptional({ description: 'Street/building/floor: shown only to the technician who accepts' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  addressLine?: string;
}

export class JobListQueryDto {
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

export class ProviderInboxQueryDto extends JobListQueryDto {
  @ApiPropertyOptional({ enum: ['new', 'offered', 'closed', 'history'] })
  @IsOptional()
  @IsIn(['new', 'offered', 'closed', 'history'])
  tab?: 'new' | 'offered' | 'closed' | 'history';
}

/** PUT /provider/jobs/:id/offer — at least a visit fee, an estimate or a note. */
export class SubmitServiceOfferDto {
  @ApiPropertyOptional({ example: 300, description: 'Visit / inspection fee; 0 = free visit' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100_000_000)
  visitFee?: number;

  @ApiPropertyOptional({ example: 5000 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000)
  estimateMin?: number;

  @ApiPropertyOptional({ example: 8000, description: 'Upper end of the estimate (a range)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000)
  estimateMax?: number;

  @ApiPropertyOptional({ example: 'غدًا بعد العصر' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  availability?: string;

  @ApiPropertyOptional({ example: '2026-12-02T09:00:00Z' })
  @IsOptional()
  @IsDateString()
  availableFrom?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  note?: string;

  /** Maintenance jobs only: a contract offer (all three or none). The customer accepts it in one tap. */
  @ApiPropertyOptional({ example: 1500, description: 'Maintenance jobs: monthly contract price' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100_000_000)
  monthlyPrice?: number;

  @ApiPropertyOptional({ example: 2, description: 'Maintenance jobs: visits per month' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(8)
  visitsPerMonth?: number;

  @ApiPropertyOptional({ example: 12, description: 'Maintenance jobs: contract length in months' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(36)
  months?: number;
}

/** Optional «اتفقت مع مين؟ بكام؟» answer given when closing a job. */
export class CloseJobDealDto {
  @ApiPropertyOptional({ description: 'A provider who sent an offer on this job' })
  @IsOptional()
  @IsUUID()
  providerId?: string;

  @ApiPropertyOptional({ description: 'Hired someone outside Montra' })
  @IsOptional()
  @IsBoolean()
  outside?: boolean;

  @ApiPropertyOptional({ example: 2500, description: 'Agreed price, in the job currency' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000_000)
  price?: number;
}

export class CloseServiceJobDto {
  @ApiPropertyOptional({ type: CloseJobDealDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CloseJobDealDto)
  deal?: CloseJobDealDto;
}

export class CancelServiceJobDto {
  @ApiPropertyOptional({ example: 'تم الإصلاح بنفسي', maxLength: 500 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  reason?: string;
}

/** «اقبل العقد»: the customer accepts a maintenance-contract offer. */
export class AcceptContractOfferDto {
  @ApiProperty({ example: 'عمارة 12، شارع النصر، المعادي' })
  @Transform(trim)
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  buildingAddress!: string;

  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  elevatorsCount?: number;

  @ApiPropertyOptional({ example: '2026-12-15', description: 'Default: today' })
  @IsOptional()
  @IsDateString()
  startDate?: string;
}
