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

import {
  BOMCategory as PrismaBOMCategory,
  BOMUnit as PrismaBOMUnit,
} from "@prisma/client";

// Derived from the Prisma enums so the DTO can never drift from the schema
// (a hand-written copy once missed SAFETY/ELECTRICAL/CABIN_FIXTURES and every
// save of the seeded Montra Standard pattern returned 400).
export const BOM_CATEGORIES = PrismaBOMCategory;
export const BOM_UNITS = PrismaBOMUnit;

export type BOMCategory = PrismaBOMCategory;
export type BOMUnit = PrismaBOMUnit;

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
