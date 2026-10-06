import { ApiProperty } from "@nestjs/swagger";
import { IsEnum, IsIn, ValidateIf } from "class-validator";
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

  /** Required to ship: the platform rate table prices the shipment by size. */
  @ValidateIf((o) => o.status === SubOrderStatusUpdateEnum.SHIPPED)
  @IsIn(["SMALL", "MEDIUM", "LARGE", "VERY_LARGE"], { message: "اختار حجم الشحنة" })
  shippingClass?: string;
}

