import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { GeoService } from './geo.service';
import { GeoAdminController, GeoController } from './geo.controller';

/** Countries and regions, used by sign-in, the open market and verification. */
@Global()
@Module({
  imports: [PrismaModule],
  controllers: [GeoController, GeoAdminController],
  providers: [GeoService],
  exports: [GeoService],
})
export class GeoModule {}
