import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { Type } from 'class-transformer';
import { FAULT_BRAND_KINDS, FAULT_CODE_SOURCES, FAULT_TOPICS, LIMITS } from '../fault-codes.rules';

export class CreateFaultBrandDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(LIMITS.name) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LIMITS.name) nameAr?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LIMITS.slug) slug?: string;
  @ApiPropertyOptional({ enum: FAULT_BRAND_KINDS }) @IsOptional() @IsIn([...FAULT_BRAND_KINDS]) kind?: string;
}
export class UpdateFaultBrandDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(1) @MaxLength(LIMITS.name) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LIMITS.name) nameAr?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LIMITS.slug) slug?: string;
  @ApiPropertyOptional({ enum: FAULT_BRAND_KINDS }) @IsOptional() @IsIn([...FAULT_BRAND_KINDS]) kind?: string;
}

export class CreateFaultModelDto {
  @ApiProperty() @IsString() @MaxLength(64) brandId!: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(LIMITS.name) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LIMITS.name) nameAr?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LIMITS.version) version?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LIMITS.slug) slug?: string;
}
export class UpdateFaultModelDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(1) @MaxLength(LIMITS.name) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LIMITS.name) nameAr?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LIMITS.version) version?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LIMITS.slug) slug?: string;
}

const lines = () => [IsOptional(), IsArray(), ArrayMaxSize(LIMITS.listItems), IsString({ each: true }), MaxLength(LIMITS.listItem, { each: true })];
const ids = () => [IsOptional(), IsArray(), ArrayMaxSize(LIMITS.related), IsString({ each: true }), MaxLength(64, { each: true })];
function apply(decorators: PropertyDecorator[]): PropertyDecorator {
  return (target, key) => decorators.forEach((d) => d(target, key));
}

export class UpsertFaultCodeDto {
  @ApiProperty() @IsString() @MaxLength(64) modelId!: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(LIMITS.code) code!: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(LIMITS.meaning) meaningAr!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LIMITS.meaning) meaningEn?: string;
  @ApiPropertyOptional({ type: [String] }) @apply(lines()) causesAr?: string[];
  @ApiPropertyOptional({ type: [String] }) @apply(lines()) causesEn?: string[];
  @ApiPropertyOptional({ type: [String] }) @apply(lines()) checkStepsAr?: string[];
  @ApiPropertyOptional({ type: [String] }) @apply(lines()) checkStepsEn?: string[];
  @ApiPropertyOptional({ type: [String] }) @apply(ids()) relatedItemIds?: string[];
  @ApiPropertyOptional({ type: [String] }) @apply(ids()) relatedCategoryIds?: string[];
  @ApiPropertyOptional({ description: 'Lit bars of a seven-segment display, e.g. "ABF"; empty when it shows the code itself' }) @IsOptional() @IsString() @MaxLength(20) segments?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LIMITS.displayNote) displayNoteAr?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LIMITS.displayNote) displayNoteEn?: string;
  @ApiPropertyOptional({ enum: FAULT_TOPICS }) @IsOptional() @IsIn(['', ...FAULT_TOPICS]) topic?: string;
  @ApiPropertyOptional({ type: [String], description: 'Slugs of reviewed maintenance guides' }) @IsOptional() @IsArray() @ArrayMaxSize(LIMITS.guides) @IsString({ each: true }) @MaxLength(LIMITS.slug, { each: true }) guideSlugs?: string[];
  @ApiProperty({ enum: FAULT_CODE_SOURCES }) @IsIn([...FAULT_CODE_SOURCES]) sourceType!: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(LIMITS.sourceNote) sourceNote!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LIMITS.sourceUrl) sourceUrl?: string;
}

export class UpdateFaultCodeDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) modelId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(1) @MaxLength(LIMITS.code) code?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(1) @MaxLength(LIMITS.meaning) meaningAr?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LIMITS.meaning) meaningEn?: string;
  @ApiPropertyOptional({ type: [String] }) @apply(lines()) causesAr?: string[];
  @ApiPropertyOptional({ type: [String] }) @apply(lines()) causesEn?: string[];
  @ApiPropertyOptional({ type: [String] }) @apply(lines()) checkStepsAr?: string[];
  @ApiPropertyOptional({ type: [String] }) @apply(lines()) checkStepsEn?: string[];
  @ApiPropertyOptional({ type: [String] }) @apply(ids()) relatedItemIds?: string[];
  @ApiPropertyOptional({ type: [String] }) @apply(ids()) relatedCategoryIds?: string[];
  @ApiPropertyOptional({ description: 'Lit bars of a seven-segment display, e.g. "ABF"; empty when it shows the code itself' }) @IsOptional() @IsString() @MaxLength(20) segments?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LIMITS.displayNote) displayNoteAr?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LIMITS.displayNote) displayNoteEn?: string;
  @ApiPropertyOptional({ enum: FAULT_TOPICS }) @IsOptional() @IsIn(['', ...FAULT_TOPICS]) topic?: string;
  @ApiPropertyOptional({ type: [String], description: 'Slugs of reviewed maintenance guides' }) @IsOptional() @IsArray() @ArrayMaxSize(LIMITS.guides) @IsString({ each: true }) @MaxLength(LIMITS.slug, { each: true }) guideSlugs?: string[];
  @ApiPropertyOptional({ enum: FAULT_CODE_SOURCES }) @IsOptional() @IsIn([...FAULT_CODE_SOURCES]) sourceType?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(1) @MaxLength(LIMITS.sourceNote) sourceNote?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LIMITS.sourceUrl) sourceUrl?: string;
}

export class ListFaultCodesQueryDto {
  @ApiPropertyOptional({ enum: ['DRAFT', 'REVIEWED'] }) @IsOptional() @IsIn(['DRAFT', 'REVIEWED']) status?: 'DRAFT' | 'REVIEWED';
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) modelId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) brandId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) q?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}
