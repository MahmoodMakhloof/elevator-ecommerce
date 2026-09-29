import { ApiProperty } from "@nestjs/swagger";
import { IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from "class-validator";

/** Admin takes a sub-order back from its trader (only before it ships). */
export class UnassignSubOrderDto {
  @ApiProperty({ example: "التاجر مش بيرد" })
  @IsString()
  @MinLength(2)
  @MaxLength(500)
  reason: string;
}

/** Admin moves a sub-order to another trader (only before it ships). */
export class ReassignSubOrderDto {
  @ApiProperty({ description: "TraderProfile id of the new trader" })
  @IsUUID()
  traderId: string;

  @ApiProperty({ example: "أسرع في التوصيل" })
  @IsString()
  @MinLength(2)
  @MaxLength(500)
  reason: string;
}

/**
 * Admin drives a sub-order forward on the trader's behalf, or cancels it.
 * Same forward-only steps a trader can take; never backwards.
 */
export class AdminSubOrderStatusDto {
  @ApiProperty({ enum: ["SHIPPED", "DELIVERED", "CANCELLED"] })
  @IsIn(["SHIPPED", "DELIVERED", "CANCELLED"])
  status: "SHIPPED" | "DELIVERED" | "CANCELLED";

  @ApiProperty({ required: false, description: "Required when cancelling" })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;

  @ApiProperty({ required: false, enum: ["SMALL", "MEDIUM", "LARGE", "VERY_LARGE"] })
  @IsOptional()
  @IsIn(["SMALL", "MEDIUM", "LARGE", "VERY_LARGE"])
  shippingClass?: string;
}

/**
 * Admin decision on a supplier-reported customer-fault delivery failure:
 * CONFIRM applies the wallet penalty + trust event, DISMISS drops it.
 */
export class ReviewCustomerFaultDto {
  @ApiProperty({ enum: ["CONFIRM", "DISMISS"] })
  @IsIn(["CONFIRM", "DISMISS"])
  action: "CONFIRM" | "DISMISS";

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
