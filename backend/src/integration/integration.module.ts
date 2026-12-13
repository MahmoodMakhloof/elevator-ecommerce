import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { OpenMarketModule } from '../open-market/open-market.module';
import { ClientItemsModule } from '../client-items/client-items.module';
import { ActivityLogsModule } from '../activity-logs/activity-logs.module';
import { userThrottleStorageProvider } from '../common/throttle/user-throttle.guard';
import { IntegrationCoreModule } from './integration-core.module';
import { IntegrationController } from './integration.controller';
import { IntegrationAdminController } from './integration-admin.controller';
import { LinkedAppsController } from './linked-apps.controller';
import { IntegrationAuthGuard } from './integration-auth.guard';
import { IntegrationAuditService } from './integration-audit.service';
import { IntegrationClientsService } from './integration-clients.service';
import { AccountLinkService } from './account-link.service';
import { CatalogMatchService } from './catalog-match.service';
import { RfqDraftsService } from './rfq-drafts.service';

/** Stage 3a: the marketplace side of the Montra ERP federation (docs/INTEGRATION_API.md). */
@Module({
  imports: [PrismaModule, AuthModule, NotificationsModule, OpenMarketModule, ClientItemsModule, ActivityLogsModule, IntegrationCoreModule],
  controllers: [IntegrationController, IntegrationAdminController, LinkedAppsController],
  providers: [
    IntegrationAuthGuard,
    IntegrationAuditService,
    IntegrationClientsService,
    AccountLinkService,
    CatalogMatchService,
    RfqDraftsService,
    userThrottleStorageProvider,
  ],
})
export class IntegrationModule {}
