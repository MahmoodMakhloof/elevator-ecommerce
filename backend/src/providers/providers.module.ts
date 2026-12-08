import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { GeoModule } from '../geo/geo.module';
import { WalletModule } from '../wallet/wallet.module';
import { UploadModule } from '../upload/upload.module';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';
import { UserThrottleGuard, userThrottleStorageProvider } from '../common/throttle/user-throttle.guard';
import { ServiceJobsController } from '../service-jobs/service-jobs.controller';
import { ServiceJobsDispatcher } from '../service-jobs/service-jobs.dispatcher';
import { ServiceJobsScheduler } from '../service-jobs/service-jobs.scheduler';
import { ServiceJobsService } from '../service-jobs/service-jobs.service';
import { ServiceContractsService } from '../service-jobs/service-contracts.service';
import { ServiceContractsScheduler } from '../service-jobs/service-contracts.scheduler';
import { ServiceDealsService } from '../service-jobs/service-deals.service';
import {
  ProviderContractsController,
  ServiceContractsAdminController,
  ServiceContractsCustomerController,
} from '../service-jobs/service-contracts.controller';
import {
  ProviderSelfController,
  ProviderSubscriptionsAdminController,
  ProvidersAdminController,
  ProvidersCustomerController,
  ProvidersPublicController,
  ServiceCategoriesPublicController,
  ServiceReportsController,
} from './providers.controller';
import { ServiceCategoriesService } from './service-categories';
import { ProviderWorksService } from './provider-works';
import { ProviderSubscriptionsService } from './provider-subscriptions.service';
import { ProvidersAdminService } from './providers-admin.service';
import { ProvidersService } from './providers.service';
import { ServiceReportsService } from './service-reports.service';

/**
 * Services (PROVIDERS): the directory of verified technicians/companies, their
 * profiles and dashboard, «اطلب فني» jobs (service-jobs/), subscriptions,
 * reports and admin. Push: in-app notifications mirrored by the open-market
 * NotificationPushService (data.screen: provider-job, service-job, rate-provider,
 * provider-subscription). See docs/SERVICES.md.
 */
@Module({
  imports: [PrismaModule, NotificationsModule, GeoModule, WalletModule, UploadModule, WhatsAppModule],
  controllers: [
    ServiceCategoriesPublicController,
    ProvidersPublicController,
    ProvidersCustomerController,
    ProviderSelfController,
    ServiceJobsController,
    ServiceReportsController,
    ProvidersAdminController,
    ProviderSubscriptionsAdminController,
    ServiceContractsCustomerController,
    ProviderContractsController,
    ServiceContractsAdminController,
  ],
  providers: [
    ServiceCategoriesService,
    ProviderWorksService,
    ProvidersService,
    ProvidersAdminService,
    ProviderSubscriptionsService,
    ServiceReportsService,
    ServiceJobsService,
    ServiceJobsDispatcher,
    ServiceJobsScheduler,
    ServiceContractsService,
    ServiceContractsScheduler,
    ServiceDealsService,
    UserThrottleGuard,
    userThrottleStorageProvider,
  ],
  // ServiceJobsService.createJob(userId, dto) is the stable entry for other modules (e.g. the WhatsApp bot).
  exports: [ProvidersService, ServiceCategoriesService, ServiceJobsService, ProviderWorksService],
})
export class ProvidersModule {}
