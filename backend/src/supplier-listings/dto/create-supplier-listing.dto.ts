import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsNumber, IsEnum, IsOptional, Min } from 'class-validator';

// Define enum values for validation - must match Prisma schema
export const LISTING_STATUS = {
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
} as const;

export type ListingStatus = typeof LISTING_STATUS[keyof typeof LISTING_STATUS];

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

  @ApiPropertyOptional({ enum: LISTING_STATUS, default: LISTING_STATUS.ACTIVE })
  @IsOptional()
  @IsEnum(LISTING_STATUS)
  status?: ListingStatus;
}

