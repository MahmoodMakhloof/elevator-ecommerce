import { IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { OrderStatus } from '@prisma/client';

export class UpdateProjectOrderStatusDto {
  @ApiProperty({
    description: 'New status for the project order',
    enum: OrderStatus,
    example: 'SHIPPED',
  })
  @IsEnum(OrderStatus)
  @IsNotEmpty()
  status: OrderStatus;

  @ApiProperty({
    description: 'Why the order is cancelled (stored when status is CANCELLED)',
    required: false,
    example: 'Item discontinued by the manufacturer',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  cancellationReason?: string;
}
