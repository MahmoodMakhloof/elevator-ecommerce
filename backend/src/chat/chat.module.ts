import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../prisma/prisma.module';
import { PricingEngineModule } from '../pricing-engine/pricing-engine.module';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { ChatToolsService } from './tools/chat-tools.service';
import { LlmService } from './llm/llm.service';
import { OpenAiLlmService } from './llm/openai.service';
import { ChatPersistenceService } from './persistence/chat-persistence.service';
import { ChatAnalyticsService } from './analytics/chat-analytics.service';

@Module({
  imports: [ConfigModule, PrismaModule, PricingEngineModule],
  controllers: [ChatController],
  providers: [ChatService, ChatToolsService, { provide: LlmService, useClass: OpenAiLlmService }, ChatPersistenceService, ChatAnalyticsService],
  // The WhatsApp bot answers through the same assistant.
  exports: [ChatService],
})
export class ChatModule {}
