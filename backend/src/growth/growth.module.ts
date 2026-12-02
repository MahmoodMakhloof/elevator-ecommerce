import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { PublicRequestController } from './public-request.controller';

/** Public, share-safe views used by growth features (request share links). */
@Module({
  imports: [PrismaModule],
  controllers: [PublicRequestController],
})
export class GrowthModule {}
