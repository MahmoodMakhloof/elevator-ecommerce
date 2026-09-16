import { Module } from '@nestjs/common';
import { TradersService } from './traders.service';
import { TradersController } from './traders.controller';
import { TradersProjectsController } from './traders-projects.controller';
import { TradersProjectsService } from './traders-projects.service';
import { PrismaModule } from '../prisma/prisma.module';
import { PaymentsModule } from '../payments/payments.module';
import { SectionsModule } from '../sections/sections.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [PrismaModule, PaymentsModule, SectionsModule, NotificationsModule],
  controllers: [TradersController, TradersProjectsController],
  providers: [TradersService, TradersProjectsService],
  exports: [TradersService],
})
export class TradersModule {}

