import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { WalletModule } from '../wallet/wallet.module';
import { AdminReferralController, ReferralController } from './referral.controller';
import { ReferralService } from './referral.service';

/** Growth item 4: «هات زميلك» — invite codes, sign-up binding, wallet reward after the first request. */
@Module({
  imports: [PrismaModule, WalletModule],
  controllers: [ReferralController, AdminReferralController],
  providers: [ReferralService],
  exports: [ReferralService],
})
export class ReferralModule {}
