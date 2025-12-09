import { IsEnum } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export enum OrderStatusEnum {
  PENDING = "PENDING",
  CONFIRMED = "CONFIRMED",
  SHIPPED = "SHIPPED",
  DELIVERED = "DELIVERED",
  CANCELLED = "CANCELLED",
}

export class UpdateOrderStatusDto {
  @ApiProperty({
    enum: OrderStatusEnum,
    description: "New order status",
    example: "CONFIRMED",
  })
  @IsEnum(OrderStatusEnum, {
    message:
      "Status must be one of: PENDING, CONFIRMED, SHIPPED, DELIVERED, CANCELLED",
  })
  status: string;
}
