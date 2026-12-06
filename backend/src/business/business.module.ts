import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { PrismaModule } from '../prisma/prisma.module';
import { CommissionsModule } from '../commissions/commissions.module';
import { BusinessAdminController, BusinessController, BusinessInvitationsController } from './business.controller';
import { BusinessGuard } from './business.guard';
import { BusinessInboxService } from './business-inbox.service';
import { BusinessTeamService } from './business-team.service';
import { MemberActionAuditService } from './member-action-audit';
import { MemberActionAuditInterceptor } from './member-action-audit.interceptor';

@Module({
  imports: [PrismaModule, CommissionsModule],
  controllers: [BusinessController, BusinessInvitationsController, BusinessAdminController],
  providers: [
    BusinessGuard,
    BusinessInboxService,
    BusinessTeamService,
    MemberActionAuditService,
    // Global: records every successful non-GET a team member makes through @MemberAccess.
    { provide: APP_INTERCEPTOR, useClass: MemberActionAuditInterceptor },
  ],
  exports: [BusinessTeamService, BusinessGuard],
})
export class BusinessModule {}
