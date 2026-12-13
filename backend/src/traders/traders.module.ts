import { Module } from '@nestjs/common';
import { TradersService } from './traders.service';
import { TraderAccountsService } from './trader-accounts.service';
import { FoundingPartnersService } from './founding-partners.service';
import { FoundingPartnersController } from './founding-partners.controller';
import { TradersController } from './traders.controller';
import { TradersProjectsController } from './traders-projects.controller';
import { PublicTraderController } from './public-trader.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { PaymentsModule } from '../payments/payments.module';
import { SectionsModule } from '../sections/sections.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { OpenMarketModule } from '../open-market/open-market.module';

@Module({
  imports: [PrismaModule, PaymentsModule, SectionsModule, NotificationsModule, OpenMarketModule],
  controllers: [TradersController, TradersProjectsController, PublicTraderController, FoundingPartnersController],
  providers: [TradersService, TraderAccountsService, FoundingPartnersService],
  exports: [TradersService, TraderAccountsService, FoundingPartnersService],
})
export class TradersModule {}

