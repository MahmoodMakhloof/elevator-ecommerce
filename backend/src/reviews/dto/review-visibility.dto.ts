import { IsBoolean } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class ReviewVisibilityDto {
  @ApiProperty({ example: false })
  @IsBoolean()
  isPublic: boolean;
}
