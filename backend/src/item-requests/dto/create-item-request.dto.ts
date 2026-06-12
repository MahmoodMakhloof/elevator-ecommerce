import {
  IsArray,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateItemRequestDto {
  @ApiProperty({ example: "Gearless Traction Machine 630kg" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(191)
  name: string;

  @ApiPropertyOptional({ example: "ماكينة جر بدون تروس 630 كجم" })
  @IsOptional()
  @IsString()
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
