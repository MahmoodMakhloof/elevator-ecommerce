import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AdminMetricsController, AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';
import { AnalyticsDashboardService } from './analytics-dashboard.service';

/**
 * Usage analytics + «المؤشرات» (docs/ANALYTICS.md). Domain modules do not
 * import this module: they call the stateless `track()` helper (./track),
 * whose sink AnalyticsService registers at startup.
 */
@Module({
  imports: [PrismaModule],
  controllers: [AnalyticsController, AdminMetricsController],
  providers: [AnalyticsService, AnalyticsDashboardService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
