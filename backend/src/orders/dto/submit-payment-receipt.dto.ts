import { ApiProperty } from "@nestjs/swagger";
import { IsOptional, IsString, MaxLength, MinLength, Matches } from "class-validator";

/**
 * Same shape as the services/service-requests UPLOAD_URL rule (absolute
 * http(s) URL or a site-relative path, no whitespace), narrowed to what
 * POST /upload/receipt actually returns: a file in the private receipts store
 * (`<BACKEND_URL>/<API_PREFIX>/files/receipts/<name>.<image-ext>`). Any other
 * URL — an arbitrary external host, the public /uploads tree — is refused.
 * The host itself is checked against BACKEND_URL in the service.
 */
export const RECEIPT_UPLOAD_URL =
  /^(?:https?:\/\/[^\s/?#]+)?\/(?:[A-Za-z0-9_-]+\/)*files\/receipts\/[A-Za-z0-9_-]+\.(?:jpe?g|png|webp|gif)$/i;

export class SubmitPaymentReceiptDto {
  @ApiProperty({ example: "https://api.montralift.com/api/v1/files/receipts/1700000000000-a1b2c3d4e5f6.png" })
  @IsString()
  @Matches(RECEIPT_UPLOAD_URL, { message: "Receipt must be an image uploaded through /upload/receipt" })
  @MinLength(1)
  @MaxLength(500)
  receiptUrl: string;

  @ApiProperty({ example: "TRX-88231", required: false })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  reference?: string;
}
