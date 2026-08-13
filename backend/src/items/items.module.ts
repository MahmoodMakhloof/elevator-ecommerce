import { Module } from '@nestjs/common';
import { ItemsService } from './items.service';
import { ItemsAdminService } from './items-admin.service';
import { CatalogIoService } from './catalog-io.service';
import { ItemsController } from './items.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { ActivityLogsModule } from '../activity-logs/activity-logs.module';

@Module({
  imports: [PrismaModule, ActivityLogsModule],
  controllers: [ItemsController],
  providers: [ItemsService, ItemsAdminService, CatalogIoService],
  exports: [ItemsService, ItemsAdminService, CatalogIoService],
})
export class ItemsModule {}

