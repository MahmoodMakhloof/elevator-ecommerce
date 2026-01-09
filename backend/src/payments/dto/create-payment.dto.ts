import { IsNumber, IsOptional, IsString } from "class-validator";

export class CreatePaymentDto {
  @IsNumber()
  amount: number; // in smallest currency unit (e.g., cents or piasters)

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsString()
  orderId?: string;

  @IsOptional()
  @IsString()
  subOrderId?: string;

  @IsOptional()
  @IsString()
  financialTransferId?: string;

  @IsOptional()
  @IsString()
  traderId?: string;

  @IsOptional()
  @IsString()
  fromUserId?: string;

  @IsOptional()
  @IsString()
  toUserId?: string | null;

  @IsOptional()
  @IsString()
  paymentType?:
    | "CUSTOMER_DEPOSIT_PLATFORM"
    | "CUSTOMER_ORDER_PLATFORM"
    | "PLATFORM_ORDER_TRADER"
    | "PLATFORM_TRANSFER_TRADER"
    | "TRADER_TRANSFER_PLATFORM";
}
