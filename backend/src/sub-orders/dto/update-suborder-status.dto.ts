import { ApiProperty } from "@nestjs/swagger";
import { IsEnum } from "class-validator";
import { SubOrderStatus } from "@prisma/client";

export enum SubOrderStatusUpdateEnum {
  SHIPPED = "SHIPPED",
  DELIVERED = "DELIVERED",
  CASH_RECEIVED = "CASH_RECEIVED",
}

export class UpdateSubOrderStatusDto {
  @ApiProperty({
    enum: SubOrderStatusUpdateEnum,
    example: SubOrderStatusUpdateEnum.SHIPPED,
    description: "New status for the SubOrder (SHIPPED, DELIVERED, or CASH_RECEIVED)",
  })
  @IsEnum(SubOrderStatusUpdateEnum, {
    message: "Status must be one of: SHIPPED, DELIVERED, CASH_RECEIVED",
  })
  status: SubOrderStatusUpdateEnum;
}

