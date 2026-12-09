import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional } from 'class-validator';

export const REPORT_PERIODS = ['current', 'previous'] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number];

/** GET /trader/market/stats?period=current|previous (no period = the old numbers only). */
export class TraderStatsQueryDto {
  @ApiPropertyOptional({ enum: REPORT_PERIODS })
  @IsOptional()
  @IsIn(REPORT_PERIODS as unknown as string[])
  period?: ReportPeriod;
}

/** PUT /trader/market/monthly-report */
export class MonthlyReportPrefDto {
  @ApiProperty({ description: 'Receive the monthly performance summary message' })
  @IsBoolean()
  enabled!: boolean;
}
