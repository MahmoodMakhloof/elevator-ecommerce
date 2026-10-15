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

/** v2: which edges of a feature panel carry an LED strip. */
export class CabinLedEdgesLayoutDto {
  @ApiProperty() @ToBoolean() @IsBoolean() top: boolean;
  @ApiProperty() @ToBoolean() @IsBoolean() bottom: boolean;
  @ApiProperty() @ToBoolean() @IsBoolean() sides: boolean;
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

  @ApiPropertyOptional({ nullable: true, description: 'v2: bottom edge from the floor (mm); null = from the skirting' })
  @IsOptional()
  @Transform(roundMm)
  @IsNumber()
  @Min(0)
  @Max(3500)
  bottomMm?: number | null;

  @ApiPropertyOptional({ nullable: true, description: 'v2: panel height (mm); null = up to the ceiling' })
  @IsOptional()
  @Transform(roundMm)
  @IsNumber()
  @Min(200)
  @Max(3500)
  heightMm?: number | null;

  @ApiPropertyOptional({ type: CabinLedEdgesLayoutDto, nullable: true, description: 'v2: which edges carry LED' })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CabinLedEdgesLayoutDto)
  ledEdges?: CabinLedEdgesLayoutDto | null;
}

// ───────────────────── design control v2 (Pro depth) ─────────────────────

export const PANEL_JOINTS = ['FLUSH', 'V_GROOVE', 'STEEL_STRIP'] as const;
export const MIRROR_SHAPES = ['RECT', 'ROUNDED', 'ARCH', 'FULL_HEIGHT', 'STRIP'] as const;
export const MIRROR_FRAMES = ['NONE', 'THIN_STEEL', 'BRONZE'] as const;
export const MIRROR_TINTS = ['CLEAR', 'BRONZE', 'GREY'] as const;
export const HANDRAIL_PROFILES = ['ROUND', 'FLAT', 'OVAL', 'DOUBLE_TUBE'] as const;
export const HANDRAIL_ENDS = ['RETURN_TO_WALL', 'ROUNDED', 'OPEN'] as const;
export const CEILING_LIGHT_LAYOUTS = ['SPOTS', 'LINEAR', 'CENTRE_PANEL', 'PERIMETER'] as const;
export const LINEAR_DIRECTIONS = ['ALONG_DEPTH', 'ALONG_WIDTH'] as const;
export const FLOOR_PATTERNS = ['PLAIN', 'CHECKER', 'DIAGONAL', 'RUNNER'] as const;
export const DOOR_PANEL_STYLES = ['PLAIN', 'HAIRLINE_ETCHED', 'PATTERN'] as const;
export const CORNER_PROFILES = ['SQUARE', 'ROUNDED_TRIM', 'STEEL_ANGLE'] as const;
export const LANDING_FRAMES = ['NARROW', 'WIDE', 'PORTAL'] as const;
export const LOP_STYLES = ['BUTTONS', 'TOUCH'] as const;
export const LOP_SIDES = ['LEFT', 'RIGHT'] as const;
export const LANDING_INDICATORS = ['NONE', 'ARROWS', 'DISPLAY'] as const;
const list = (values: readonly string[]) => values as unknown as string[];

/** v2: a wall cut into equal vertical panels. */
export class CabinWallPanelsLayoutDto {
  @ApiProperty({ minimum: 1, maximum: 8, description: 'Vertical panels across the wall (derived from widthMm when set)' })
  @IsInt()
  @Min(1)
  @Max(8)
  count: number;

  @ApiPropertyOptional({ nullable: true, minimum: 200, maximum: 1500, description: 'Nominal panel width (mm); when set it wins over count' })
  @IsOptional()
  @Transform(roundMm)
  @IsNumber()
  @Min(200)
  @Max(1500)
  widthMm?: number | null;

  @ApiProperty({ enum: PANEL_JOINTS })
  @IsIn(list(PANEL_JOINTS))
  joint: (typeof PANEL_JOINTS)[number];

  @ApiPropertyOptional({ nullable: true, description: 'Strip finish (a wall finish) for STEEL_STRIP joints; null = brushed steel' })
  @IsOptional()
  @IsUUID()
  jointOptionId?: string | null;
}

/** v2: a horizontal mid-rail / bumper across a wall. */
export class CabinWallRailLayoutDto {
  @ApiProperty({ description: 'Centre line from the floor (mm); 200 mm clear of floor and ceiling — checked at order time' })
  @Transform(roundMm)
  @IsNumber()
  @Min(200)
  @Max(3300)
  heightMm: number;

  @ApiProperty({ minimum: 20, maximum: 200, description: 'Band height (mm)' })
  @Transform(roundMm)
  @IsNumber()
  @Min(20)
  @Max(200)
  sizeMm: number;

  @ApiPropertyOptional({ nullable: true, description: 'A wall finish; null = brushed steel' })
  @IsOptional()
  @IsUUID()
  optionId?: string | null;
}

export class CabinMirrorStyleLayoutDto {
  @ApiProperty({ enum: MIRROR_SHAPES }) @IsIn(list(MIRROR_SHAPES)) shape: (typeof MIRROR_SHAPES)[number];
  @ApiProperty({ minimum: 0, maximum: 300 }) @Transform(roundMm) @IsNumber() @Min(0) @Max(300) radiusMm: number;
  @ApiProperty({ enum: MIRROR_FRAMES }) @IsIn(list(MIRROR_FRAMES)) frame: (typeof MIRROR_FRAMES)[number];
  @ApiProperty({ enum: MIRROR_TINTS }) @IsIn(list(MIRROR_TINTS)) tint: (typeof MIRROR_TINTS)[number];
}

export class CabinHandrailStyleLayoutDto {
  @ApiProperty({ enum: HANDRAIL_PROFILES }) @IsIn(list(HANDRAIL_PROFILES)) profile: (typeof HANDRAIL_PROFILES)[number];
  @ApiProperty({ minimum: 25, maximum: 60 }) @Transform(roundMm) @IsNumber() @Min(25) @Max(60) diameterMm: number;

  @ApiPropertyOptional({ nullable: true, description: 'A wall finish; null = the handrail option\'s own finish' })
  @IsOptional()
  @IsUUID()
  optionId?: string | null;

  @ApiProperty({ enum: HANDRAIL_ENDS }) @IsIn(list(HANDRAIL_ENDS)) ends: (typeof HANDRAIL_ENDS)[number];
  @ApiProperty() @ToBoolean() @IsBoolean() wrapCorners: boolean;
}

export class CabinCeilingLightsLayoutDto {
  @ApiProperty({ enum: CEILING_LIGHT_LAYOUTS }) @IsIn(list(CEILING_LIGHT_LAYOUTS)) layout: (typeof CEILING_LIGHT_LAYOUTS)[number];
  @ApiProperty({ minimum: 1, maximum: 6 }) @IsInt() @Min(1) @Max(6) rows: number;
  @ApiProperty({ minimum: 1, maximum: 6 }) @IsInt() @Min(1) @Max(6) cols: number;
  @ApiProperty({ minimum: 1, maximum: 6 }) @IsInt() @Min(1) @Max(6) count: number;
  @ApiProperty({ enum: LINEAR_DIRECTIONS }) @IsIn(list(LINEAR_DIRECTIONS)) direction: (typeof LINEAR_DIRECTIONS)[number];
  @ApiProperty({ minimum: 40, maximum: 150 }) @Transform(roundMm) @IsNumber() @Min(40) @Max(150) spotDiameterMm: number;
}

export class CabinCeilingLayoutDto {
  @ApiPropertyOptional({ type: CabinCeilingLightsLayoutDto, nullable: true, description: 'null = the ceiling option\'s own lights' })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CabinCeilingLightsLayoutDto)
  lights?: CabinCeilingLightsLayoutDto | null;

  @ApiPropertyOptional({ nullable: true, description: 'Perimeter frame finish (a wall finish); null = no frame' })
  @IsOptional()
  @IsUUID()
  frameOptionId?: string | null;

  @ApiProperty({ minimum: 0, maximum: 300, description: 'Suspended ceiling drop (mm); must clear the door heads — checked at order time' })
  @Transform(roundMm)
  @IsNumber()
  @Min(0)
  @Max(300)
  dropMm: number;
}

export class CabinFloorLayoutDto {
  @ApiProperty({ minimum: 0, maximum: 300 }) @Transform(roundMm) @IsNumber() @Min(0) @Max(300) borderMm: number;

  @ApiPropertyOptional({ nullable: true, description: 'Border / pattern accent: a FLOOR finish; null = a dark contrast' })
  @IsOptional()
  @IsUUID()
  borderOptionId?: string | null;

  @ApiProperty({ enum: FLOOR_PATTERNS }) @IsIn(list(FLOOR_PATTERNS)) pattern: (typeof FLOOR_PATTERNS)[number];

  @ApiPropertyOptional({ nullable: true, description: 'Threshold (sill) finish: a wall finish; null = aluminium' })
  @IsOptional()
  @IsUUID()
  sillOptionId?: string | null;
}

export class CabinVisionPanelLayoutDto {
  @ApiProperty() @Transform(roundMm) @IsNumber() @Min(80) @Max(1000) widthMm: number;
  @ApiProperty() @Transform(roundMm) @IsNumber() @Min(150) @Max(3000) heightMm: number;
  @ApiProperty() @Transform(roundMm) @IsNumber() @Min(300) @Max(3000) bottomMm: number;
}

export class CabinCarDoorLayoutDto {
  @ApiProperty({ enum: DOOR_PANEL_STYLES }) @IsIn(list(DOOR_PANEL_STYLES)) style: (typeof DOOR_PANEL_STYLES)[number];

  @ApiPropertyOptional({ type: CabinVisionPanelLayoutDto, nullable: true, description: 'A glass window in each leaf; must fit the leaf — checked at order time' })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CabinVisionPanelLayoutDto)
  vision?: CabinVisionPanelLayoutDto | null;

  @ApiPropertyOptional({ nullable: true, description: 'Door frame / jamb finish (a wall finish)' })
  @IsOptional()
  @IsUUID()
  frameOptionId?: string | null;
}

export class CabinCornersLayoutDto {
  @ApiProperty({ enum: CORNER_PROFILES }) @IsIn(list(CORNER_PROFILES)) profile: (typeof CORNER_PROFILES)[number];

  @ApiPropertyOptional({ nullable: true, description: 'Corner trim finish (a wall finish); null = brushed steel' })
  @IsOptional()
  @IsUUID()
  optionId?: string | null;
}

export class CabinLandingLopLayoutDto {
  @ApiProperty({ enum: LOP_STYLES }) @IsIn(list(LOP_STYLES)) style: (typeof LOP_STYLES)[number];
  @ApiProperty({ enum: LOP_SIDES, description: 'Side of the door as seen from the landing' }) @IsIn(list(LOP_SIDES)) side: (typeof LOP_SIDES)[number];
  @ApiProperty({ minimum: 900, maximum: 1200, description: 'Button centre height (mm)' }) @Transform(roundMm) @IsNumber() @Min(900) @Max(1200) heightMm: number;
}

/** v2: the landing outside the car (architrave, hall call station, lantern / display). */
export class CabinLandingLayoutDto {
  @ApiProperty({ enum: LANDING_FRAMES }) @IsIn(list(LANDING_FRAMES)) frame: (typeof LANDING_FRAMES)[number];

  @ApiPropertyOptional({ nullable: true, description: 'Frame finish (a wall finish); null = brushed steel' })
  @IsOptional()
  @IsUUID()
  frameOptionId?: string | null;

  @ApiProperty({ type: CabinLandingLopLayoutDto })
  @IsObject()
  @ValidateNested()
  @Type(() => CabinLandingLopLayoutDto)
  lop: CabinLandingLopLayoutDto;

  @ApiProperty({ enum: LANDING_INDICATORS }) @IsIn(list(LANDING_INDICATORS)) indicator: (typeof LANDING_INDICATORS)[number];

  @ApiPropertyOptional({ nullable: true, description: 'Landing wall finish — a preview only (a wall finish)' })
  @IsOptional()
  @IsUUID()
  wallOptionId?: string | null;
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

  @ApiPropertyOptional({ type: CabinWallPanelsLayoutDto, nullable: true, description: 'v2: vertical panelisation' })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CabinWallPanelsLayoutDto)
  panels?: CabinWallPanelsLayoutDto | null;

  @ApiPropertyOptional({ type: CabinWallRailLayoutDto, nullable: true, description: 'v2: horizontal mid-rail / bumper' })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CabinWallRailLayoutDto)
  rail?: CabinWallRailLayoutDto | null;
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

  // ── design control v2 (all optional) ──

  @ApiPropertyOptional({
    type: CabinFeaturePanelLayoutDto,
    isArray: true,
    description: 'v2: up to 4 feature panels (replaces featurePanel, which is still accepted)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(4)
  @ValidateNested({ each: true })
  @Type(() => CabinFeaturePanelLayoutDto)
  featurePanels?: CabinFeaturePanelLayoutDto[];

  @ApiPropertyOptional({ type: CabinMirrorLayoutDto, isArray: true, description: 'v2: a second mirror (at most one here)' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1)
  @ValidateNested({ each: true })
  @Type(() => CabinMirrorLayoutDto)
  extraMirrors?: CabinMirrorLayoutDto[];

  @ApiPropertyOptional({ type: CabinMirrorStyleLayoutDto, nullable: true })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CabinMirrorStyleLayoutDto)
  mirrorStyle?: CabinMirrorStyleLayoutDto | null;

  @ApiPropertyOptional({ type: CabinHandrailStyleLayoutDto, nullable: true })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CabinHandrailStyleLayoutDto)
  handrailStyle?: CabinHandrailStyleLayoutDto | null;

  @ApiPropertyOptional({ type: CabinCeilingLayoutDto, nullable: true })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CabinCeilingLayoutDto)
  ceiling?: CabinCeilingLayoutDto | null;

  @ApiPropertyOptional({ type: CabinFloorLayoutDto, nullable: true })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CabinFloorLayoutDto)
  floor?: CabinFloorLayoutDto | null;

  @ApiPropertyOptional({ type: CabinCarDoorLayoutDto, nullable: true })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CabinCarDoorLayoutDto)
  carDoor?: CabinCarDoorLayoutDto | null;

  @ApiPropertyOptional({ type: CabinCornersLayoutDto, nullable: true })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CabinCornersLayoutDto)
  corners?: CabinCornersLayoutDto | null;

  @ApiPropertyOptional({ type: CabinLandingLayoutDto, nullable: true })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CabinLandingLayoutDto)
  landing?: CabinLandingLayoutDto | null;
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
