import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { booleanish } from '../../common/boolean.util';

export const ITEM_SORT_FIELDS = [
  'name',
  'nameAr',
  'createdAt',
  'updatedAt',
  'category',
] as const;
export type ItemSortField = (typeof ITEM_SORT_FIELDS)[number];

/**
 * Query for the admin product table. Also doubles as the `filter` payload of a
 * bulk operation, so "select all N matching" sends this instead of N ids.
 */
export class SearchItemsDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 50, maximum: 200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number = 50;

  @ApiPropertyOptional({ description: 'Matches name, nameAr, or brand' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    description: 'Matches this category AND all of its descendants',
  })
  @IsOptional()
  @IsString()
  categoryId?: string;

  @ApiPropertyOptional({
    description:
      'Filter by linked brand. The literal "none" returns products with no brand — the set the backfill could not link.',
  })
  @IsOptional()
  @IsString()
  brandId?: string;

  @ApiPropertyOptional({ description: 'Omit to return both enabled and disabled' })
  @IsOptional()
  @Transform(booleanish)
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({
    description:
      'Only products attached directly to a main category — the ones the sub-category rule forbids and that need re-categorizing',
  })
  @IsOptional()
  @Transform(booleanish)
  @IsBoolean()
  orphanCategory?: boolean;

  @ApiPropertyOptional({ enum: ['studio', 'plain'], description: 'studio: has a professional picture (image-studio); plain: does not yet' })
  @IsOptional()
  @IsIn(['studio', 'plain'])
  pictures?: 'studio' | 'plain';

  @ApiPropertyOptional({ enum: ITEM_SORT_FIELDS, default: 'createdAt' })
  @IsOptional()
  @IsIn(ITEM_SORT_FIELDS as unknown as string[])
  sortBy?: ItemSortField = 'createdAt';

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'desc' })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortDir?: 'asc' | 'desc' = 'desc';
}
