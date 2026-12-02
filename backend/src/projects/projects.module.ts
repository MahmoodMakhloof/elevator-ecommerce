import { Module } from '@nestjs/common';
import { ProjectsService } from './projects.service';
import { ProjectsController } from './projects.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { BomPatternsService } from './bom-patterns.service';
import { BomPatternsController } from './bom-patterns.controller';
import { BomResolverService } from './bom/bom-resolver.service';
import { BomToolController } from './bom-tool/bom-tool.controller';
import { BomToolService } from './bom-tool/bom-tool.service';
import { SettingsModule } from '../settings/settings.module';
import { PricingEngineModule } from '../pricing-engine/pricing-engine.module';
import { TendersModule } from '../tenders/tenders.module';

@Module({
  imports: [
    PrismaModule,
    SettingsModule,
    PricingEngineModule,
    // TenderFilesService: the BOM sheet attached by «convert to tender».
    TendersModule,
  ],
  // BomToolController first: its static `projects/bom/*` routes must win over `projects/:id`.
  controllers: [BomToolController, ProjectsController, BomPatternsController],
  providers: [
    ProjectsService,
    BomPatternsService,
    BomResolverService,
    BomToolService,
  ],
  exports: [
    ProjectsService,
    BomPatternsService,
    BomResolverService,
    BomToolService,
  ],
})
export class ProjectsModule {}


