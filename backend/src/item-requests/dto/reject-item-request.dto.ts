import { IsNotEmpty, IsString, MaxLength } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class RejectItemRequestDto {
  @ApiProperty({ description: "Reason shown to the supplier" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason: string;
}
