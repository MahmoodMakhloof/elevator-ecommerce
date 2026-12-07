import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsNumber,
  Max,
  Min,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

/** The trader UI allows 5; the API allows some headroom but stays bounded. */
export const MAX_ITEM_REQUEST_IMAGES = 10;

const hasText = (v: unknown) => typeof v === "string" && v.trim().length > 0;

export class CreateItemRequestDto {
  /** English name. Optional when the Arabic name is given (at least one is required). */
  @ApiPropertyOptional({ example: "Gearless Traction Machine 630kg" })
  @ValidateIf((o: CreateItemRequestDto) => !hasText(o.nameAr) || hasText(o.name))
  @IsString()
  @IsNotEmpty({ message: "name or nameAr is required" })
  @MaxLength(191)
  name?: string;

  /** Arabic name. Optional when the English name is given (at least one is required). */
  @ApiPropertyOptional({ example: "ماكينة جر بدون تروس 630 كجم" })
  @ValidateIf((o: CreateItemRequestDto) => !hasText(o.name) || hasText(o.nameAr))
  @IsString()
  @IsNotEmpty({ message: "name or nameAr is required" })
  @MaxLength(191)
  nameAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  descriptionAr?: string;

  @ApiProperty({ description: "Existing category id" })
  @IsString()
  @IsNotEmpty()
  categoryId: string;

  @ApiPropertyOptional({ description: "Free text: needs a new category, etc." })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  categoryNote?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(191)
  brand?: string;

  @ApiPropertyOptional({ description: "Flexible specs object" })
  @IsOptional()
  @IsObject()
  specifications?: Record<string, any>;

  @ApiPropertyOptional({ description: "Array of uploaded image URLs" })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_ITEM_REQUEST_IMAGES)
  @IsString({ each: true })
  @MaxLength(2048, { each: true })
  images?: string[];

  /** Optional: the supplier's price for this item. With `stock`, approval also creates their listing. */
  @ApiPropertyOptional({ example: 18500, description: "Supplier price (store currency, EGP); listing created on approval" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100_000_000)
  price?: number;

  /** Optional: pieces in stock for the listing created on approval (default 0 when only a price is given). */
  @ApiPropertyOptional({ example: 3 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  stock?: number;
}
