import { createHmac, timingSafeEqual } from 'crypto';
import { HttpException, HttpStatus, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { getSettingDefinition } from '../settings/settings-registry';
import { emitNotificationCreated } from '../notifications/notification-events';
import { notificationI18n } from '../notifications/notification-i18n';
import { t } from '../i18n/i18n';
import { maskText } from '../open-market/contact-mask';
import type { MessageKey } from '../i18n/messages/ar';
import { TENDER_SETTING_KEYS, TenderSettings, parseTenderSettings } from './tender-policy';
import { getJwtSecret } from '../common/config/jwt.config';

const logger = new Logger('Tenders');

/** A 4xx with a stable machine code the apps switch on, and a readable message. */
export function tenderError(status: HttpStatus, code: string, message: string, extra: Record<string, unknown> = {}) {
  return new HttpException({ statusCode: status, code, message, ...extra }, status);
}

export async function readTenderSettings(prisma: PrismaService): Promise<TenderSettings> {
  const keys = Object.values(TENDER_SETTING_KEYS);
  const rows = await prisma.systemSetting.findMany({ where: { key: { in: keys } } });
  const stored = new Map(rows.map((r) => [r.key, r.value ?? '']));
  const values: Record<string, string> = {};
  for (const k of keys) values[k] = stored.get(k) ?? getSettingDefinition(k)?.defaultValue ?? '';
  return parseTenderSettings(values);
}

/** Who a tender notice is for: the owner app screen, or the bidder screen. */
export type TenderAudience = 'owner' | 'bidder';

/**
 * An in-app notice (SYSTEM_ALERT; no enum change, so no migration clash with
 * other modules) mirrored to the apps as a push by NotificationPushService:
 * metadata.tenderId + tenderRole route it (notification-push-route.ts).
 * Never carries a bid amount. Never throws.
 */
export async function notifyTender(
  prisma: PrismaService,
  userId: string,
  audience: TenderAudience,
  tender: { id: string; title: string; reference: string },
  key: string,
  params: Record<string, string | number> = {},
): Promise<void> {
  try {
    const title = `tenders.${key}.title` as MessageKey;
    const body = `tenders.${key}.body` as MessageKey;
    // Bidders never see contact details the customer typed in the title (docs/TENDERS.md "Sealed bids").
    const all = { title: audience === 'bidder' ? maskText(tender.title) ?? '' : tender.title, reference: tender.reference, ...params };
    const bidderKind = audience === 'bidder' ? await tenderBidderKind(prisma, tender.id, userId) : null;
    const row = await prisma.notification.create({
      data: {
        userId,
        type: 'SYSTEM_ALERT',
        title: t('ar', title, all),
        message: t('ar', body, all),
        link: tenderNoticeLink(audience, bidderKind, tender.id),
        metadata: {
          tenderId: tender.id,
          tenderRole: audience,
          ...(bidderKind ? { bidderKind } : {}),
          kind: `tender.${key}`,
          ...notificationI18n(title, body, all),
        } as any,
      },
    });
    emitNotificationCreated(row);
  } catch (err) {
    logger.warn(`Tender notice ${key} for ${userId} failed: ${(err as Error).message}`);
  }
}

/** Web path of a tender notice: owner → storefront, company → /provider/tenders, parts trader → trader portal. */
export function tenderNoticeLink(audience: TenderAudience, bidderKind: 'COMPANY' | 'TRADER' | null, tenderId: string): string {
  if (audience === 'owner') return `/tenders/${tenderId}`;
  return bidderKind === 'TRADER' ? `/dashboard/tenders/${tenderId}` : `/provider/tenders/${tenderId}`;
}

/**
 * How a bidder takes part: their participant row when they joined (or started to),
 * otherwise (announcements) TRADER only for an approved trader with no provider profile.
 */
async function tenderBidderKind(prisma: PrismaService, tenderId: string, userId: string): Promise<'COMPANY' | 'TRADER'> {
  const part = await prisma.tenderParticipant.findUnique({ where: { tenderId_userId: { tenderId, userId } }, select: { kind: true } });
  if (part) return part.kind as 'COMPANY' | 'TRADER';
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { traderProfile: { select: { id: true } }, serviceProviderProfile: { select: { id: true } } } });
  return u?.traderProfile && !u.serviceProviderProfile ? 'TRADER' : 'COMPANY';
}

// ── signed download links (web and app open files without a bearer header) ──

export const FILE_LINK_SECONDS = 300;

function linkKey(): Buffer {
  return createHmac('sha256', getJwtSecret()).update('tender-file-link').digest();
}

export function signFileLink(filename: string, viewerId: string, exp: number): string {
  return createHmac('sha256', linkKey()).update(`${filename}|${viewerId}|${exp}`).digest('hex').slice(0, 40);
}

export function verifyFileLink(filename: string, viewerId: string, exp: number, sig: string, now = Date.now()): boolean {
  if (!Number.isFinite(exp) || exp * 1000 < now || !/^[a-f0-9]{40}$/.test(sig || '')) return false;
  const want = Buffer.from(signFileLink(filename, viewerId, exp));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got);
}

export function apiBase(): string {
  const base = (process.env.BACKEND_URL || `http://localhost:${process.env.PORT || 4422}`).replace(/\/+$/, '');
  return `${base}/api/v1`;
}

/** The stable URL stored in the contract (attachments[].url). */
export function tenderFileUrl(filename: string): string {
  return `/api/v1/tender-files/${filename}`;
}

export const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newReference(prefix: string, rand: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < 6; i++) s += REF_ALPHABET[Math.floor(rand() * REF_ALPHABET.length)];
  return `${prefix}-${s}`;
}
