import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class SubmitCommissionTransferDto {
  @ApiProperty({ description: 'URL returned by POST /upload/receipt' })
  @IsString()
  @MaxLength(500)
  receiptUrl!: string;

  @ApiPropertyOptional({ description: 'Bank / InstaPay transfer reference' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  reference?: string;
}

export class RejectCommissionPaymentDto {
  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  reason!: string;
}

export const COMMISSION_PAYMENT_STATUSES = ['PENDING_REVIEW', 'CONFIRMED', 'REJECTED'] as const;
export class CommissionPaymentQueryDto {
  @ApiPropertyOptional({ enum: COMMISSION_PAYMENT_STATUSES })
  @IsOptional()
  @IsIn(COMMISSION_PAYMENT_STATUSES as unknown as string[])
  status?: (typeof COMMISSION_PAYMENT_STATUSES)[number];
}
