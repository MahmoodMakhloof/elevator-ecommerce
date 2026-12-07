import { Controller, Get, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { TrustProfileService } from './trust-profile.service';

/** The privacy-safe trust profile (docs/TRUST_PROFILE.md). No contact data, ever. */
@ApiTags('trust')
@Controller('trust')
export class TrustController {
  constructor(private readonly trust: TrustProfileService) {}

  /** What other people see about me (signed in; trader portal and apps). Declared before `:userId`. */
  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'My own trust profile, exactly as the public sees it' })
  me(@CurrentUser('id') userId: string) {
    return this.trust.publicProfile(userId);
  }

  @Get('provider/:providerId')
  @Public()
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({ summary: 'Public trust profile of a directory provider (by provider profile id)' })
  provider(@Param('providerId', ParseUUIDPipe) providerId: string) {
    return this.trust.publicProfileByProvider(providerId);
  }

  @Get('trader/:traderId')
  @Public()
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({ summary: 'Public trust profile of an open-market trader (by trader id; store-only suppliers stay anonymous: 404)' })
  trader(@Param('traderId', ParseUUIDPipe) traderId: string) {
    return this.trust.publicProfileByTrader(traderId);
  }

  @Get(':userId')
  @Public()
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({ summary: 'Public trust profile: ratings per market, verifications, confirmed deals, upheld reports (count). Store-only suppliers stay anonymous (404); customers are never named' })
  profile(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.trust.publicProfileForUser(userId);
  }
}

@ApiTags('admin')
@Controller('admin/trust')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class AdminTrustController {
  constructor(private readonly trust: TrustProfileService) {}

  @Get(':userId')
  @ApiOperation({ summary: 'Full trust profile: report details, moderation state, not-counted reviews, buyer-side history' })
  profile(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.trust.adminProfile(userId);
  }
}
