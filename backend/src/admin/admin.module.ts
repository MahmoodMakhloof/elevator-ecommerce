import { Module } from '@nestjs/common';
import { AdminService } from './admin.service';
import { AdminController } from './admin.controller';
import { AdminProjectsController } from './admin-projects.controller';
import { AdminProjectsService } from './admin-projects.service';
import { AdminListingsController } from './admin-listings.controller';
import { AdminListingsService } from './admin-listings.service';
import { AdminCustomersController } from './admin-customers.controller';
import { AdminCustomersService } from './admin-customers.service';
import { OperationsAnalyticsService } from './operations-analytics.service';
import { AdminProjectQuotesController } from './admin-project-quotes.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { PaymentsModule } from '../payments/payments.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ProjectsModule } from '../projects/projects.module';

@Module({
  imports: [PrismaModule, PaymentsModule, NotificationsModule, ProjectsModule],
  controllers: [
    AdminController,
    AdminProjectsController,
    AdminListingsController,
    AdminCustomersController,
    AdminProjectQuotesController,
  ],
  providers: [
    AdminService,
    AdminProjectsService,
    AdminListingsService,
    AdminCustomersService,
    OperationsAnalyticsService,
  ],
})
export class AdminModule {}
