import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../prisma/prisma.module';
import { PricingEngineModule } from '../pricing-engine/pricing-engine.module';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { ChatToolsService } from './tools/chat-tools.service';
import { LlmService } from './llm/llm.service';
import { GeminiService } from './llm/gemini.service';
import { ChatPersistenceService } from './persistence/chat-persistence.service';
import { ChatAnalyticsService } from './analytics/chat-analytics.service';

@Module({
  imports: [ConfigModule, PrismaModule, PricingEngineModule],
  controllers: [ChatController],
  providers: [ChatService, ChatToolsService, { provide: LlmService, useClass: GeminiService }, ChatPersistenceService, ChatAnalyticsService],
})
export class ChatModule {}
