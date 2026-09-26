import {
  IsArray,
  ArrayMaxSize,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
  ArrayMinSize,
} from 'class-validator';
import { Type, Transform, TransformFnParams } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { CabinPricingBasis, CabinSelectionMode } from '@prisma/client';
import { ToBoolean } from '../../common/decorators/to-boolean.decorator';
import { COP_WALLS, type CopWall } from '../cop-placement';

/** Millimetres arrive fractional from a drag; nothing sub-millimetre is useful. */
const roundMm = ({ value }: TransformFnParams) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : value;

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

/**
 * A door on the cabin plan.
 *
 * This comes straight from a drag-and-drop canvas, so it is not tidy input:
 * dragging a door yields fractional millimetres, and the door carries the height
 * the elevation view draws it at. Validation is global with
 * `forbidNonWhitelisted: true`, so every field the configurator really sends has
 * to be declared here — an undeclared one is a 400 the customer cannot act on.
 *
 * Millimetres are rounded on the way in so nothing sub-millimetre is ever stored.
 */
export class CabinDoorPlacementDto {
  @ApiProperty({ example: 'FRONT' })
  @IsString()
  wall: string;

  @ApiProperty({ description: 'Distance from the wall start corner to the door leading edge' })
  @Transform(roundMm)
  @IsNumber()
  @Min(0)
  offsetMm: number;

  @ApiProperty({ description: 'Door clear opening width' })
  @Transform(roundMm)
  @IsNumber()
  @Min(1)
  widthMm: number;

  @ApiPropertyOptional({ description: 'Door leaf height, as drawn in the elevation view' })
  @IsOptional()
  @Transform(roundMm)
  @IsNumber()
  @Min(1)
  heightMm?: number;

  @ApiPropertyOptional({ description: 'Per-door style override' })
  @IsOptional()
  @IsUUID()
  doorStyleId?: string;
}

/**
 * Where the control panel (COP) sits: a wall and the distance from that wall's
 * start corner to the panel's leading edge — the same convention as a door.
 * Whether it fits and clears the doors is checked in the service
 * (`cop-placement.ts`), because that depends on the whole design.
 */
export class CabinCopPlacementDto {
  @ApiProperty({ enum: COP_WALLS, example: 'FRONT' })
  @IsIn(COP_WALLS as unknown as string[])
  wall: CopWall;

  @ApiProperty({ description: 'Distance from the wall start corner to the panel leading edge' })
  @Transform(roundMm)
  @IsNumber()
  @Min(0)
  offsetMm: number;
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
  @ArrayMaxSize(20)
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
  @ArrayMaxSize(8)
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CabinDoorPlacementDto)
  defaultDoorPlacements: CabinDoorPlacementDto[];

  @ApiPropertyOptional({ description: 'Default option ids preselected by this model' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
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
  @ArrayMaxSize(500)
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
  @ArrayMaxSize(8)
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CabinDoorPlacementDto)
  doorPlacements: CabinDoorPlacementDto[];

  @ApiPropertyOptional({
    type: CabinCopPlacementDto,
    description: 'Control panel position. Placed beside the first door when omitted.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => CabinCopPlacementDto)
  copPlacement?: CabinCopPlacementDto;

  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(100)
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
  @IsNotEmpty()
  reason: string;

  @ApiPropertyOptional({
    enum: ['REFUND', 'FORFEIT'],
    description:
      'Required once a factory has taken the order. FORFEIT pays the deposit to the ' +
      'factory and is only for a customer at fault.',
  })
  @IsOptional()
  @IsIn(['REFUND', 'FORFEIT'])
  outcome?: 'REFUND' | 'FORFEIT';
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
  @ArrayMaxSize(8)
  @ValidateNested({ each: true })
  @Type(() => CabinDoorPlacementDto)
  doorPlacements?: CabinDoorPlacementDto[];

  @ApiPropertyOptional({
    type: CabinCopPlacementDto,
    description: 'Control panel position. Placed beside the first door when omitted.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => CabinCopPlacementDto)
  copPlacement?: CabinCopPlacementDto;

  @ApiPropertyOptional({ type: [String], description: 'Standard option ids, any number of groups' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('4', { each: true })
  optionIds?: string[];
}

export class UpdateStandardCabinDesignDto extends PartialType(CreateStandardCabinDesignDto) {}
