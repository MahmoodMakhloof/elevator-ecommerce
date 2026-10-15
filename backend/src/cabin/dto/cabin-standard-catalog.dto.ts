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
  Max,
  MaxLength,
  Min,
  Matches,
  ValidateNested,
  ArrayMinSize,
  ArrayUnique,
} from 'class-validator';
import { Type, Transform, TransformFnParams } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { CabinPricingBasis, CabinSelectionMode, CabinRenderSlot } from '@prisma/client';
import { ToBoolean } from '../../common/decorators/to-boolean.decorator';
import { COP_WALLS, type CopWall } from '../cop-placement';
import { DOOR_OPENINGS, type DoorOpening } from '../elevator-types';
import { CABIN_STYLES } from '../cabin-styles';

const RENDER_SLOTS = Object.values(CabinRenderSlot) as string[];
const STYLE_CODES = CABIN_STYLES.map((s) => s.code) as string[];
const ELEVATOR_TYPE_CODES = ['PASSENGER', 'BED', 'FREIGHT', 'HOME'] as const;
type ElevatorTypeCode = (typeof ELEVATOR_TYPE_CODES)[number];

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

  @ApiPropertyOptional({
    enum: CabinRenderSlot,
    default: 'NONE',
    description: 'Which part of the 3D cabin this group renders onto (studio preview)',
  })
  @IsOptional()
  @IsIn(RENDER_SLOTS)
  renderSlot?: CabinRenderSlot;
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

  @ApiPropertyOptional({ enum: DOOR_OPENINGS, description: 'How the door leaves open' })
  @IsOptional()
  @IsIn(DOOR_OPENINGS)
  opening?: DoorOpening;
}


const LAYOUT_WALLS = ['FRONT', 'BACK', 'LEFT', 'RIGHT'];
/** A split band keeps at least this much wall above and below the line. */
const LAYOUT_SPLIT_MIN_MM = 300;

export class CabinHandrailLayoutDto {
  @ApiProperty({ enum: LAYOUT_WALLS, isArray: true })
  @IsArray()
  @ArrayMaxSize(4)
  @ArrayUnique()
  @IsIn(LAYOUT_WALLS, { each: true })
  walls: string[];

  @ApiProperty({ description: 'Height of the rail top from the floor (mm)' })
  @Transform(roundMm)
  @IsNumber()
  @Min(600)
  @Max(1300)
  heightMm: number;
}

export class CabinMirrorLayoutDto {
  @ApiProperty({ enum: LAYOUT_WALLS })
  @IsIn(LAYOUT_WALLS)
  wall: string;

  @ApiProperty() @Transform(roundMm) @IsNumber() @Min(0) @Max(6000) offsetMm: number;
  @ApiProperty() @Transform(roundMm) @IsNumber() @Min(200) @Max(6000) widthMm: number;
  @ApiProperty() @Transform(roundMm) @IsNumber() @Min(0) @Max(3500) bottomMm: number;
  @ApiProperty() @Transform(roundMm) @IsNumber() @Min(200) @Max(3500) heightMm: number;
}

export class CabinFeaturePanelLayoutDto {
  @ApiProperty({ enum: LAYOUT_WALLS })
  @IsIn(LAYOUT_WALLS)
  wall: string;

  @ApiProperty() @Transform(roundMm) @IsNumber() @Min(0) @Max(6000) offsetMm: number;
  @ApiProperty() @Transform(roundMm) @IsNumber() @Min(200) @Max(6000) widthMm: number;

  @ApiPropertyOptional({ description: 'A wall finish for the panel; null = a contrast of the walls' })
  @IsOptional()
  @IsUUID()
  optionId?: string | null;

  @ApiProperty()
  @ToBoolean()
  @IsBoolean()
  led: boolean;
}

/** A two-tone wall: a lower band in its own finish, up to `heightMm` from the floor. */
export class CabinWallSplitLayoutDto {
  @ApiProperty({
    description:
      'Top of the lower band from the floor (mm). Must also leave 300 mm below the ceiling — checked at order time.',
  })
  @Transform(roundMm)
  @IsNumber()
  @Min(LAYOUT_SPLIT_MIN_MM)
  @Max(3500 - LAYOUT_SPLIT_MIN_MM)
  heightMm: number;

  @ApiPropertyOptional({ nullable: true, description: 'Wall finish of the lower band; null = the main wall finish' })
  @IsOptional()
  @IsUUID()
  lowerOptionId?: string | null;
}

/** How one wall is finished. A missing wall = the design's main wall finish, no split. */
export class CabinWallTreatmentDto {
  @ApiPropertyOptional({ nullable: true, description: "This wall's finish; null = the main wall finish" })
  @IsOptional()
  @IsUUID()
  optionId?: string | null;

  @ApiPropertyOptional({ type: CabinWallSplitLayoutDto, nullable: true })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CabinWallSplitLayoutDto)
  split?: CabinWallSplitLayoutDto | null;

  @ApiPropertyOptional({
    default: false,
    description: 'Panoramic glass wall: only on a wall with no door and no control panel',
  })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  glass?: boolean;
}

/**
 * Per-wall treatment keyed by wall. A typed class (rather than a free record)
 * so the global `forbidNonWhitelisted` pipe rejects any key that is not a wall.
 */
export class CabinWallsLayoutDto {
  @ApiPropertyOptional({ type: CabinWallTreatmentDto, nullable: true })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CabinWallTreatmentDto)
  FRONT?: CabinWallTreatmentDto | null;

  @ApiPropertyOptional({ type: CabinWallTreatmentDto, nullable: true })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CabinWallTreatmentDto)
  BACK?: CabinWallTreatmentDto | null;

  @ApiPropertyOptional({ type: CabinWallTreatmentDto, nullable: true })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CabinWallTreatmentDto)
  LEFT?: CabinWallTreatmentDto | null;

  @ApiPropertyOptional({ type: CabinWallTreatmentDto, nullable: true })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CabinWallTreatmentDto)
  RIGHT?: CabinWallTreatmentDto | null;
}

export const LIGHTING_TEMPERATURES = ['WARM', 'NEUTRAL', 'COOL'] as const;
export const COP_BUTTON_STYLES = ['ROUND', 'SQUARE'] as const;
export const COP_DISPLAYS = ['DOT_MATRIX', 'LCD', 'TFT'] as const;

/** Lighting mood; the factory reads it as the LED spec. */
export class CabinLightingLayoutDto {
  @ApiProperty({ enum: LIGHTING_TEMPERATURES, description: 'WARM 3000K / NEUTRAL 4000K / COOL 6000K' })
  @IsIn(LIGHTING_TEMPERATURES as unknown as string[])
  temperature: (typeof LIGHTING_TEMPERATURES)[number];

  @ApiProperty({ minimum: 30, maximum: 100, description: 'Brightness (%)' })
  @Transform(roundMm)
  @IsNumber()
  @Min(30)
  @Max(100)
  brightness: number;

  @ApiProperty({ description: 'Hidden LED strip around the ceiling edge' })
  @ToBoolean()
  @IsBoolean()
  cove: boolean;
}

/** Control-panel details; where it sits stays in copPlacement. */
export class CabinCopDetailsLayoutDto {
  @ApiProperty({ enum: COP_BUTTON_STYLES })
  @IsIn(COP_BUTTON_STYLES as unknown as string[])
  buttons: (typeof COP_BUTTON_STYLES)[number];

  @ApiProperty({ enum: COP_DISPLAYS })
  @IsIn(COP_DISPLAYS as unknown as string[])
  display: (typeof COP_DISPLAYS)[number];

  @ApiProperty()
  @ToBoolean()
  @IsBoolean()
  braille: boolean;
}

/**
 * Where the cabin's fixtures go: handrails, mirror, a feature panel and the
 * skirting. Omitted = Montra's recommended placement for the car. The studio
 * checks placement rules (overlaps with doors and the panel); the factory
 * builds from this as frozen on the order.
 */
export class CabinLayoutDto {
  @ApiProperty({ type: CabinHandrailLayoutDto })
  @ValidateNested()
  @Type(() => CabinHandrailLayoutDto)
  handrail: CabinHandrailLayoutDto;

  @ApiPropertyOptional({ type: CabinMirrorLayoutDto, nullable: true })
  @IsOptional()
  @ValidateNested()
  @Type(() => CabinMirrorLayoutDto)
  mirror?: CabinMirrorLayoutDto | null;

  @ApiPropertyOptional({ type: CabinFeaturePanelLayoutDto, nullable: true })
  @IsOptional()
  @ValidateNested()
  @Type(() => CabinFeaturePanelLayoutDto)
  featurePanel?: CabinFeaturePanelLayoutDto | null;

  @ApiProperty() @Transform(roundMm) @IsNumber() @Min(0) @Max(250) skirtingMm: number;

  @ApiPropertyOptional({ type: CabinWallsLayoutDto, nullable: true, description: 'Per-wall finish, split and glass' })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CabinWallsLayoutDto)
  walls?: CabinWallsLayoutDto | null;

  @ApiPropertyOptional({ type: CabinLightingLayoutDto, nullable: true })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CabinLightingLayoutDto)
  lighting?: CabinLightingLayoutDto | null;

  @ApiPropertyOptional({ type: CabinCopDetailsLayoutDto, nullable: true })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CabinCopDetailsLayoutDto)
  cop?: CabinCopDetailsLayoutDto | null;

  @ApiPropertyOptional({ nullable: true, description: 'Inside face of the car door(s); a wall finish' })
  @IsOptional()
  @IsUUID()
  doorFinishOptionId?: string | null;

  @ApiPropertyOptional({ nullable: true, description: 'Kick plate finish; a wall finish' })
  @IsOptional()
  @IsUUID()
  skirtingOptionId?: string | null;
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

  @ApiPropertyOptional({ enum: ELEVATOR_TYPE_CODES, default: 'PASSENGER' })
  @IsOptional()
  @IsIn(ELEVATOR_TYPE_CODES as unknown as string[])
  elevatorType?: ElevatorTypeCode;

  @ApiPropertyOptional({ enum: STYLE_CODES, description: 'Reference-design style grouping' })
  @IsOptional()
  @IsIn(STYLE_CODES)
  styleCode?: string;

  @ApiPropertyOptional({ default: false, description: "Highlighted in the studio's model picker" })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isFeatured?: boolean;

  @ApiPropertyOptional({ description: 'Rated load (kg) this model is built for' })
  @IsOptional()
  @IsInt()
  @Min(50)
  @Max(10000)
  ratedLoadKg?: number;
}

export class UpdateCabinModelDto extends PartialType(CreateCabinModelDto) {}

/**
 * Turn a shared studio design into a reference design: the admin designs in
 * the studio, shares it, and pastes the link. Geometry and finishes come from
 * the shared design; only the catalogue fields are given here.
 */
export class CreateModelFromSharedDto {
  @ApiProperty({ example: 'PAX_NIGHT_GOLD', description: 'Upper-case code, unique among reference designs' })
  @IsString()
  @Matches(/^[A-Z0-9_]{3,64}$/, { message: 'code must be 3-64 characters of A-Z, 0-9 or _' })
  code: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  nameAr?: string;

  @ApiPropertyOptional({ enum: STYLE_CODES })
  @IsOptional()
  @IsIn(STYLE_CODES)
  styleCode?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isFeatured?: boolean;
}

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

  @ApiPropertyOptional({ type: CabinLayoutDto, nullable: true, description: 'Fixture placement. null or omitted = Montra default.' })
  @IsOptional()
  @ValidateNested()
  @Type(() => CabinLayoutDto)
  layout?: CabinLayoutDto | null;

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

  @ApiPropertyOptional({ enum: ELEVATOR_TYPE_CODES, default: 'PASSENGER' })
  @IsOptional()
  @IsIn(ELEVATOR_TYPE_CODES as unknown as string[])
  elevatorType?: ElevatorTypeCode;

  @ApiPropertyOptional({ description: 'Rated load (kg) the engineer designs for' })
  @IsOptional()
  @IsInt()
  @Min(50)
  @Max(10000)
  ratedLoadKg?: number;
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

  @ApiPropertyOptional({ type: CabinLayoutDto, nullable: true, description: 'Fixture placement. null or omitted = Montra default.' })
  @IsOptional()
  @ValidateNested()
  @Type(() => CabinLayoutDto)
  layout?: CabinLayoutDto | null;

  @ApiPropertyOptional({ type: [String], description: 'Standard option ids, any number of groups' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('4', { each: true })
  optionIds?: string[];

  @ApiPropertyOptional({ enum: ELEVATOR_TYPE_CODES, default: 'PASSENGER' })
  @IsOptional()
  @IsIn(ELEVATOR_TYPE_CODES as unknown as string[])
  elevatorType?: ElevatorTypeCode;

  @ApiPropertyOptional({ description: 'Rated load (kg) the engineer designs for' })
  @IsOptional()
  @IsInt()
  @Min(50)
  @Max(10000)
  ratedLoadKg?: number;

  @ApiPropertyOptional({ description: "Customer-given label (e.g. \"Home lift for Dad's villa\")" })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;
}

export class UpdateStandardCabinDesignDto extends PartialType(CreateStandardCabinDesignDto) {}
