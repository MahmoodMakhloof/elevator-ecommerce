import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { OpenMarketModule } from '../open-market/open-market.module';
import { VerificationService } from './verification.service';
import { VerificationAdminController, VerificationController } from './verification.controller';

/** Verified technicians and installation companies (shown to traders as a badge). */
@Module({
  imports: [PrismaModule, NotificationsModule, OpenMarketModule],
  controllers: [VerificationController, VerificationAdminController],
  providers: [VerificationService],
})
export class VerificationModule {}
