import { ApiProperty } from "@nestjs/swagger";
import { IsEnum, IsOptional, IsString, MaxLength } from "class-validator";
import { ReturnRefundMethod } from "@prisma/client";
import { UpdateReturnStatusDto } from "./update-return-status.dto";

export class AdminUpdateReturnStatusDto extends UpdateReturnStatusDto {
  @ApiProperty({
    description:
      "How the customer is refunded when completing a REFUND_ONLY return (default WALLET: credited to the customer wallet)",
    enum: ReturnRefundMethod,
    required: false,
  })
  @IsEnum(ReturnRefundMethod)
  @IsOptional()
  refundMethod?: ReturnRefundMethod;

  @ApiProperty({
    description: "Bank/InstaPay transfer reference (required for BANK_TRANSFER and INSTAPAY)",
    required: false,
  })
  @IsString()
  @MaxLength(191)
  @IsOptional()
  refundReference?: string;
}
