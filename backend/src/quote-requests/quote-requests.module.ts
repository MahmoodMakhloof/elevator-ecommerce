import { Module } from '@nestjs/common';
import { QuoteRequestsController } from './quote-requests.controller';
import { QuoteToMarketService } from './quote-to-market.service';
import { OpenMarketModule } from '../open-market/open-market.module';

@Module({
  imports: [OpenMarketModule],
  controllers: [QuoteRequestsController],
  providers: [QuoteToMarketService],
})
export class QuoteRequestsModule {}
