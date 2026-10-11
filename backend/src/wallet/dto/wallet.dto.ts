import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
  Max,
  MaxLength,
} from "class-validator";
import { RECEIPT_URL, RECEIPT_URL_MESSAGE } from "../../upload/files-receipt-url";

/** Largest single top-up a customer can request (EGP). */
export const MAX_TOPUP_AMOUNT = 1_000_000;
import { WalletEntryReason, WalletTopupMethod } from "@prisma/client";

export class CreateTopupDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  @Max(MAX_TOPUP_AMOUNT)
  amount!: number;

  @IsOptional()
  @IsEnum(WalletTopupMethod)
  method?: WalletTopupMethod;
}

export class SubmitReceiptDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  @Matches(RECEIPT_URL, { message: RECEIPT_URL_MESSAGE })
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

  // Stored in a unique VARCHAR(191) column; longer used to fail as a 500.
  @IsOptional()
  @IsString()
  @MaxLength(191)
  idempotencyKey?: string;
}
