import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsArray, ValidateNested, IsOptional, IsInt, IsPositive, Max, ArrayMinSize, ArrayMaxSize } from 'class-validator';
import { Type } from 'class-transformer';

export class ShippingItemDto {
  @ApiProperty({ example: 'item-uuid' })
  @IsString()
  itemId: string;

  @ApiProperty({ example: 2 })
  @IsInt()
  @IsPositive()
  @Max(10000)
  quantity: number;
}

export class CalculateShippingCostDto {
  @ApiProperty({ type: [ShippingItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ShippingItemDto)
  items: ShippingItemDto[];

  @ApiProperty({ example: 'section-uuid' })
  @IsString()
  destinationSectionId: string;

  @ApiProperty({ example: 'section-uuid', required: false })
  @IsOptional()
  @IsString()
  sourceSectionId?: string;
}
