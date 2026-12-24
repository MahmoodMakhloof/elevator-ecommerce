import { Body, Controller, Get, Headers, HttpCode, HttpStatus, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../common/guards/optional-jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { ANALYTICS_EVENT_NAMES, EVENT_CATALOGUE } from './event-catalogue';
import { FUNNELS } from './analytics-metrics';
import { AnalyticsService } from './analytics.service';
import { AnalyticsDashboardService } from './analytics-dashboard.service';
import { IngestAnalyticsDto, MetricsQueryDto } from './dto/analytics.dto';

/** Batches are ≤ 50 events; an app flushes every ~15 s at most, so 60/min per IP is ample. */
const INGEST_LIMIT = {
  default: {
    limit: parseInt(process.env.ANALYTICS_RATE_LIMIT || '60', 10),
    ttl: parseInt(process.env.ANALYTICS_RATE_LIMIT_TTL_MS || '60000', 10),
  },
};

@ApiTags('analytics')
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Post('events')
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Throttle(INGEST_LIMIT)
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Batch of usage events from an app / web surface (auth optional; catalogue-validated)' })
  ingest(@Body() dto: IngestAnalyticsDto, @CurrentUser('id') userId?: string, @Headers('user-agent') userAgent?: string) {
    return this.analytics.ingest(dto, userId ?? null, new Date(), userAgent);
  }
}

@ApiTags('admin-metrics')
@ApiBearerAuth()
@Controller('admin/metrics')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminMetricsController {
  constructor(private readonly dashboard: AnalyticsDashboardService) {}

  @Get()
  @ApiOperation({ summary: '«المؤشرات»: north-star (confirmed deals / week), funnels per market, active users by surface' })
  overview(@Query() q: MetricsQueryDto) {
    return this.dashboard.overview(q);
  }

  @Post('restart')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Start counting from now: earlier activity stays recorded and is shown only on request' })
  restart(@CurrentUser('id') adminId: string) {
    return this.dashboard.restart(adminId);
  }

  @Get('catalogue')
  @ApiOperation({ summary: 'The event catalogue (names, labels, sources, props) and funnel definitions' })
  catalogue() {
    return {
      events: ANALYTICS_EVENT_NAMES.map((name) => ({ name, label: EVENT_CATALOGUE[name].label, sources: EVENT_CATALOGUE[name].sources, props: EVENT_CATALOGUE[name].props })),
      funnels: FUNNELS,
    };
  }
}
