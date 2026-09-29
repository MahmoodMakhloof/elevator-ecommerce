import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  Max,
  MinLength,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional, PartialType } from "@nestjs/swagger";

/** Absolute http(s) URL or a site-relative path; no quotes/spaces/brackets. */
export const IMAGE_URL_RE = /^(https?:\/\/|\/)[^\s"'<>]+$/;

export class CreateCompletedProjectDto {
  @ApiProperty({ example: "Residential tower — Nasr City" })
  @IsString()
  @MinLength(2)
  @MaxLength(191)
  title: string;

  @ApiPropertyOptional({ example: "برج سكني — مدينة نصر" })
  @IsOptional()
  @IsString()
  @MaxLength(191)
  titleAr?: string;

  @ApiProperty({ example: "القاهرة" })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  governorate: string;

  @ApiProperty({ example: "سكني" })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  buildingType: string;

  @ApiProperty({ example: 10 })
  @IsInt()
  @Min(1)
  @Max(200)
  floors: number;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  elevatorsCount?: number;

  @ApiProperty({ description: "Arabic description" })
  @IsString()
  @MinLength(10)
  @MaxLength(5000)
  description: string;

  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  @Matches(IMAGE_URL_RE, { each: true, message: "each image must be an http(s) URL or a site path" })
  images: string[];

  @ApiPropertyOptional({ example: "2026-06-01" })
  @IsOptional()
  @IsDateString()
  completedAt?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  // Implicit conversion would turn the string "false" into `true` (publish).
  @Transform(({ obj, key }) => obj[key])
  @IsBoolean()
  isPublished?: boolean;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(-100000)
  @Max(100000)
  sortOrder?: number;
}

export class UpdateCompletedProjectDto extends PartialType(CreateCompletedProjectDto) {}
