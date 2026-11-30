import { Module } from '@nestjs/common';
import { ReviewsService } from './reviews.service';
import { ReviewsController } from './reviews.controller';
import { ReviewsPublicController } from './reviews-public.controller';
import { ReviewsAdminController } from './reviews-admin.controller';
import { ReviewRequestService } from './review-request.service';
import { PrismaModule } from '../prisma/prisma.module';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';
import { OpenMarketModule } from '../open-market/open-market.module';

@Module({
  imports: [PrismaModule, WhatsAppModule, OpenMarketModule],
  controllers: [ReviewsController, ReviewsPublicController, ReviewsAdminController],
  providers: [ReviewsService, ReviewRequestService],
})
export class ReviewsModule {}
