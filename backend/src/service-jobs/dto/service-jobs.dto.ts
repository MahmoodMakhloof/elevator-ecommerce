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
}
