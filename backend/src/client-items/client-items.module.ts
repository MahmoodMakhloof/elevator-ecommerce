import { Module } from '@nestjs/common';
import { ClientItemsService } from './client-items.service';
import { ClientItemsController } from './client-items.controller';
import { CatalogSearchService } from './catalog-search.service';
import { CatalogRankingService } from './catalog-ranking.service';
import { ShelfFacetsService } from './shelf-facets.service';
import { PrismaModule } from '../prisma/prisma.module';
import { PricingEngineModule } from '../pricing-engine/pricing-engine.module';

@Module({
  imports: [PrismaModule, PricingEngineModule],
  controllers: [ClientItemsController],
  providers: [ClientItemsService, CatalogSearchService, CatalogRankingService, ShelfFacetsService],
  exports: [ClientItemsService, CatalogSearchService],
})
export class ClientItemsModule {}

