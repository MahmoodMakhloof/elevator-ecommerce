import { Module } from '@nestjs/common';
import { UserThrottleGuard, userThrottleStorageProvider } from '../common/throttle/user-throttle.guard';
import { HomeController } from './home.controller';
import { HomeService } from './home.service';

/** Role home summaries (docs/API_V2.md). PrismaService comes from its global module. */
@Module({
  controllers: [HomeController],
  providers: [HomeService, UserThrottleGuard, userThrottleStorageProvider],
})
export class HomeModule {}
