import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { Allow, ArrayMaxSize, IsArray, IsDateString, IsIn, IsObject, IsOptional, IsString, Length, MaxLength, ValidateNested } from 'class-validator';
import { CLIENT_SURFACES, MAX_BATCH } from '../event-catalogue';

/** One event of a batch. Name and props are checked against the catalogue in the service. */
export class AnalyticsEventInputDto {
  @ApiProperty({ example: 'screen_view' })
  @IsString()
  @MaxLength(64)
  name!: string;

  @ApiPropertyOptional({ description: 'ISO date or epoch ms; defaults to the receive time', example: '2026-12-03T10:00:00.000Z' })
  @IsOptional()
  @Allow()
  occurredAt?: string | number;

  @ApiPropertyOptional({ description: 'Catalogue-declared props only; others are dropped', example: { screen: '/request/:id' } })
  @IsOptional()
  @IsObject()
  props?: Record<string, unknown>;
}

export class IngestAnalyticsDto {
  @ApiProperty({ enum: CLIENT_SURFACES })
  @IsIn(CLIENT_SURFACES as unknown as string[])
  surface!: string;

  @ApiPropertyOptional({ description: 'Random per-install / per-browser id', example: 'a1b2c3d4e5f6a7b8' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  anonymousId?: string;

  @ApiPropertyOptional({ example: 'EG' })
  @IsOptional()
  @IsString()
  @Length(2, 2)
  countryCode?: string;

  @ApiProperty({ type: [AnalyticsEventInputDto] })
  @IsArray()
  @ArrayMaxSize(MAX_BATCH)
  @ValidateNested({ each: true })
  @Type(() => AnalyticsEventInputDto)
  events!: AnalyticsEventInputDto[];
}

export class MetricsQueryDto {
  @ApiPropertyOptional({ description: '1 = also what came before the counting start (POST /admin/metrics/restart)' })
  @IsOptional()
  @IsIn(['0', '1'])
  all?: string;

  @ApiPropertyOptional({ example: '2026-09-01' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ example: '2026-11-30' })
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional({ example: 'EG' })
  @IsOptional()
  @IsString()
  @Length(2, 2)
  countryCode?: string;
}
