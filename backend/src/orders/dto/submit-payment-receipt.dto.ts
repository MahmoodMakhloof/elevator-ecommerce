import { ApiProperty } from "@nestjs/swagger";
import { IsOptional, IsString, MaxLength, MinLength } from "class-validator";

export class SubmitPaymentReceiptDto {
  @ApiProperty({ example: "https://api.montralift.com/uploads/receipt-1.png" })
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  receiptUrl: string;

  @ApiProperty({ example: "TRX-88231", required: false })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  reference?: string;
}
