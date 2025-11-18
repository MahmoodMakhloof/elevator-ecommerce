import { IsEnum, IsOptional, IsNumber, IsObject, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { PaymentMethod } from '@prisma/client';

export class CreateOrderDto {
  @ApiProperty({ example: 'CASH_ON_DELIVERY' })
  @IsEnum(PaymentMethod)
  paymentMethod: PaymentMethod;

  @ApiProperty({ example: 50, required: false })
  @IsOptional()
  @IsNumber()
  shippingCost?: number = 0;

  @ApiProperty({ example: { street: '123 Main St', city: 'Cairo', governorate: 'Cairo' } })
  @IsObject()
  shippingAddress: any;

  @ApiProperty({ example: { street: '123 Main St', city: 'Cairo' }, required: false })
  @IsOptional()
  @IsObject()
  billingAddress?: any;

  @ApiProperty({ example: 'Please deliver in the morning', required: false })
  @IsOptional()
  @IsString()
  notes?: string;
}

