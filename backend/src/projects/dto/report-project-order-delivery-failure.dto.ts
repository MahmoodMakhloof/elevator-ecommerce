import { IsString, IsNotEmpty, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ReportProjectOrderDeliveryFailureDto {
  @ApiProperty({
    description: 'Reason for delivery failure',
    example: 'CUSTOMER_UNREACHABLE',
    enum: ['CUSTOMER_UNREACHABLE', 'CUSTOMER_REFUSED', 'WRONG_ADDRESS', 'DAMAGED_ITEMS', 'OTHER'],
  })
  @IsString()
  @IsNotEmpty()
  reason: string;

  @ApiProperty({
    description: 'Additional notes about the delivery failure',
    example: 'Customer phone was switched off',
    required: false,
  })
  @IsString()
  @IsOptional()
  notes?: string;
}
