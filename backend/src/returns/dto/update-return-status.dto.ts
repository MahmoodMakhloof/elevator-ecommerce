import { ApiProperty } from "@nestjs/swagger";
import { IsEnum, IsString, IsOptional } from "class-validator";
import { ReturnStatus } from "@prisma/client";

export class UpdateReturnStatusDto {
  @ApiProperty({ 
    description: "New status", 
    enum: ReturnStatus,
    example: ReturnStatus.APPROVED
  })
  @IsEnum(ReturnStatus)
  status: ReturnStatus;

  @ApiProperty({ description: "Trader notes", required: false })
  @IsString()
  @IsOptional()
  notes?: string;
}

