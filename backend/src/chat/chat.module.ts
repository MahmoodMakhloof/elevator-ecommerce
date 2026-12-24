import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../prisma/prisma.module';
import { PricingEngineModule } from '../pricing-engine/pricing-engine.module';
import { SettingsModule } from '../settings/settings.module';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { ChatToolsService } from './tools/chat-tools.service';
import { LlmService } from './llm/llm.service';
import { OpenAiLlmService } from './llm/openai.service';
import { ChatPersistenceService } from './persistence/chat-persistence.service';
import { ChatAnalyticsService } from './analytics/chat-analytics.service';
import { CompanyCardService } from './knowledge/company-card.service';
import { ConversationSummarizer } from './memory/conversation-summarizer';
import { AccountToolsService } from './agent/account-tools.service';
import { ClientItemsModule } from '../client-items/client-items.module';
import { FaultCodesModule } from '../fault-codes/fault-codes.module';
import { AssistantNotesService } from './learning/assistant-notes.service';
import { AssistantNotesController } from './learning/assistant-notes.controller';
import { UserThrottleGuard, userThrottleStorageProvider } from '../common/throttle/user-throttle.guard';

@Module({
  // SettingsModule provides SettingsFacadeService and PaymentOptionsService.
  // ClientItemsModule: the storefront's typo-tolerant search (CatalogSearchService) for search_parts.
  imports: [ConfigModule, PrismaModule, PricingEngineModule, SettingsModule, ClientItemsModule, FaultCodesModule],
  controllers: [ChatController, AssistantNotesController],
  providers: [
    ChatService,
    ChatToolsService,
    AssistantNotesService,
    { provide: LlmService, useClass: OpenAiLlmService },
    ChatPersistenceService,
    ChatAnalyticsService,
    CompanyCardService,
    ConversationSummarizer,
    // «مساعد مونترا» acting as the signed-in user; feature services are resolved
    // lazily (ModuleRef, strict: false), so no feature module is imported here.
    AccountToolsService,
    UserThrottleGuard,
    userThrottleStorageProvider,
  ],
  // The WhatsApp bot answers through the same assistant and folds its own history.
  exports: [ChatService, ConversationSummarizer, AssistantNotesService, AccountToolsService],
})
export class ChatModule {}
