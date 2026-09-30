import { IsBoolean } from "class-validator";
import { Transform } from "class-transformer";
import { ApiProperty } from "@nestjs/swagger";

export class ReviewVisibilityDto {
  @ApiProperty({ example: false })
  // The global pipe's implicit conversion turns any non-empty string into
  // `true`, so "no" would publish a review. Validate the raw body value.
  @Transform(({ obj, key }) => obj[key])
  @IsBoolean()
  isPublic: boolean;
}
