import { ApiProperty } from "@nestjs/swagger";
import { IsString, IsNotEmpty, MinLength } from "class-validator";

export class RejectSubOrderDto {
  @ApiProperty({
    description: "Reason for rejecting the SubOrder",
    example: "Insufficient stock available",
    minLength: 10,
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(10, { message: "Rejection reason must be at least 10 characters long" })
  reason: string;
}

