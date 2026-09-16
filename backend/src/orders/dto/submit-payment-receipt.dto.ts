import { ApiProperty } from "@nestjs/swagger";
import { IsOptional, IsString, MaxLength, MinLength, Matches } from "class-validator";

export class SubmitPaymentReceiptDto {
  @ApiProperty({ example: "https://api.montralift.com/uploads/receipt-1.png" })
  @IsString()
  @Matches(/^(?:https?:\/\/[^\s]+|\/uploads\/[^\s]+)$/, { message: "Receipt must be an HTTP(S) image URL or uploaded image path" })
  @MinLength(1)
  @MaxLength(500)
  receiptUrl: string;

  @ApiProperty({ example: "TRX-88231", required: false })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  reference?: string;
}
