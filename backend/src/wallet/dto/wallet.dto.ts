import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString } from "class-validator";
import { WalletEntryReason, WalletTopupMethod } from "@prisma/client";

export class CreateTopupDto {
  @IsNumber()
  @IsPositive()
  amount!: number;

  @IsOptional()
  @IsEnum(WalletTopupMethod)
  method?: WalletTopupMethod;
}

export class SubmitReceiptDto {
  @IsString()
  @IsNotEmpty()
  proofImageUrl!: string;
}

export class RejectTopupDto {
  @IsString()
  @IsNotEmpty()
  reason!: string;
}

export class ManualEntryDto {
  @IsNumber()
  @IsPositive()
  amount!: number;

  @IsEnum(WalletEntryReason)
  reason!: WalletEntryReason;

  @IsString()
  @IsNotEmpty()
  note!: string;

  @IsOptional()
  @IsString()
  reference?: string;

  @IsOptional()
  @IsString()
  idempotencyKey?: string;
}
