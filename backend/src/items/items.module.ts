import { Module } from '@nestjs/common';
import { ItemsService } from './items.service';
import { ItemsAdminService } from './items-admin.service';
import { ItemsController } from './items.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { ActivityLogsModule } from '../activity-logs/activity-logs.module';

@Module({
  imports: [PrismaModule, ActivityLogsModule],
  controllers: [ItemsController],
  providers: [ItemsService, ItemsAdminService],
  exports: [ItemsService, ItemsAdminService],
})
export class ItemsModule {}

