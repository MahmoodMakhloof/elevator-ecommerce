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

@Module({
  // SettingsModule provides SettingsFacadeService and PaymentOptionsService.
  imports: [ConfigModule, PrismaModule, PricingEngineModule, SettingsModule],
  controllers: [ChatController],
  providers: [ChatService, ChatToolsService, { provide: LlmService, useClass: OpenAiLlmService }, ChatPersistenceService, ChatAnalyticsService, CompanyCardService],
  // The WhatsApp bot answers through the same assistant.
  exports: [ChatService],
})
export class ChatModule {}
