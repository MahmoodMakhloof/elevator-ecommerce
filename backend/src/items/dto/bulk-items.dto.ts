import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SearchItemsDto } from './search-items.dto';

export const BULK_ACTIONS = [
  'enable',
  'disable',
  'delete',
  'recategorize',
] as const;
export type BulkAction = (typeof BULK_ACTIONS)[number];

/**
 * A bulk operation targets either an explicit list of ids or a filter.
 *
 * The filter form is what makes "select all 1,291 matching" one small request
 * instead of a payload carrying 1,291 ids.
 */
export class BulkItemsDto {
  @ApiProperty({ enum: BULK_ACTIONS })
  @IsIn(BULK_ACTIONS as unknown as string[])
  action: BulkAction;

  @ApiPropertyOptional({
    description: 'Explicit product ids. Mutually exclusive with `filter`.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(2000)
  @IsString({ each: true })
  ids?: string[];

  @ApiPropertyOptional({
    description:
      'Select every product matching this filter — the same shape GET /items/search takes.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => SearchItemsDto)
  filter?: SearchItemsDto;

  @ApiPropertyOptional({
    description: 'Target sub-category. Required for `recategorize`.',
  })
  @IsOptional()
  @IsString()
  categoryId?: string;
}
