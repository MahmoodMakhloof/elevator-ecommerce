import { Injectable, Logger } from '@nestjs/common';
import { NotificationType } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';

/** Notification side effects. A failed notification never fails the business write. */
@Injectable()
export class ServiceNotifier {
  private readonly logger = new Logger(ServiceNotifier.name);
  constructor(private readonly notifications: NotificationsService) {}

  async toCustomer(req: { id: string; customerId: string; referenceCode: string }, title: string, message: string) {
    try {
      await this.notifications.create({
        userId: req.customerId,
        type: NotificationType.SERVICE_REQUEST_UPDATED,
        title,
        message,
        link: `/service-requests/${req.id}`,
        metadata: { serviceRequestId: req.id, referenceCode: req.referenceCode },
      });
    } catch (err) {
      this.logger.error(`Customer notification failed for service request ${req.id}`, err as Error);
    }
  }

  async toAdmin(req: { id: string; referenceCode: string }, title: string, message: string, created = false) {
    try {
      await this.notifications.create({
        type: created ? NotificationType.SERVICE_REQUEST_CREATED : NotificationType.SERVICE_REQUEST_UPDATED,
        title,
        message,
        link: `/dashboard/service-requests/${req.id}`,
        metadata: { serviceRequestId: req.id, referenceCode: req.referenceCode },
      });
    } catch (err) {
      this.logger.error(`Admin notification failed for service request ${req.id}`, err as Error);
    }
  }
}
