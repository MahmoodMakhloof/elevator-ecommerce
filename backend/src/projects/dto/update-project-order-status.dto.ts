import { IsEnum, IsNotEmpty } from 'class-validator';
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
}
