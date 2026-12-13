import { Module } from '@nestjs/common';
import { IntegrationOutboxService } from './integration-outbox.service';
import { IntegrationOutboxWorker } from './integration-outbox.worker';

/**
 * The outbox only: what the domain modules (open market, deals) import to queue events in their own
 * transactions. Kept apart from IntegrationModule (controllers, which import OpenMarketModule) so
 * there is no import cycle. The delivery worker lives here so it exists exactly once.
 */
@Module({
  providers: [IntegrationOutboxService, IntegrationOutboxWorker],
  exports: [IntegrationOutboxService, IntegrationOutboxWorker],
})
export class IntegrationCoreModule {}
