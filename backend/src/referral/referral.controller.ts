import { Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ReferralMeQueryDto, ReferralReportQueryDto } from './dto/referral.dto';
import { ReferralService } from './referral.service';

/** Any signed-in user: my code, my invites, what I earned. */
@ApiTags('Referral')
@Controller('referral')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ReferralController {
  constructor(private readonly referral: ReferralService) {}

  @Get('me')
  @ApiOperation({ summary: 'My invite code, share links, invited friends and rewards' })
  me(@CurrentUser('id') userId: string, @Query() q: ReferralMeQueryDto) {
    return this.referral.me(userId, q.locale ?? 'ar');
  }
}

@ApiTags('admin/referral')
@Controller('admin/referral')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class AdminReferralController {
  constructor(private readonly referral: ReferralService) {}

  @Get('report')
  @ApiOperation({ summary: 'Invites, qualified, rewards paid, top inviters' })
  report(@Query() q: ReferralReportQueryDto) {
    return this.referral.adminReport(q);
  }

  @Get('flagged')
  @ApiOperation({ summary: 'Sign-ups held for review (same device, self-referral)' })
  flagged(@Query() q: ReferralReportQueryDto) {
    return this.referral.flaggedQueue(q.countryCode);
  }

  @Post(':id/approve')
  @ApiOperation({ summary: 'Clear a held invite; pays at once if the friend already made a request' })
  approve(@Param('id') id: string, @CurrentUser('id') adminId: string) {
    return this.referral.approve(id, adminId);
  }

  @Post(':id/reject')
  @ApiOperation({ summary: 'Reject an invite: it never earns a reward' })
  reject(@Param('id') id: string, @CurrentUser('id') adminId: string) {
    return this.referral.reject(id, adminId);
  }
}
