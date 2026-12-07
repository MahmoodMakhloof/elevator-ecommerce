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
import { CONTRACT_LIMITS, CONTRACT_STATUSES } from '../contract-policy';
import { SERVICE_DEAL_ANSWERS } from '../deal-policy';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const upper = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value);

/** POST /provider/contracts — propose a maintenance contract (exactly one of jobId, revealId, customerPhone). */
export class ProposeContractDto {
  @ApiPropertyOptional({ description: 'A job of the customer on which they contacted me' })
  @IsOptional()
  @IsUUID()
  jobId?: string;

  @ApiPropertyOptional({ description: 'A contact from my profile (GET /provider/contracts/candidates)' })
  @IsOptional()
  @IsUUID()
  revealId?: string;

  @ApiPropertyOptional({ description: "The customer's Montra login phone (local or international)" })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(25)
  customerPhone?: string;

  @ApiProperty({ example: 2 })
  @Type(() => Number)
  @IsInt()
  @Min(CONTRACT_LIMITS.elevatorsMin)
  @Max(CONTRACT_LIMITS.elevatorsMax)
  elevatorsCount!: number;

  @ApiProperty({ example: 'برج النيل، ١٢ شارع التحرير، الدقي' })
  @Transform(trim)
  @IsString()
  @MinLength(5)
  @MaxLength(300)
  buildingAddress!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  brand?: string;

  @ApiPropertyOptional({ description: "Default: the job's country, else my profile's" })
  @IsOptional()
  @Transform(upper)
  @Matches(/^[A-Z]{2}$/)
  countryCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  regionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  city?: string;

  @ApiProperty({ example: 1500, description: "Monthly price in the country's currency (recorded only; paid off-platform)" })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100_000_000)
  monthlyPrice!: number;

  @ApiProperty({ example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(CONTRACT_LIMITS.visitsPerMonthMin)
  @Max(CONTRACT_LIMITS.visitsPerMonthMax)
  visitsPerMonth!: number;

  @ApiProperty({ example: 12 })
  @Type(() => Number)
  @IsInt()
  @Min(CONTRACT_LIMITS.monthsMin)
  @Max(CONTRACT_LIMITS.monthsMax)
  months!: number;

  @ApiProperty({ example: '2027-01-01' })
  @IsDateString()
  startDate!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(5000)
  terms?: string;
}

/** POST /provider/contracts/:id/renew — a new proposal starting when this one ends. */
export class RenewContractDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100_000_000)
  monthlyPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(CONTRACT_LIMITS.visitsPerMonthMin)
  @Max(CONTRACT_LIMITS.visitsPerMonthMax)
  visitsPerMonth?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(CONTRACT_LIMITS.monthsMin)
  @Max(CONTRACT_LIMITS.monthsMax)
  months?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(5000)
  terms?: string;
}

export class ContractReasonDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  reason!: string;
}

export class ContractOptionalReasonDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class VisitIssueDto {
  @ApiProperty({ example: 'حبل الجر متآكل' })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({ description: 'The customer needs a part: they get a ready part-request draft' })
  @IsOptional()
  @IsBoolean()
  needsPart?: boolean;
}

/** PUT /provider/contracts/:id/visits/:visitId — log (or re-log) a visit. */
export class LogVisitDto {
  @ApiProperty({ example: '2027-01-03T10:00:00.000Z' })
  @IsDateString()
  visitedAt!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(3000)
  notes?: string;

  @ApiPropertyOptional({ type: [String], description: 'Our uploads (POST /upload/…)' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(CONTRACT_LIMITS.photosMax)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  photos?: string[];

  @ApiPropertyOptional({ type: [VisitIssueDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(CONTRACT_LIMITS.issuesMax)
  @ValidateNested({ each: true })
  @Type(() => VisitIssueDto)
  issues?: VisitIssueDto[];
}

export class DisputeVisitDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  note!: string;
}

export class LinkPartRequestDto {
  @ApiProperty({ description: 'The part request created with POST /market/requests from the draft' })
  @IsUUID()
  partRequestId!: string;
}

export class ContractListQueryDto {
  @ApiPropertyOptional({ enum: CONTRACT_STATUSES })
  @IsOptional()
  @IsIn(CONTRACT_STATUSES as unknown as string[])
  status?: (typeof CONTRACT_STATUSES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class AdminContractsQueryDto extends ContractListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(upper)
  @Matches(/^[A-Z]{2}$/)
  countryCode?: string;

  @ApiPropertyOptional({ description: 'Reference, provider name or address' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ description: 'Only contracts with a visit the customer disputed (waiting for an admin)' })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  disputed?: boolean;
}

/** «اتفقت مع مين؟ بكام؟» — POST /service-jobs/:id/deal, POST /providers/reveals/:revealId/deal. */
export class AnswerDealDto {
  @ApiProperty({ enum: SERVICE_DEAL_ANSWERS })
  @IsIn(SERVICE_DEAL_ANSWERS as unknown as string[])
  answer!: (typeof SERVICE_DEAL_ANSWERS)[number];

  @ApiPropertyOptional({ description: 'HIRED: the provider (one I contacted on this job)' })
  @IsOptional()
  @IsUUID()
  providerId?: string;

  @ApiPropertyOptional({ description: "Agreed price in the job country's currency" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100_000_000)
  price?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  note?: string;
}
