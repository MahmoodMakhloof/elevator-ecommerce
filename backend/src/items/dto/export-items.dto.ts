import { IsOptional, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { SearchItemsDto } from './search-items.dto';

/**
 * Export takes the same filter as the table, plus an optional explicit
 * selection.
 *
 * `ids` lives here rather than on SearchItemsDto because the global pipe runs
 * with `forbidNonWhitelisted` — an undeclared query param is a 400, and the
 * search endpoint has no business accepting an id list.
 */
export class ExportItemsDto extends SearchItemsDto {
  @ApiPropertyOptional({
    description:
      'Comma-separated product ids. When present, exports exactly these and ignores the filter.',
  })
  @IsOptional()
  @IsString()
  ids?: string;
}
