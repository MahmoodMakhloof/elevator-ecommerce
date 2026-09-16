import { ApiProperty } from "@nestjs/swagger";
import { IsEnum, IsIn, IsOptional } from "class-validator";
import { SubOrderStatus } from "@prisma/client";

export enum SubOrderStatusUpdateEnum {
  SHIPPED = "SHIPPED",
  DELIVERED = "DELIVERED",
}

export class UpdateSubOrderStatusDto {
  @ApiProperty({
    enum: SubOrderStatusUpdateEnum,
    example: SubOrderStatusUpdateEnum.SHIPPED,
    description: "New status for the SubOrder (SHIPPED or DELIVERED). ASSIGNED → SHIPPED → DELIVERED",
  })
  @IsEnum(SubOrderStatusUpdateEnum, {
    message: "Status must be one of: SHIPPED, DELIVERED",
  })
  status: SubOrderStatusUpdateEnum;

  @IsOptional()
  @IsIn(["SMALL", "MEDIUM", "LARGE", "VERY_LARGE"])
  shippingClass?: string;
}

