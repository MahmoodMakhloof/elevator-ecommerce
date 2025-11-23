import { Module } from '@nestjs/common';
import { ProjectsService } from './projects.service';
import { ProjectsController } from './projects.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { MatchingService } from './matching.service';
import { OffersService } from './offers.service';
import { BomPatternsService } from './bom-patterns.service';
import { BomPatternsController } from './bom-patterns.controller';

@Module({
  imports: [PrismaModule],
  controllers: [ProjectsController, BomPatternsController],
  providers: [ProjectsService, MatchingService, OffersService, BomPatternsService],
  exports: [ProjectsService, MatchingService, OffersService, BomPatternsService],
})
export class ProjectsModule {}


