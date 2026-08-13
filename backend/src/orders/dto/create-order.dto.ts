import {
  IsEnum,
  IsOptional,
  IsNumber,
  IsObject,
  IsString,
  IsArray,
  IsIn,
  ValidateNested,
} from "class-validator";
import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";

// Define enum locally to avoid Prisma Client issues in Docker
export enum PaymentMethodEnum {
  CASH_ON_DELIVERY = "CASH_ON_DELIVERY",
  BANK_TRANSFER = "BANK_TRANSFER",
}

class OrderItemDto {
  @ApiProperty({ example: "uuid-here", description: "Item ID" })
  @IsString()
  itemId: string;

  @ApiProperty({ example: 2 })
  @IsNumber()
  quantity: number;
}

export class CreateOrderDto {
  @ApiProperty({ example: [{ productId: "uuid", quantity: 2 }] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items: OrderItemDto[];

  @ApiProperty({ example: "CASH_ON_DELIVERY", required: false, enum: PaymentMethodEnum })
  @IsOptional()
  @IsEnum(PaymentMethodEnum, {
    message: "paymentMethod must be CASH_ON_DELIVERY or BANK_TRANSFER",
  })
  paymentMethod?: string;

  // Bank transfer only: whether the customer is sending the whole total up front
  // or just the deposit, with the balance collected on delivery.
  @ApiProperty({ example: "FULL", required: false, enum: ["FULL", "DEPOSIT"] })
  @IsOptional()
  @IsIn(["FULL", "DEPOSIT"])
  bankTransferAmount?: "FULL" | "DEPOSIT";

  @ApiProperty({ example: 50, required: false })
  @IsOptional()
  @IsNumber()
  shippingCost?: number = 0;

  @ApiProperty({
    example: { street: "123 Main St", city: "Cairo", governorate: "Cairo" },
  })
  @IsObject()
  shippingAddress: any;

  @ApiProperty({
    example: { street: "123 Main St", city: "Cairo" },
    required: false,
  })
  @IsOptional()
  @IsObject()
  billingAddress?: any;

  @ApiProperty({ example: "section-uuid", required: false })
  @IsOptional()
  @IsString()
  destinationSectionId?: string;

  @ApiProperty({ example: "Please deliver in the morning", required: false })
  @IsOptional()
  @IsString()
  notes?: string;


}
