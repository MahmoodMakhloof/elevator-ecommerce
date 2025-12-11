import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsString,
  IsBoolean,
  IsOptional,
  IsInt,
  Min,
  IsEnum,
  IsArray,
} from "class-validator";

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

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean = true;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  priority?: number = 0;

  @ApiPropertyOptional({ type: [CreateBomPatternItemDto] })
  @IsOptional()
  @IsArray()
  items?: CreateBomPatternItemDto[];
}
