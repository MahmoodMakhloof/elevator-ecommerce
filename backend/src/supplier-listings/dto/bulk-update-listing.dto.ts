import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNumber, IsOptional, Min } from 'class-validator';

export class BulkUpdateListingDto {
  @ApiProperty({ example: 'item-uuid-here' })
  @IsString()
  itemId: string;

  @ApiProperty({ example: 'Item Name' })
  @IsString()
  itemName: string;

  @ApiProperty({ example: 1000 })
  @IsNumber()
  @Min(0)
  minPrice: number;

  @ApiProperty({ example: 1500 })
  @IsNumber()
  @Min(0)
  maxPrice: number;

  @ApiProperty({ example: 50 })
  @IsNumber()
  @Min(0)
  stock: number;
}

