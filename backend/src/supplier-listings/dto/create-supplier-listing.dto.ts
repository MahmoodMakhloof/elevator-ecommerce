import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsNumber, IsEnum, IsOptional, Min } from 'class-validator';
import { ListingStatus } from '@prisma/client';

export class CreateSupplierListingDto {
  @ApiProperty({ example: 'item-uuid-here' })
  @IsString()
  itemId: string;

  @ApiProperty({ example: 1000, description: 'Minimum price (hidden from clients)' })
  @IsNumber()
  @Min(0)
  minPrice: number;

  @ApiProperty({ example: 1500, description: 'Maximum price (hidden from clients)' })
  @IsNumber()
  @Min(0)
  maxPrice: number;

  @ApiProperty({ example: 50, default: 0 })
  @IsNumber()
  @Min(0)
  stock: number;

  @ApiProperty({ example: 7, default: 0, description: 'Lead time in days' })
  @IsNumber()
  @Min(0)
  leadTimeDays: number;

  @ApiPropertyOptional({ enum: ListingStatus, default: ListingStatus.ACTIVE })
  @IsOptional()
  @IsEnum(ListingStatus)
  status?: ListingStatus;
}

