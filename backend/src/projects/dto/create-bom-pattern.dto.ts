import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsString,
  IsBoolean,
  IsOptional,
  IsInt,
  Min,
  IsEnum,
  IsArray,
  ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";
import { ToBoolean } from "../../common/decorators/to-boolean.decorator";

// Define enum values for validation
export const BOM_CATEGORIES = {
  DOOR: "DOOR",
  MACHINE: "MACHINE",
  CONTROLLER: "CONTROLLER",
  RAIL: "RAIL",
  CABLE: "CABLE",
  ACCESSORY: "ACCESSORY",
} as const;

export const BOM_UNITS = {
  PCS: "PCS",
  SET: "SET",
  M: "M",
  KG: "KG",
} as const;

export type BOMCategory = typeof BOM_CATEGORIES[keyof typeof BOM_CATEGORIES];
export type BOMUnit = typeof BOM_UNITS[keyof typeof BOM_UNITS];

export class CreateBomPatternItemDto {
  @ApiProperty({
    description: "Human readable label for this BOM line (e.g. Landing Doors)",
    example: "Landing Doors",
  })
  @IsOptional()
  @IsString()
  label?: string;

  @ApiProperty({ enum: BOM_CATEGORIES })
  @IsEnum(BOM_CATEGORIES)
  bomCategory: BOMCategory;

  @ApiProperty({ example: "landing-door" })
  @IsString()
  productRole: string;

  @ApiProperty({
    description:
      'Dynamic quantity formula, can use project/spec fields (e.g. "stops * elevatorsCount")',
    example: "stops * elevatorsCount",
  })
  @IsString()
  quantityFormula: string;

  @ApiProperty({ enum: BOM_UNITS })
  @IsEnum(BOM_UNITS)
  unit: BOMUnit;

  @ApiPropertyOptional({
    description: "Required attributes for matching (JSON object)",
    type: Object,
  })
  @IsOptional()
  requiredAttributes?: Record<string, any>;

  @ApiPropertyOptional({
    description:
      'Conditional item selection rules. Example: [{ "when": { "doorType": "AUTOMATIC" }, "useItemId": "uuid-auto" }, { "default": true, "useItemId": "uuid-default" }]',
    type: Array,
  })
  @IsOptional()
  itemSelectionRules?: any;

  @ApiPropertyOptional({
    description:
      'Dynamic attributes formula JSON. Example: { "origin": "=doorOriginPreference", "hp": "=capacityKg * 0.01" }',
    type: Object,
  })
  @IsOptional()
  attributesFormula?: Record<string, any>;

  @ApiPropertyOptional({
    description:
      'Ordered OR alternatives. Example: [{ "label": "إيطالي", "categoryId": "uuid", "specs": [{ "key": "القدرة", "op": "gte", "value": "=requiredHp", "unit": "حصان" }] }]',
    type: Array,
  })
  @IsOptional()
  @IsArray()
  alternatives?: unknown[];

  @ApiPropertyOptional({
    description: "Optional category id to bind to specific subcategory",
  })
  @IsOptional()
  @IsString()
  categoryId?: string;

  @ApiPropertyOptional({
    description: "Sort order for display",
    default: 0,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class CreateBomPatternDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  // NOTE: no property initializers here — defaults live in the service.
  // Initializers would be materialized by the global ValidationPipe
  // (transform: true) on PATCH payloads that omit these fields, silently
  // resetting persisted values instead of preserving them.
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  priority?: number;

  @ApiPropertyOptional({ type: [CreateBomPatternItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateBomPatternItemDto)
  items?: CreateBomPatternItemDto[];

  @ApiPropertyOptional({ description: 'Coverage exclusions { categoryIds, itemIds }', type: Object })
  @IsOptional()
  coverageExclusions?: { categoryIds?: string[]; itemIds?: string[] };
}
