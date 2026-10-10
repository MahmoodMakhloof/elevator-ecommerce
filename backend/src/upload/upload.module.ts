import { Module } from '@nestjs/common';
import { UploadService } from './upload.service';
import { UploadController } from './upload.controller';
import { FilesController } from './files.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { UploadedAssetService } from './uploaded-asset.service';

@Module({
  imports: [PrismaModule],
  controllers: [UploadController, FilesController],
  providers: [UploadService, UploadedAssetService],
  exports: [UploadService, UploadedAssetService],
})
export class UploadModule {}

