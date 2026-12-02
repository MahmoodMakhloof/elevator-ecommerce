import {
  IsOptional,
  IsNumber,
  IsString,
  IsArray,
  IsIn,
  IsInt,
  IsEmail,
  IsNotEmpty,
  Min,
  Max,
  MaxLength,
  Matches,
  ArrayMinSize,
  ArrayMaxSize,
  ValidateIf,
  ValidateNested,
  IsBoolean,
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
  @MaxLength(64)
  itemId: string;

  @ApiProperty({ example: 2 })
  @IsInt()
  @Min(1)
  @Max(MAX_ORDER_LINE_QUANTITY)
  quantity: number;

  /**
   * The unit price the customer was shown for this line. When sent, the order
   * is refused with 409 PRICE_CHANGED if the server's current price differs,
   * instead of silently charging the new one.
   */
  @ApiProperty({ example: 1250, required: false })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  expectedPrice?: number;
}

/** A filled-in optional text field (the checkout form sends "" for blanks). */
const filled = (v: unknown) => v !== undefined && v !== null && v !== "";

/**
 * The checkout form's address (frontend-client/app/checkout/page.tsx).
 * Nested fields used to be `any`: a non-string governorate crashed order
 * creation with a 500, and arbitrarily large or extra fields were stored
 * verbatim. Unknown keys are refused by the global forbidNonWhitelisted pipe.
 */
export class OrderAddressDto {
  @ApiProperty({ example: "Ahmed Ali", required: false })
  @ValidateIf((o) => filled(o.fullName) || !filled(o.name))
  @IsString()
  @IsNotEmpty({ message: "اكتب اسم المستلم" })
  @MaxLength(120)
  fullName?: string;

  /** Older clients sent the recipient as `name`. */
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @ApiProperty({ example: "01012345678" })
  @IsString()
  @Matches(/^\+?[0-9][0-9 -]{6,19}$/, { message: "اكتب رقم موبايل صحيح" })
  phone: string;

  @ApiProperty({ required: false })
  @ValidateIf((o) => filled(o.email))
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @ApiProperty({ example: "12 Tahrir St" })
  @IsString()
  @IsNotEmpty({ message: "اكتب العنوان" })
  @MaxLength(300)
  street: string;

  @ApiProperty({ example: "Cairo" })
  @IsString()
  @IsNotEmpty({ message: "اكتب المدينة" })
  @MaxLength(120)
  city: string;

  @ApiProperty({ example: "Cairo", required: false })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  governorate?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  postalCode?: string;

  /** ISO country of the address; must match the governorate's country (store countries only). */
  @ApiProperty({ required: false, example: "EG" })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z]{2}$/)
  countryCode?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  destinationSectionId?: string;

  @IsOptional() @IsString() @MaxLength(120) building?: string;
  @IsOptional() @IsString() @MaxLength(60) floor?: string;
  @IsOptional() @IsString() @MaxLength(60) apartment?: string;
  @IsOptional() @IsString() @MaxLength(200) landmark?: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
}

/** Billing is optional and informational; same fields, none required. */
export class OrderBillingAddressDto {
  @IsOptional() @IsString() @MaxLength(120) fullName?: string;
  @IsOptional() @IsString() @MaxLength(120) name?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @ValidateIf((o) => filled(o.email)) @IsEmail() @MaxLength(254) email?: string;
  @IsOptional() @IsString() @MaxLength(300) street?: string;
  @IsOptional() @IsString() @MaxLength(120) city?: string;
  @IsOptional() @IsString() @MaxLength(120) governorate?: string;
  @IsOptional() @IsString() @MaxLength(20) postalCode?: string;
  @IsOptional() @IsString() @MaxLength(64) destinationSectionId?: string;
  @IsOptional() @IsString() @MaxLength(120) building?: string;
  @IsOptional() @IsString() @MaxLength(60) floor?: string;
  @IsOptional() @IsString() @MaxLength(60) apartment?: string;
  @IsOptional() @IsString() @MaxLength(200) landmark?: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
}

/** Client-generated per checkout attempt (a UUID fits). */
export const CHECKOUT_KEY_PATTERN = /^[A-Za-z0-9_-]{16,100}$/;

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
    type: OrderAddressDto,
    example: { fullName: "Ahmed", phone: "01012345678", street: "123 Main St", city: "Cairo", governorate: "Cairo" },
  })
  @ValidateNested()
  @Type(() => OrderAddressDto)
  shippingAddress: OrderAddressDto;

  @ApiProperty({ type: OrderBillingAddressDto, required: false })
  @IsOptional()
  @ValidateNested()
  @Type(() => OrderBillingAddressDto)
  billingAddress?: OrderBillingAddressDto;

  @ApiProperty({ example: "section-uuid", required: false })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  destinationSectionId?: string;

  @ApiProperty({ example: "Please deliver in the morning", required: false })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  /**
   * One key per checkout attempt, reused on retries (also accepted as the
   * Idempotency-Key header). A retry whose first response was lost returns
   * the order already placed instead of placing and reserving a second one.
   */
  @ApiProperty({ required: false, example: "3f2b7c1e-9a4d-4c55-8a51-0d3c2e8f9b10" })
  @IsOptional()
  @Matches(CHECKOUT_KEY_PATTERN, { message: "idempotencyKey must be 16-100 letters, digits, - or _" })
  idempotencyKey?: string;

  /**
   * Pay the hold (FULL or DEPOSIT) from the wallet balance first; the rest is
   * the bank transfer (docs/STORE.md "Wallet"). walletAmount caps how much.
   */
  @ApiProperty({ required: false, example: true })
  @IsOptional()
  @IsBoolean()
  useWallet?: boolean;

  @ApiProperty({ required: false, example: 500 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  walletAmount?: number;
}

/** POST /orders/:id/pay-from-wallet */
export class PayFromWalletDto {
  @ApiProperty({ required: false, description: "Most to use (default: as much as the balance covers)" })
  @IsOptional()
  @IsNumber()
  @Min(0)
  amount?: number;

  @ApiProperty({ required: false, description: "Client idempotency key (or the Idempotency-Key header): a retried tap replays, never debits twice" })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9._:-]{8,80}$/)
  idempotencyKey?: string;
}
