import { Module } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { SettingsService } from './settings.service';
import { SettingsController } from './settings.controller';
import { PlatformPaymentDetailsController } from './platform-payment-details.controller';

@Module({
  controllers: [SettingsController, PlatformPaymentDetailsController],
  providers: [PrismaService, SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
