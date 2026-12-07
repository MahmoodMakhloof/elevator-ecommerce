import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreatedNotification, onNotificationCreated } from '../notifications/notification-events';
import { PushAudience, SELF_PUSHED_TYPES, pushDataFor } from '../notifications/notification-push-route';
import { renderNotificationText } from '../notifications/notification-i18n';
import { PushService } from './push.service';
import { delegatedRolesFor } from '../business/notice-audience';
import { teamMemberUserIds } from '../business/team-recipients';

/** Staff accounts read the admin dashboard; a notice addressed to one is never pushed. */
const NO_PUSH_ROLES = new Set(['ADMIN', 'FINANCE']);

/**
 * Mirrors every in-app notification addressed to a customer (userId) or a
 * trader/factory (traderId → its owning user) to that user's devices as an
 * Expo push, with `data: { screen, id }` for the app to deep-link.
 *
 * - Admin broadcast notices (no userId, no traderId) are never pushed.
 * - Types whose producers push themselves (SELF_PUSHED_TYPES) are skipped.
 * - Language: the stored title/message are Arabic. When the producer recorded
 *   which message it was (`metadata.i18n`, see notifications/notification-i18n)
 *   and the recipient's locale is not Arabic, the push is rendered in that
 *   locale; otherwise (Arabic, no descriptor, anything malformed) the stored
 *   text is pushed unchanged.
 * - Fire-and-forget: a failure is logged, never thrown into the write path.
 *
 * Lives in OpenMarketModule because PushService does; NotificationsModule
 * cannot import it (OpenMarketModule already imports NotificationsModule).
 */
@Injectable()
export class NotificationPushService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationPushService.name);
  private unsubscribe: (() => void) | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushService,
  ) {}

  onModuleInit() {
    this.unsubscribe = onNotificationCreated((n) => this.onNotification(n));
  }

  onModuleDestroy() {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  /** Fire-and-forget entry point; returns immediately, never throws. */
  onNotification(n: CreatedNotification | null | undefined): void {
    try {
      if (!n || (!n.userId && !n.traderId)) return;
      this.handle(n).catch((err) =>
        this.logger.warn(`Push for notification ${n.id} failed: ${(err as Error).message}`),
      );
    } catch {
      // never propagate
    }
  }

  /** Returns whether Expo accepted a message for the recipient. */
  async handle(n: CreatedNotification): Promise<boolean> {
    if (!n || (!n.userId && !n.traderId)) return false;
    if (n.type && SELF_PUSHED_TYPES.has(n.type)) return false;

    const recipient = await this.recipientOf(n);
    if (!recipient) return false;

    const data = pushDataFor(n, recipient.audience);
    const { title, body } = renderNotificationText(n, recipient.locale);
    const reached = await this.push.sendToUsers([recipient.userId], { title, body, data });
    // Business team (docs/BUSINESS_ACCOUNT.md): work notices also reach SALES,
    // money notices ACCOUNTS; each member gets the text in their own language.
    if (n.traderId) await this.pushTeam(n, data);
    return reached.has(recipient.userId);
  }

  private async pushTeam(n: CreatedNotification, data: Record<string, string>): Promise<void> {
    const roles = delegatedRolesFor(n as any);
    if (!roles.length) return;
    const members = (await teamMemberUserIds(this.prisma as any, [n.traderId as string], roles)).get(n.traderId as string) ?? [];
    if (!members.length) return;
    await this.push.sendToUsers(members, (locale) => ({ ...renderNotificationText(n, locale), data }));
  }

  private async recipientOf(
    n: CreatedNotification,
  ): Promise<{ userId: string; audience: PushAudience; locale: string | null } | null> {
    if (n.traderId) {
      const trader = await this.prisma.traderProfile.findUnique({
        where: { id: n.traderId },
        select: { userId: true, user: { select: { locale: true } } },
      });
      return trader?.userId
        ? { userId: trader.userId, audience: 'trader', locale: (trader as any).user?.locale ?? null }
        : null;
    }
    if (n.userId) {
      const user = await this.prisma.user.findUnique({
        where: { id: n.userId },
        select: { role: true, locale: true },
      });
      if (!user || NO_PUSH_ROLES.has(String(user.role))) return null;
      return { userId: n.userId, audience: 'customer', locale: (user as any).locale ?? null };
    }
    return null;
  }
}
