import { ApiProperty } from "@nestjs/swagger";
import { IsNotEmpty, IsString, MaxLength } from "class-validator";
import { Transform } from "class-transformer";

export class CreateTicketMessageDto {
  @ApiProperty({ description: "Reply text", maxLength: 5000 })
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  body: string;
}
