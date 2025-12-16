import { Module } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { UploadModule } from 'src/upload/upload.module';

// Services CMS
import { ServicesService } from './services/services.service';
import { ServicesController } from './services/services.controller';

// Lift Types CMS
import { LiftTypesService } from './lift-types/lift-types.service';
import { LiftTypesController } from './lift-types/lift-types.controller';

// Portfolio CMS
import { PortfolioService } from './portfolio/portfolio.service';
import { PortfolioController } from './portfolio/portfolio.controller';

// Blog CMS
import { BlogService } from './blog/blog.service';
import { BlogController } from './blog/blog.controller';

// Clients CMS
import { ClientsService } from './clients/clients.service';
import { ClientsController } from './clients/clients.controller';

// Settings CMS
import { SettingsService } from './settings/settings.service';
import { SettingsController } from './settings/settings.controller';

@Module({
  imports: [UploadModule],
  controllers: [
    ServicesController,
    LiftTypesController,
    PortfolioController,
    BlogController,
    ClientsController,
    SettingsController,
  ],
  providers: [
    PrismaService,
    ServicesService,
    LiftTypesService,
    PortfolioService,
    BlogService,
    ClientsService,
    SettingsService,
  ],
  exports: [
    ServicesService,
    LiftTypesService,
    PortfolioService,
    BlogService,
    ClientsService,
    SettingsService,
  ],
})
export class CmsModule {}
