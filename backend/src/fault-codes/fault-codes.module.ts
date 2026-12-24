import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AdminFaultCodesController, PublicFaultCodesController } from './fault-codes.controller';
import { FaultCodesService } from './fault-codes.service';

/** Fault-code library (growth item 3): reviewed codes per control/inverter model. */
@Module({
  imports: [PrismaModule],
  controllers: [PublicFaultCodesController, AdminFaultCodesController],
  providers: [FaultCodesService],
  // The assistant answers a fault code from this library only.
  exports: [FaultCodesService],
})
export class FaultCodesModule {}
