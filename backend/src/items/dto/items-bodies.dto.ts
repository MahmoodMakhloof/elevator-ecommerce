import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

/** PATCH /items/:id/min-stock */
export class UpdateMinStockDto {
  @ApiProperty({ example: 10, minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(10_000_000)
  minStock!: number;
}

/** Text fields of the multipart POST /items/import (the file itself is `file`). */
export class ImportItemsBodyDto {
  @ApiPropertyOptional({ enum: ['true', 'false'], description: 'true = preview only, write nothing' })
  @IsOptional()
  @IsIn(['true', 'false'])
  dryRun?: 'true' | 'false';
}
