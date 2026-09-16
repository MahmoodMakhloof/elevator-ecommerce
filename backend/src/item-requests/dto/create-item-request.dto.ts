import {
  IsArray,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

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
  @IsString({ each: true })
  images?: string[];
}
