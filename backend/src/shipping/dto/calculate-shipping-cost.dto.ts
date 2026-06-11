import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsArray, ValidateNested, IsOptional, IsInt, IsPositive } from 'class-validator';
import { Type } from 'class-transformer';

export class ShippingItemDto {
  @ApiProperty({ example: 'item-uuid' })
  @IsString()
  itemId: string;

  @ApiProperty({ example: 2 })
  @IsInt()
  @IsPositive()
  quantity: number;
}

export class CalculateShippingCostDto {
  @ApiProperty({ type: [ShippingItemDto] })
  @IsArray()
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
