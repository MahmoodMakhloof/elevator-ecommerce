import { IsString, IsNotEmpty, IsOptional, MaxLength, Matches } from 'class-validator';
import { RECEIPT_URL, RECEIPT_URL_MESSAGE } from '../../upload/files-receipt-url';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Customer submits proof of their deposit transfer to the platform account. */
export class SubmitDepositReceiptDto {
  @ApiProperty({ description: 'URL of the uploaded transfer receipt image (from /upload/image)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  @Matches(RECEIPT_URL, { message: RECEIPT_URL_MESSAGE })
  receiptUrl: string;

  @ApiProperty({ description: 'Bank / InstaPay transfer reference number' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  reference: string;
}

/** Admin rejects a submitted receipt with a reason (customer re-uploads). */
export class RejectDepositReceiptDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason: string;
}

/** Admin records an outbound transfer (settlement / refund / forfeit). */
export class DepositTransferDto {
  @ApiProperty({ description: 'Outbound bank / InstaPay transfer reference number' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  reference: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
