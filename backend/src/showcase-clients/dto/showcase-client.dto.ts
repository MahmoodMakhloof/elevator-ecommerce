import { Transform } from "class-transformer";
import { IsBoolean, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from "class-validator";
import { ApiProperty, ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import { IMAGE_URL_RE } from "../../completed-projects/dto/completed-project.dto";

export class CreateShowcaseClientDto {
  @ApiProperty({ example: "Emperor Developments" })
  @IsString()
  @MinLength(2)
  @MaxLength(191)
  name: string;

  @ApiPropertyOptional({ example: "إمبرور للتطوير العقاري" })
  @IsOptional()
  @IsString()
  @MaxLength(191)
  nameAr?: string;

  @ApiProperty({ description: "Uploaded logo URL (transparent PNG/WebP works best)" })
  @IsString()
  @MaxLength(500)
  @Matches(IMAGE_URL_RE, { message: "logo must be an http(s) URL or a site path" })
  logo: string;

  @ApiPropertyOptional({ example: "https://example.com" })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Matches(/^(https?:\/\/[^\s"'<>]+)?$/, { message: "website must be an http(s) URL" })
  website?: string;

  @ApiPropertyOptional({ default: true })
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

export class UpdateShowcaseClientDto extends PartialType(CreateShowcaseClientDto) {}
