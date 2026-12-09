import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { PrismaModule } from '../prisma/prisma.module';
import { WalletModule } from '../wallet/wallet.module';
import { ApprovalsService } from './approvals.service';
import { DealRewardService } from './deal-reward.service';
import { OpsAdminController, OpsPublicController } from './ops.controller';
import { PilotGuard } from './pilot.guard';
import { PilotService } from './pilot.service';

/** Business gaps: pilot scope, deal-confirmation reward, approvals queue (docs/PILOT.md, DEAL_REWARD.md, APPROVALS.md). */
@Global()
@Module({
  imports: [PrismaModule, WalletModule],
  controllers: [OpsPublicController, OpsAdminController],
  providers: [PilotService, DealRewardService, ApprovalsService, { provide: APP_GUARD, useClass: PilotGuard }],
  exports: [PilotService, DealRewardService],
})
export class OpsModule {}
