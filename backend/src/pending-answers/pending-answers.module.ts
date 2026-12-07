import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { PendingAnswersController } from './pending-answers.controller';
import { PendingAnswersService } from './pending-answers.service';

@Module({
  imports: [PrismaModule],
  controllers: [PendingAnswersController],
  providers: [PendingAnswersService],
})
export class PendingAnswersModule {}
