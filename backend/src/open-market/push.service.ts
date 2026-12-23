import { Injectable, Logger } from '@nestjs/common';
import { inReadingOrder } from '../i18n/i18n';
import { PrismaService } from '../prisma/prisma.service';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const TIMEOUT_MS = 10_000;
/** Expo accepts up to 100 messages per request. */
const BATCH = 100;

export interface PushMessage {
  title: string;
  body: string;
  /** Read by the app to open the right screen, e.g. { screen: 'request', id }. */
  data?: Record<string, unknown>;
}

const EXPO_TOKEN = /^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$/;

export function isExpoPushToken(token: string): boolean {
  return typeof token === 'string' && token.length <= 255 && EXPO_TOKEN.test(token);
}

type FetchFn = typeof fetch;

/**
 * Push notifications through Expo's push service (FCM + APNs behind one API,
 * free). Never throws: a failed push only means the WhatsApp fallback runs.
 */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  /** Overridable in tests. */
  fetchImpl: FetchFn = (input, init) => fetch(input, init);

  constructor(private readonly prisma: PrismaService) {}

  async register(userId: string, token: string, platform: string) {
    const now = new Date();
    // A device moves to whoever signed in on it last.
    await this.prisma.deviceToken.upsert({
      where: { token },
      create: { userId, token, platform, lastSeenAt: now },
      update: { userId, platform, lastSeenAt: now },
    });
    return { registered: true };
  }

  async unregister(userId: string, token: string) {
    await this.prisma.deviceToken.deleteMany({ where: { token, userId } });
    return { removed: true };
  }

  async hasDevice(userId: string): Promise<boolean> {
    return (await this.prisma.deviceToken.count({ where: { userId } })) > 0;
  }

  /**
   * Sends to every device of every user; returns the user ids Expo accepted a
   * message for. `message` may be built per recipient language.
   */
  async sendToUsers(userIds: string[], message: PushMessage | ((locale: string) => PushMessage)): Promise<Set<string>> {
    const reached = new Set<string>();
    if (!userIds.length) return reached;
    const devices = await this.prisma.deviceToken.findMany({
      where: { userId: { in: [...new Set(userIds)] } },
      select: { token: true, userId: true, user: { select: { locale: true } } },
    });
    if (!devices.length) return reached;
    const build = typeof message === 'function' ? message : () => message;
    const byLocale = new Map<string, PushMessage>();
    const messageFor = (locale: string) => {
      if (!byLocale.has(locale)) byLocale.set(locale, build(locale));
      return byLocale.get(locale)!;
    };

    const dead: string[] = [];
    for (let i = 0; i < devices.length; i += BATCH) {
      const chunk = devices.slice(i, i + BATCH);
      const tickets = await this.post(
        chunk.map((d) => {
          const locale = d.user?.locale || 'ar';
          const m = messageFor(locale);
          return {
            to: d.token,
            title: inReadingOrder(m.title, locale),
            body: inReadingOrder(m.body, locale),
            data: m.data ?? {},
            sound: 'default',
            priority: 'high',
            channelId: 'default',
          };
        }),
      );
      chunk.forEach((d, idx) => {
        const t = tickets?.[idx];
        if (t?.status === 'ok') reached.add(d.userId);
        if (t?.status === 'error' && t?.details?.error === 'DeviceNotRegistered') dead.push(d.token);
      });
    }
    if (dead.length) {
      await this.prisma.deviceToken.deleteMany({ where: { token: { in: dead } } }).catch(() => undefined);
    }
    return reached;
  }

  private async post(messages: unknown[]): Promise<any[] | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await this.fetchImpl(EXPO_PUSH_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(process.env.EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` } : {}),
        },
        body: JSON.stringify(messages),
        signal: controller.signal,
      });
      const json: any = await res.json().catch(() => null);
      if (!res.ok) {
        this.logger.warn(`Expo push → ${res.status}: ${JSON.stringify(json)?.slice(0, 300)}`);
        return null;
      }
      return Array.isArray(json?.data) ? json.data : null;
    } catch (err) {
      this.logger.warn(`Expo push failed: ${(err as Error).message}`);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}
