import {
  IsEnum,
  IsOptional,
  IsNumber,
  IsObject,
  IsString,
  IsArray,
  ValidateNested,
} from "class-validator";
import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";

// Define enum locally to avoid Prisma Client issues in Docker
export enum PaymentMethodEnum {
  CASH_ON_DELIVERY = "CASH_ON_DELIVERY",
  CARD = "CARD",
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
  @IsEnum(PaymentMethodEnum, { message: "paymentMethod must be CASH_ON_DELIVERY or CARD" })
  paymentMethod?: string;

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
