import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { MarketFilesService } from '../open-market/market-files.service';
import { PushService } from '../open-market/push.service';
import { StorageModule } from '../storage/storage.module';
import { WalletModule } from '../wallet/wallet.module';
import { PlatformChargesModule } from '../platform-charges/platform-charges.module';
import { userThrottleStorageProvider } from '../common/throttle/user-throttle.guard';
import { MarketChatBus } from './market-chat.bus';
import { MarketChatGateway } from './market-chat.gateway';
import { MarketChatService } from './market-chat.service';
import { MarketChatAdminController, MarketChatController } from './market-chat.controller';
import { MarketInvoiceController, MarketPaymentsAdminController } from './market-invoice.controller';
import { MarketInvoiceService } from './market-invoice.service';
import { MarketInvoiceScheduler } from './market-invoice.scheduler';

/**
 * The managed market's real-time chat (docs/OPEN_MARKET.md). `backend/src/chat` is the AI chatbot: unrelated.
 * MarketFilesService / PushService are provided here as well (stateless; they only need Prisma / storage).
 */
@Module({
  imports: [PrismaModule, NotificationsModule, StorageModule, WalletModule, PlatformChargesModule],
  controllers: [MarketChatController, MarketChatAdminController, MarketInvoiceController, MarketPaymentsAdminController],
  providers: [MarketChatBus, MarketChatService, MarketInvoiceService, MarketInvoiceScheduler, MarketChatGateway, MarketFilesService, PushService, userThrottleStorageProvider],
  exports: [MarketChatService, MarketInvoiceService, MarketChatBus],
})
export class MarketChatModule {}
