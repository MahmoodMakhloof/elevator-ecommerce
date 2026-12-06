import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { UserThrottle, UserThrottleGuard } from '../common/throttle/user-throttle.guard';
import { HomeService } from './home.service';

/** Per user (carrier NAT), like the market reads: a home is opened often. */
const HOME_THROTTLE = { limit: 120, ttl: 60_000, name: 'home-read' };

/**
 * Role home summaries for the customer app (docs/API_V2.md). Any signed-in
 * customer may call either; the data is always the caller's own.
 */
@ApiTags('home')
@Controller('home')
@SkipThrottle()
@UseGuards(JwtAuthGuard, RolesGuard, UserThrottleGuard)
@UserThrottle(HOME_THROTTLE)
@Roles('CUSTOMER')
@ApiBearerAuth()
export class HomeController {
  constructor(private readonly home: HomeService) {}

  @Get('technician')
  @ApiOperation({ summary: 'Technician home: my requests waiting for me (+ offer counts) and nearby service jobs' })
  technician(@CurrentUser('id') userId: string) {
    return this.home.technician(userId);
  }

  @Get('company')
  @ApiOperation({ summary: 'Company home: KPIs, multi-line request progress, the open tender' })
  company(@CurrentUser('id') userId: string) {
    return this.home.company(userId);
  }
}
