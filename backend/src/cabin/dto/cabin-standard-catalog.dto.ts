import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { CabinPricingBasis, CabinSelectionMode } from '@prisma/client';
import { ToBoolean } from '../../common/decorators/to-boolean.decorator';

// ───────────────────────── option groups (admin) ─────────────────────────

export class CreateCabinOptionGroupDto {
  @ApiProperty({ example: 'WALL_MATERIAL' })
  @IsString()
  code: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  nameAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  descriptionAr?: string;

  @ApiProperty({
    enum: CabinPricingBasis,
    description:
      'How every manufacturer prices this group. Changing it changes the unit of ' +
      'every price already entered against it.',
  })
  @IsEnum(CabinPricingBasis)
  pricingBasis: CabinPricingBasis;

  @ApiPropertyOptional({ enum: CabinSelectionMode, default: 'SINGLE' })
  @IsOptional()
  @IsEnum(CabinSelectionMode)
  selectionMode?: CabinSelectionMode;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isRequired?: boolean;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateCabinOptionGroupDto extends PartialType(CreateCabinOptionGroupDto) {}

// ───────────────────────── options (admin) ─────────────────────────

export class CreateCabinOptionDto {
  @ApiProperty()
  @IsUUID()
  groupId: string;

  @ApiProperty({ example: 'STAINLESS_304_BRUSHED' })
  @IsString()
  code: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  nameAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  descriptionAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  image?: string;

  @ApiPropertyOptional({ description: 'Display-only specs, e.g. { finish, thicknessMm, colorHex }' })
  @IsOptional()
  @IsObject()
  specs?: Record<string, unknown>;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateCabinOptionDto extends PartialType(CreateCabinOptionDto) {}

// ───────────────────────── standard models (admin) ─────────────────────────

export class CabinDoorPlacementDto {
  @ApiProperty({ example: 'FRONT' })
  @IsString()
  wall: string;

  @ApiProperty()
  @IsInt()
  @Min(0)
  offsetMm: number;

  @ApiProperty()
  @IsInt()
  @Min(1)
  widthMm: number;
}

export class CreateCabinModelDto {
  @ApiProperty({ example: 'CLASSIC_STAINLESS' })
  @IsString()
  code: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  nameAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  descriptionAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  heroImage?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  images?: string[];

  @ApiProperty()
  @IsInt()
  @Min(1)
  widthMm: number;

  @ApiProperty()
  @IsInt()
  @Min(1)
  depthMm: number;

  @ApiProperty()
  @IsInt()
  @Min(1)
  heightMm: number;

  @ApiProperty({ type: [CabinDoorPlacementDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CabinDoorPlacementDto)
  defaultDoorPlacements: CabinDoorPlacementDto[];

  @ApiPropertyOptional({ description: 'Default option ids preselected by this model' })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  optionIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  capacityKg?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  personCount?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateCabinModelDto extends PartialType(CreateCabinModelDto) {}

// ───────────────────────── price book (manufacturer) ─────────────────────────

export class UpsertOptionPriceDto {
  @ApiProperty()
  @IsUUID()
  optionId: string;

  @ApiProperty({ description: 'Unit is implied by the option group pricing basis' })
  @IsNumber()
  @Min(0)
  price: number;

  @ApiPropertyOptional({
    default: true,
    description: 'Turning this off makes you ineligible for any design using the option',
  })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isOffered?: boolean;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  leadTimeDaysDelta?: number;
}

/** Bulk save — the price-book UI edits a whole group at a time. */
export class SaveOptionPricesDto {
  @ApiProperty({ type: [UpsertOptionPriceDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpsertOptionPriceDto)
  prices: UpsertOptionPriceDto[];
}

// ───────────────────────── quoting (client) ─────────────────────────

export class CabinMarketQuoteDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  widthMm: number;

  @ApiProperty()
  @IsInt()
  @Min(1)
  depthMm: number;

  @ApiProperty()
  @IsInt()
  @Min(1)
  heightMm: number;

  @ApiProperty({ type: [CabinDoorPlacementDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CabinDoorPlacementDto)
  doorPlacements: CabinDoorPlacementDto[];

  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  optionIds: string[];

  @ApiPropertyOptional({ description: 'Standard model this design started from' })
  @IsOptional()
  @IsUUID()
  modelId?: string;
}

// ───────────────────────── assignment (manufacturer + admin) ─────────────────────────

export class RejectCabinOrderDto {
  @ApiProperty({ description: 'Why the job cannot be taken — shown to admins' })
  @IsString()
  reason: string;
}

export class CancelCabinOrderDto {
  @ApiProperty({ description: 'Why the order is being cancelled — shown to the customer' })
  @IsString()
  reason: string;
}

export class AdminAssignCabinOrderDto {
  @ApiProperty()
  @IsUUID()
  manufacturerId: string;

  @ApiProperty({ description: 'What this manufacturer will be paid. Margin = order total − this.' })
  @IsNumber()
  @Min(0)
  quotedCost: number;
}

// ───────────────────────── designs (client) ─────────────────────────

/**
 * A manufacturer-blind cabin design. Either start from a standard model (whose
 * dimensions and default picks fill in the blanks) or supply everything yourself.
 */
export class CreateStandardCabinDesignDto {
  @ApiPropertyOptional({ description: 'Standard model to start from' })
  @IsOptional()
  @IsUUID()
  modelId?: string;

  @ApiPropertyOptional({ description: 'Required unless a modelId supplies it' })
  @IsOptional()
  @IsInt()
  @Min(1)
  widthMm?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  depthMm?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  heightMm?: number;

  @ApiPropertyOptional({ type: [CabinDoorPlacementDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CabinDoorPlacementDto)
  doorPlacements?: CabinDoorPlacementDto[];

  @ApiPropertyOptional({ type: [String], description: 'Standard option ids, any number of groups' })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  optionIds?: string[];
}

export class UpdateStandardCabinDesignDto extends PartialType(CreateStandardCabinDesignDto) {}
