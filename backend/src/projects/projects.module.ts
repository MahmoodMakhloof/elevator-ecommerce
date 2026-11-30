import { Module } from '@nestjs/common';
import { ProjectsService } from './projects.service';
import { ProjectsController } from './projects.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { MatchingService } from './matching.service';
import { OffersService } from './offers.service';
import { BomPatternsService } from './bom-patterns.service';
import { BomPatternsController } from './bom-patterns.controller';
import { ProjectOrdersService } from './project-orders.service';
import { ProjectOrdersController } from './project-orders.controller';
import { ProjectQuotesService } from './project-quotes.service';
import { BomResolverService } from './bom/bom-resolver.service';
import { BomToolController } from './bom-tool/bom-tool.controller';
import { BomToolService } from './bom-tool/bom-tool.service';
import { CommissionsModule } from '../commissions/commissions.module';
import { DeliveryNotesModule } from '../delivery-notes/delivery-notes.module';
import { SettingsModule } from '../settings/settings.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PricingEngineModule } from '../pricing-engine/pricing-engine.module';
import { TendersModule } from '../tenders/tenders.module';

@Module({
  imports: [
    PrismaModule,
    CommissionsModule,
    DeliveryNotesModule,
    SettingsModule,
    NotificationsModule,
    PricingEngineModule,
    // TenderFilesService: the BOM sheet attached by «convert to tender».
    TendersModule,
  ],
  // BomToolController first: its static `projects/bom/*` routes must win over `projects/:id`.
  controllers: [BomToolController, ProjectsController, BomPatternsController, ProjectOrdersController],
  providers: [
    ProjectsService,
    MatchingService,
    OffersService,
    BomPatternsService,
    ProjectOrdersService,
    ProjectQuotesService,
    BomResolverService,
    BomToolService,
  ],
  exports: [
    ProjectsService,
    MatchingService,
    OffersService,
    BomPatternsService,
    ProjectOrdersService,
    ProjectQuotesService,
    BomResolverService,
    BomToolService,
  ],
})
export class ProjectsModule {}


