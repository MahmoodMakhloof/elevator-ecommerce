import { Module } from '@nestjs/common';
import { ActivityLogsModule } from '../activity-logs/activity-logs.module';
import { CategoriesModule } from '../categories/categories.module';
import { PrismaModule } from '../prisma/prisma.module';
import { UploadModule } from '../upload/upload.module';
import { ImageStudioController } from './image-studio.controller';
import { ImageStudioService } from './image-studio.service';

@Module({
  imports: [PrismaModule, ActivityLogsModule, CategoriesModule, UploadModule],
  controllers: [ImageStudioController],
  providers: [ImageStudioService],
})
export class ImageStudioModule {}
