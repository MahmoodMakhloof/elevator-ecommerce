import { Injectable, Logger } from '@nestjs/common';
import { NotificationType } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { MailService } from '../common/mail/mail.service';
import { escapeHtml } from '../common/html.util';

type SubRef = { id: string; customerId: string; referenceCode: string };

/**
 * Notification side effects for maintenance contracts. A failed notification
 * never fails the business write. Reuses the service-request notification
 * types (no enum migration): these are the same customer relationship.
 *
 * WhatsApp is deliberately absent: the WhatsApp channel only ever messages
 * linked traders who wrote to us first (never cold-messages), and customers
 * have no linked chat — so in-app + email is the whole customer channel today.
 */
@Injectable()
export class MaintenanceNotifier {
  private readonly logger = new Logger(MaintenanceNotifier.name);
  constructor(
    private readonly notifications: NotificationsService,
    private readonly mail: MailService,
  ) {}

  async toCustomer(sub: SubRef, title: string, message: string) {
    try {
      await this.notifications.create({
        userId: sub.customerId,
        type: NotificationType.SERVICE_REQUEST_UPDATED,
        title,
        message,
        link: '/maintenance',
        metadata: { maintenanceSubscriptionId: sub.id, referenceCode: sub.referenceCode },
      });
    } catch (err) {
      this.logger.error(`Customer notification failed for maintenance ${sub.id}`, err as Error);
    }
  }

  async toAdmin(sub: { id: string; referenceCode: string }, title: string, message: string) {
    try {
      await this.notifications.create({
        type: NotificationType.SERVICE_REQUEST_UPDATED,
        title,
        message,
        link: `/dashboard/maintenance/${sub.id}`,
        metadata: { maintenanceSubscriptionId: sub.id, referenceCode: sub.referenceCode },
      });
    } catch (err) {
      this.logger.error(`Admin notification failed for maintenance ${sub.id}`, err as Error);
    }
  }

  /** Plain Arabic email; silently skipped when there is no address or no SMTP. */
  async emailCustomer(to: string | null | undefined, subject: string, message: string) {
    if (!to) return;
    const base = (process.env.FRONTEND_CLIENT_URL?.trim() || 'https://montralift.com').replace(/\/+$/, '');
    const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl"><body style="font-family:Tahoma,Arial,sans-serif;line-height:1.8;color:#111">
<p>${escapeHtml(message)}</p>
<p><a href="${base}/maintenance">إدارة عقود الصيانة</a></p>
<p style="color:#666">فريق مونترا</p>
</body></html>`;
    try {
      await this.mail.send({ to, subject, html });
    } catch (err) {
      this.logger.warn(`Maintenance email failed: ${(err as Error).message}`);
    }
  }
}
