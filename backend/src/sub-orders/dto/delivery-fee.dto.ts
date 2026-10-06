import { ApiProperty } from "@nestjs/swagger";
import { IsIn, IsNumber, IsString, Max, MaxLength, Min, MinLength } from "class-validator";

export class RepickDeliveryFeeDto {
  @ApiProperty({ enum: ["SMALL", "MEDIUM", "LARGE", "VERY_LARGE"] })
  @IsIn(["SMALL", "MEDIUM", "LARGE", "VERY_LARGE"], { message: "اختار حجم الشحنة" })
  shippingClass: string;
}

export class AdminDeliveryFeeDto {
  @ApiProperty({ description: "Shipping fee the courier collects, EGP (VAT-inclusive)" })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000)
  amount: number;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(500)
  reason: string;
}
