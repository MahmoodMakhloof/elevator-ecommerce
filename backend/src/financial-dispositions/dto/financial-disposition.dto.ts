import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsIn, IsNumber, IsOptional, IsPositive, IsString, MaxLength, MinLength } from "class-validator";

export class DecideDispositionDto {
  @ApiProperty({ enum: ["REFUND_DUE", "RETAINED", "NO_FUNDS_RECEIVED"] })
  @IsIn(["REFUND_DUE", "RETAINED", "NO_FUNDS_RECEIVED"])
  decision!: "REFUND_DUE" | "RETAINED" | "NO_FUNDS_RECEIVED";

  @ApiPropertyOptional({ example: 500 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  refundAmount?: number;

  @ApiProperty() @IsString() @MinLength(3) @MaxLength(1000) note!: string;
}

export class CompleteDispositionDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) reference!: string;
}
