import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AdminTrustController, TrustController } from './trust.controller';
import { TrustProfileService } from './trust-profile.service';

/** One trust profile per user across the open market, services, used market and tenders. */
@Module({
  imports: [PrismaModule],
  controllers: [TrustController, AdminTrustController],
  providers: [TrustProfileService],
  exports: [TrustProfileService],
})
export class TrustModule {}
