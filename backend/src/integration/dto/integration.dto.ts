import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { parsePhone, toAsciiDigits } from '../../common/phone/international-phone';
import { ALL_INTEGRATION_SCOPES } from '../integration-scopes';

const E164 = /^\+[1-9]\d{7,14}$/;
const EXT_ID = /^[A-Za-z0-9._:@\-]{1,100}$/;

// ── Super-admin: manage clients ────────────────────────────────────────────

export class CreateIntegrationClientDto {
  @ApiProperty({ example: 'Montra ERP — شركة الأمل' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ enum: ALL_INTEGRATION_SCOPES, isArray: true })
  @IsArray()
  @ArrayMinSize(1)
  @IsIn(ALL_INTEGRATION_SCOPES, { each: true })
  scopes!: string[];

  @ApiPropertyOptional({ example: 'https://erp.example.com/hooks/montra' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  webhookUrl?: string;

  @ApiPropertyOptional({ default: 120 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(10)
  @Max(6000)
  rateLimitPerMin?: number;
}

export class UpdateIntegrationClientDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(120) name?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @IsIn(ALL_INTEGRATION_SCOPES, { each: true })
  scopes?: string[];

  @IsOptional() @IsBoolean() isActive?: boolean;

  /** Empty string clears the webhook. */
  @IsOptional() @IsString() @MaxLength(500) webhookUrl?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(10) @Max(6000) rateLimitPerMin?: number;
}

export class DeliveriesQueryDto {
  @IsOptional() @IsIn(['PENDING', 'DELIVERED', 'DEAD']) status?: string;
  @IsOptional() @IsString() clientId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number = 30;
}

// ── Integration endpoints ──────────────────────────────────────────────────

export class MatchLineDto {
  @ApiPropertyOptional({ description: 'Echoed back so the caller can correlate (e.g. its own line id)' })
  @IsOptional() @IsString() @MaxLength(100) ref?: string;
  @ApiPropertyOptional({ example: 'KM-51 0042' })
  @IsOptional() @IsString() @MaxLength(100) partNumber?: string;
  @ApiPropertyOptional({ example: 'ماتور باب اوتوماتيك' })
  @IsOptional() @IsString() @MaxLength(200) name?: string;
  @ApiPropertyOptional({ example: 'Otis' })
  @IsOptional() @IsString() @MaxLength(100) brand?: string;
}

export class CatalogMatchDto {
  @ApiProperty({ type: [MatchLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => MatchLineDto)
  lines!: MatchLineDto[];

  @ApiPropertyOptional({ default: 3, description: 'Candidates per line (1..5)' })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(5) limit?: number;
}

export class DraftLineDto {
  @ApiProperty({ example: 'ماتور باب' })
  @IsString() @MinLength(1) @MaxLength(200) name!: string;
  @ApiPropertyOptional({ default: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(99999) quantity?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) partNumber?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) brand?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) unit?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) notes?: string;
}

export class CreateRfqDraftDto {
  @ApiProperty({ description: 'The ERP tenant (company) id' })
  @Matches(EXT_ID) externalTenantId!: string;
  @ApiProperty({ description: 'The ERP user who needs the parts (must be linked)' })
  @Matches(EXT_ID) externalUserId!: string;
  @ApiProperty({ description: 'Idempotency key: the ERP part-request id. Same value = same draft.', example: 'pr_01HV…' })
  @Matches(EXT_ID) externalRef!: string;

  @ApiProperty({ example: 'EG' }) @Matches(/^[A-Za-z]{2}$/) countryCode!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() regionId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) city?: string;
  @ApiPropertyOptional({ description: 'Title shown to the buyer; defaults to the first line' })
  @IsOptional() @IsString() @MaxLength(200) title?: string;
  @ApiPropertyOptional({ description: 'Free notes for the traders (contact details are masked on read)' })
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;

  @ApiProperty({ type: [DraftLineDto] })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(30)
  @ValidateNested({ each: true }) @Type(() => DraftLineDto)
  lines!: DraftLineDto[];
}

const toE164 = ({ value, obj }: { value: unknown; obj: { countryCode?: unknown } }) =>
  parsePhone(value, typeof obj?.countryCode === 'string' ? obj.countryCode : 'EG')?.e164 ?? (typeof value === 'string' ? '' : value);

export class LinkStartDto {
  @ApiPropertyOptional({ example: 'EG', description: 'Only to read a local number' })
  @IsOptional() @Matches(/^[A-Za-z]{2}$/) countryCode?: string;
  @ApiProperty({ example: '01012345678' })
  @Transform(toE164) @IsString() @Matches(E164, { message: 'phone must be a valid mobile number' }) phone!: string;
  @Matches(EXT_ID) externalTenantId!: string;
  @Matches(EXT_ID) externalUserId!: string;
}

export class LinkConfirmDto extends LinkStartDto {
  @ApiProperty({ example: '123456' })
  @Transform(({ value }) => (typeof value === 'string' ? toAsciiDigits(value).trim() : value))
  @Length(6, 6) @Matches(/^\d{6}$/) code!: string;
}

export class LinkRevokeDto {
  @Matches(EXT_ID) externalTenantId!: string;
  @Matches(EXT_ID) externalUserId!: string;
}
