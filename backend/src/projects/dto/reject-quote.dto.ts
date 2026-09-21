import { ApiProperty } from "@nestjs/swagger";
import { IsString, MaxLength, MinLength } from "class-validator";

export class RejectQuoteDto {
  @ApiProperty({ description: "Why the customer is turning the quote down" })
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  reason: string;
}
