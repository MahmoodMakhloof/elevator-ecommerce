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
  ONLINE = "ONLINE", // Online payment gateway (Paymob, Fawry, etc.)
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
  @IsEnum(PaymentMethodEnum, { message: "paymentMethod must be one of the following values: CASH_ON_DELIVERY, ONLINE" })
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

  @ApiProperty({ example: "Please deliver in the morning", required: false })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiProperty({
    example: 30,
    required: false,
    description: "Deposit percentage (default 30%)",
  })
  @IsOptional()
  @IsNumber()
  depositPercentage?: number;

  @ApiProperty({
    example: 150.0,
    required: false,
    description: "Deposit amount (calculated if not provided)",
  })
  @IsOptional()
  @IsNumber()
  depositAmount?: number;

  @ApiProperty({
    required: false,
    description:
      "Start payment immediately after order creation (returns iframeUrl)",
    example: true,
  })
  @IsOptional()
  startPayment?: boolean;

  @ApiProperty({
    required: false,
    description: "Billing data for payment gateway",
    example: {
      firstName: "Ahmed",
      lastName: "Hassan",
      email: "user@example.com",
      phone: "+201234567890",
      address: "12 شارع التحرير",
      city: "Cairo",
    },
  })
  @IsOptional()
  @IsObject()
  billingData?: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    address?: string;
    city?: string;
    apartment?: string;
    floor?: string;
    building?: string;
    postalCode?: string;
    state?: string;
  };
}
