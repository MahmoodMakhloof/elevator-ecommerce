import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

/** GET /traders (admin supplier directory). */
export class TraderListQueryDto {
  @ApiPropertyOptional({ enum: ['rating'] })
  @IsOptional()
  @IsIn(['rating'])
  sortBy?: 'rating';

  @ApiPropertyOptional({ minimum: 1, maximum: 500 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number;
}

/** GET /traders/me/analytics — look-back window in days. */
export class TraderAnalyticsQueryDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 365, default: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  days: number = 30;
}

/** POST /traders/me/sections — replaces the trader's sections (empty clears them). */
export class UpdateTraderSectionsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(500)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  sectionIds!: string[];
}

/** POST /traders/me/settlements — deprecated stub; body kept for old clients. */
export class DeprecatedSettlementDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  attachmentUrl?: string;
}
