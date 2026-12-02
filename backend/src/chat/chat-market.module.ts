import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { OpenMarketModule } from '../open-market/open-market.module';
import { UploadModule } from '../upload/upload.module';
import { MarketChatToolsService } from './tools/market-chat-tools.service';

/**
 * The WhatsApp bot's market tools (quote request, «اطلب فني», «حالة طلباتي»).
 * Separate from ChatModule: OpenMarketModule → WhatsAppModule → ChatModule would
 * otherwise be a cycle. WhatsAppBotToolsService finds it with ModuleRef (strict: false).
 */
@Module({
  imports: [PrismaModule, OpenMarketModule, UploadModule],
  providers: [MarketChatToolsService],
  exports: [MarketChatToolsService],
})
export class ChatMarketModule {}
