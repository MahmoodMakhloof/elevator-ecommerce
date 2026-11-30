import { HttpException, HttpStatus, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { getSettingDefinition } from '../settings/settings-registry';
import { emitNotificationCreated } from '../notifications/notification-events';
import { notificationI18n } from '../notifications/notification-i18n';
import { t } from '../i18n/i18n';
import type { MessageKey } from '../i18n/messages/ar';
import { USED_SETTING_KEYS, UsedSettings, parseUsedSettings } from './used-policy';

const logger = new Logger('UsedMarket');

/** A 4xx with a stable machine code (the apps switch on it) and a message in the caller's language. */
export function usedError(status: HttpStatus, code: string, locale: string, key: MessageKey, params: Record<string, string | number> = {}, extra: Record<string, unknown> = {}) {
  return new HttpException({ statusCode: status, code, message: t(locale, key, params), ...extra }, status);
}

export async function readUsedSettings(prisma: PrismaService): Promise<UsedSettings> {
  const keys = Object.values(USED_SETTING_KEYS);
  const rows = await prisma.systemSetting.findMany({ where: { key: { in: keys } } });
  const stored = new Map(rows.map((r) => [r.key, r.value ?? '']));
  const values: Record<string, string> = {};
  for (const k of keys) values[k] = stored.get(k) ?? getSettingDefinition(k)?.defaultValue ?? '';
  return parseUsedSettings(values);
}

/** Storefront paths (in-app notice links; the apps route by metadata, see notification-push-route.ts). */
export const usedLinks = {
  listing: (id: string) => `/used/${id}`,
  wanted: (id: string) => `/used/wanted/${id}`,
  contacts: () => '/used/contacts',
};

/**
 * An in-app notice (SYSTEM_ALERT: no enum change) mirrored to the apps as a
 * push by NotificationPushService. metadata.usedListingId / usedWantedId (+ kind)
 * route it (notification-push-route.ts → used-listing, used-wanted, used-contacts).
 * Never throws.
 */
export async function notifyUsed(
  prisma: PrismaService,
  userId: string,
  key: string,
  params: Record<string, string | number>,
  target: { listingId?: string; wantedId?: string; revealId?: string },
): Promise<void> {
  try {
    const title = `used.${key}.title` as MessageKey;
    const body = `used.${key}.body` as MessageKey;
    const link = target.revealId ? usedLinks.contacts() : target.wantedId ? usedLinks.wanted(target.wantedId) : target.listingId ? usedLinks.listing(target.listingId) : null;
    const row = await prisma.notification.create({
      data: {
        userId,
        type: 'SYSTEM_ALERT',
        title: t('ar', title, params),
        message: t('ar', body, params),
        link,
        metadata: {
          kind: `used.${key}`,
          ...(target.listingId ? { usedListingId: target.listingId } : {}),
          ...(target.wantedId ? { usedWantedId: target.wantedId } : {}),
          ...(target.revealId ? { usedRevealId: target.revealId } : {}),
          ...notificationI18n(title, body, params),
        } as any,
      },
    });
    emitNotificationCreated(row);
  } catch (err) {
    logger.warn(`Used-market notice ${key} for ${userId} failed: ${(err as Error).message}`);
  }
}

/** An admin-dashboard notice (no recipient: never pushed). Never throws. */
export async function notifyAdmins(prisma: PrismaService, title: string, message: string, link: string, metadata: Record<string, unknown>): Promise<void> {
  try {
    await prisma.notification.create({ data: { type: 'SYSTEM_ALERT', title, message, link, metadata: metadata as any } });
  } catch (err) {
    logger.warn(`Used-market admin notice failed: ${(err as Error).message}`);
  }
}

export const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === 'P2002';

export const toNum = (v: unknown): number | null => (v == null ? null : Number(v));
