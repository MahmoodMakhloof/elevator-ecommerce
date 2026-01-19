import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsString,
  IsOptional,
  IsInt,
  Min,
  IsEnum,
  IsObject,
} from "class-validator";
import { BOMCategory, BOMUnit } from "@prisma/client";

export class CreateBomItemDto {
  @ApiProperty({
    description: "Item ID from the items catalog",
    example: "uuid-of-item",
  })
  @IsString()
  itemId: string;

  @ApiProperty({ example: 10 })
  @IsInt()
  @Min(1)
  quantity: number;

  @ApiProperty({ enum: ["PCS", "SET", "M", "KG"] })
  @IsEnum(["PCS", "SET", "M", "KG"])
  unit: BOMUnit;

  // Legacy fields - kept for backward compatibility but optional
  @ApiPropertyOptional({ enum: ["DOOR", "MACHINE", "CONTROLLER", "RAIL", "CABLE", "ACCESSORY"] })
  @IsOptional()
  @IsEnum(["DOOR", "MACHINE", "CONTROLLER", "RAIL", "CABLE", "ACCESSORY"])
  category?: BOMCategory;

  @ApiPropertyOptional({ example: "Landing Door" })
  @IsOptional()
  @IsString()
  productRole?: string;

  @ApiPropertyOptional({
    description: "Required attributes for matching (JSON object)",
    type: Object,
  })
  @IsOptional()
  @IsObject()
  requiredAttributes?: Record<string, any>;
}

export class UpdateBomItemDto {
  @ApiPropertyOptional({
    description: "Item ID from the items catalog",
  })
  @IsOptional()
  @IsString()
  itemId?: string;

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @IsInt()
  @Min(1)
  quantity?: number;

  @ApiPropertyOptional({ enum: ["PCS", "SET", "M", "KG"] })
  @IsOptional()
  @IsEnum(["PCS", "SET", "M", "KG"])
  unit?: BOMUnit;

  // Legacy fields - kept for backward compatibility
  @ApiPropertyOptional({ enum: ["DOOR", "MACHINE", "CONTROLLER", "RAIL", "CABLE", "ACCESSORY"] })
  @IsOptional()
  @IsEnum(["DOOR", "MACHINE", "CONTROLLER", "RAIL", "CABLE", "ACCESSORY"])
  category?: BOMCategory;

  @ApiPropertyOptional({ example: "Landing Door" })
  @IsOptional()
  @IsString()
  productRole?: string;

  @ApiPropertyOptional({
    description: "Required attributes for matching (JSON object)",
    type: Object,
  })
  @IsOptional()
  @IsObject()
  requiredAttributes?: Record<string, any>;
}
