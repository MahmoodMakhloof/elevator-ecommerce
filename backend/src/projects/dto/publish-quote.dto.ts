import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsBoolean, IsInt, IsNumber, IsOptional, IsString, IsUUID, Min } from "class-validator";

export class PublishQuoteDto {
  @ApiProperty({ description: "The internal offer this quote fulfils" })
  @IsUUID()
  offerId: string;

  @ApiProperty({ description: "Price shown to the customer, in EGP" })
  // Money convention throughout the app is 2 decimal places (see round2 in
  // common/money.util.ts) — reject anything more precise than a piaster.
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  customerPrice: number;

  @ApiProperty({ description: "Delivery estimate shown to the customer, in days" })
  @IsInt()
  @Min(0)
  deliveryDays: number;

  @ApiPropertyOptional({ description: "Internal note, never shown to the customer" })
  @IsOptional()
  @IsString()
  note?: string;

  @ApiPropertyOptional({ description: "Acknowledge a margin below the configured floor" })
  @IsOptional()
  @IsBoolean()
  confirmLowMargin?: boolean;
}
