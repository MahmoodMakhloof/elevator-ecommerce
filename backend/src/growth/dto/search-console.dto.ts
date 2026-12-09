import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, Max, Min } from 'class-validator';

export class SearchConsoleQueryDto {
  @ApiPropertyOptional({ example: '2026-11-10' }) @IsOptional() @IsDateString() from?: string;
  @ApiPropertyOptional({ example: '2026-12-09' }) @IsOptional() @IsDateString() to?: string;
}

export class SearchConsoleSyncDto {
  @ApiPropertyOptional({ example: 30, description: 'How many final days to pull (1–90)' })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(90) days?: number;
}
