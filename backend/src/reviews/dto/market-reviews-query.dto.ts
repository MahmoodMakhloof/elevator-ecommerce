import { ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import { IsBoolean, IsInt, IsOptional, Matches, Max, Min } from "class-validator";

export class MarketReviewsQueryDto {
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  page?: number;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
  limit?: number;

  /** true: hidden only, false: visible only, absent: all. Read raw ("false" must stay false). */
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ obj, key }) => (obj[key] === undefined || obj[key] === "" ? undefined : obj[key] === true || String(obj[key]).toLowerCase() === "true"))
  @IsBoolean()
  hidden?: boolean;

  @ApiPropertyOptional({ example: "EG" })
  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z]{2}$/)
  countryCode?: string;
}
