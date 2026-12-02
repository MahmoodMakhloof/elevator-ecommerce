import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CommissionsModule } from '../commissions/commissions.module';
import { BusinessAdminController, BusinessController, BusinessInvitationsController } from './business.controller';
import { BusinessGuard } from './business.guard';
import { BusinessInboxService } from './business-inbox.service';
import { BusinessTeamService } from './business-team.service';

@Module({
  imports: [PrismaModule, CommissionsModule],
  controllers: [BusinessController, BusinessInvitationsController, BusinessAdminController],
  providers: [BusinessGuard, BusinessInboxService, BusinessTeamService],
  exports: [BusinessTeamService, BusinessGuard],
})
export class BusinessModule {}
