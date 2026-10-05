import {
  IsOptional,
  IsNumber,
  IsObject,
  IsString,
  IsArray,
  IsIn,
  IsInt,
  Min,
  Max,
  ArrayMinSize,
  ArrayMaxSize,
  ValidateNested,
} from "class-validator";
import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";

/**
 * New orders are paid by bank transfer / InstaPay to the platform only.
 * CASH_ON_DELIVERY stays in the Prisma enum for historical rows.
 */
export const ORDER_PAYMENT_METHODS = ["BANK_TRANSFER"];
export const COD_CLOSED_MESSAGE =
  "الدفع عند الاستلام مش متاح. الدفع بيكون بتحويل بنكي أو إنستاباي على حساب المنصة.";
export const BANK_TRANSFER_AMOUNT_MESSAGE =
  "اختار هتحوّل كامل قيمة الطلب (FULL) ولا عربون (DEPOSIT).";
export const DEPOSIT_CLOSED_MESSAGE =
  "الدفع بعربون مقفول حاليًا. من فضلك اختار تحويل كامل قيمة الطلب.";

/** Upper bound on a single order line — far above any real elevator-parts
 *  order, low enough that quantity × price can never overflow or be abused. */
export const MAX_ORDER_LINE_QUANTITY = 10000;
/** Upper bound on distinct lines per order. */
export const MAX_ORDER_LINES = 100;

class OrderItemDto {
  @ApiProperty({ example: "uuid-here", description: "Item ID" })
  @IsString()
  itemId: string;

  @ApiProperty({ example: 2 })
  @IsInt()
  @Min(1)
  @Max(MAX_ORDER_LINE_QUANTITY)
  quantity: number;
}

export class CreateOrderDto {
  @ApiProperty({ example: [{ productId: "uuid", quantity: 2 }] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_ORDER_LINES)
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items: OrderItemDto[];

  @ApiProperty({ example: "BANK_TRANSFER", required: false, enum: ORDER_PAYMENT_METHODS })
  @IsOptional()
  @IsIn(ORDER_PAYMENT_METHODS, { message: COD_CLOSED_MESSAGE })
  paymentMethod?: string;

  // The whole total now, or a deposit now and the balance in cash on delivery.
  @ApiProperty({ example: "FULL", enum: ["FULL", "DEPOSIT"] })
  @IsIn(["FULL", "DEPOSIT"], { message: BANK_TRANSFER_AMOUNT_MESSAGE })
  bankTransferAmount: "FULL" | "DEPOSIT";

  // Ignored: shipping is priced per shipment after checkout.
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
