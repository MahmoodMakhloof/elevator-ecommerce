import { Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { emitNotificationCreated } from '../notifications/notification-events';
import { notificationI18n } from '../notifications/notification-i18n';
import { t } from '../i18n/i18n';
import type { MessageKey } from '../i18n/messages/ar';

const logger = new Logger('MarketNotify');

/**
 * An in-app SYSTEM_ALERT for a customer (userId) or a trader (traderId),
 * mirrored to the apps as a push by NotificationPushService (metadata routes
 * it: partRequestId → request / trader-request). Stored in Arabic with the
 * i18n descriptor so the push follows the recipient's language. Never throws.
 */
export async function notifyMarket(
  prisma: PrismaService,
  to: { userId?: string; traderId?: string },
  key: string,
  params: Record<string, string | number>,
  link: string | null,
  metadata: Record<string, unknown>,
): Promise<void> {
  try {
    const title = `${key}.title` as MessageKey;
    const body = `${key}.body` as MessageKey;
    const row = await prisma.notification.create({
      data: {
        ...(to.userId ? { userId: to.userId } : {}),
        ...(to.traderId ? { traderId: to.traderId } : {}),
        type: 'SYSTEM_ALERT',
        title: t('ar', title, params),
        message: t('ar', body, params),
        link,
        metadata: { kind: key, ...metadata, ...notificationI18n(title, body, params) } as any,
      },
    });
    emitNotificationCreated(row);
  } catch (err) {
    logger.warn(`Market notice ${key} failed: ${(err as Error).message}`);
  }
}
