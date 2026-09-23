import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNumber, IsOptional, IsPositive, Min } from 'class-validator';

export class BulkUpdateListingDto {
  @ApiProperty({ example: 'item-uuid-here' })
  @IsString()
  itemId: string;

  @ApiProperty({ example: 'Item Name' })
  @IsString()
  itemName: string;

  @ApiProperty({ example: 1000 })
  @IsNumber()
  @IsPositive({ message: 'supplierPrice must be greater than 0' })
  supplierPrice: number;

  @ApiProperty({ example: 50 })
  @IsNumber()
  @Min(0)
  stock: number;
}

