import { ApiProperty } from "@nestjs/swagger";
import { IsOptional, IsString } from "class-validator";

export class CancelReturnDto {
  @ApiProperty({ description: "Why the customer withdraws the request", required: false })
  @IsString()
  @IsOptional()
  notes?: string;
}
