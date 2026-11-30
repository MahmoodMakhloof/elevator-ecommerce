import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsNumber, IsEnum, IsOptional, IsPositive, Min, ValidateIf } from 'class-validator';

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

  @ApiProperty({ example: 1000, description: 'Supplier price (price supplier sells to platform); must be greater than 0' })
  @IsNumber()
  @IsPositive({ message: 'supplierPrice must be greater than 0' })
  supplierPrice: number;

  @ApiPropertyOptional({
    example: 900,
    nullable: true,
    description:
      'Optional price for verified technicians/companies («سعر الفنيين»), same basis as supplierPrice and lower than it. null clears it.',
  })
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsNumber()
  @IsPositive({ message: 'proPrice must be greater than 0' })
  proPrice?: number | null;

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

