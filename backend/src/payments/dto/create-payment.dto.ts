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
}
