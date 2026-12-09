import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { readRegistryNumber } from '../settings/settings-reader';
import {
  ATTRIBUTION_CHANNELS,
  AttributionChannel,
  AttributionSurface,
  channelOf,
  CleanAttribution,
  RawAttribution,
  sanitizeAttribution,
} from './attribution';
import { AttributionDto } from './dto/attribution.dto';
import { cleanEventId, cleanFbCookie } from './meta-capi';
import { MetaCapiService } from './meta-capi.service';

export const ATTRIBUTION_WINDOW_KEY = 'growth.attributionWindowDays';

/**
 * Records where a request / an account came from, and fires the Meta «Lead» event.
 * Everything here is best-effort: a tracking failure never fails the user's request.
 */
@Injectable()
export class AttributionService {
  private readonly logger = new Logger(AttributionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly capi: MetaCapiService,
  ) {}

  windowDays(): Promise<number> {
    return readRegistryNumber(this.prisma as any, ATTRIBUTION_WINDOW_KEY);
  }

  /** Sanitise, then resolve the QR code (an unknown code is dropped; a shop code names its trader). */
  async resolve(raw: unknown, surface: AttributionSurface, now = new Date()): Promise<(CleanAttribution & { shopTraderId: string | null }) | null> {
    const clean = sanitizeAttribution(raw, { surface, windowDays: await this.windowDays(), now });
    if (!clean) return null;
    let shopTraderId: string | null = null;
    let next = clean;
    if (clean.qrCode) {
      const qr = await this.prisma.growthQrCode.findUnique({
        where: { code: clean.qrCode },
        select: { kind: true, traderId: true, campaign: true },
      });
      if (!qr) {
        next = { ...clean, qrCode: null };
        next.channel = channelOf(next, surface);
        // Nothing else known about the visit: not worth a row.
        if (next.channel === 'DIRECT') return null;
      } else {
        shopTraderId = qr.kind === 'SHOP' ? qr.traderId : null;
        next = {
          ...clean,
          utmSource: clean.utmSource ?? 'qr',
          utmMedium: clean.utmMedium ?? 'sticker',
          utmCampaign: clean.utmCampaign ?? qr.campaign ?? null,
        };
      }
    }
    return { ...next, shopTraderId };
  }

  async recordRequest(requestId: string, raw: unknown, surface: AttributionSurface = 'WEB'): Promise<boolean> {
    try {
      const a = await this.resolve(raw, surface);
      if (!a) return false;
      await this.prisma.partRequestAttribution.create({ data: { requestId, ...a } });
      return true;
    } catch (err) {
      if ((err as { code?: string })?.code !== 'P2002') this.logger.warn(`Request attribution not saved: ${(err as Error)?.message}`);
      return false;
    }
  }

  /**
   * A request an admin opened for the customer (concierge): always leaves a row so the channel
   * (WhatsApp / phone call, or the one the admin chose) is counted. `tags` = what the chat itself
   * carried (#QR-/#REF-/#C- of a wa.me prefill); the admin's own campaign and landing page, when
   * given, are added after the same sanitising as any client value. Best effort, like recordRequest.
   */
  async recordAdminRequest(
    requestId: string,
    input: { surface: 'WHATSAPP' | 'PHONE'; channel?: string | null; campaign?: string | null; landingPath?: string | null; tags?: RawAttribution | null },
    now = new Date(),
  ): Promise<boolean> {
    try {
      const raw: RawAttribution = {
        ...(input.tags ?? {}),
        ...(input.campaign ? { utmCampaign: input.campaign } : {}),
        ...(input.landingPath ? { landingPath: input.landingPath } : {}),
        capturedAt: now.toISOString(),
      };
      const found = await this.resolve(raw, input.surface, now);
      const base: CleanAttribution & { shopTraderId: string | null } = found ?? {
        channel: channelOf({ qrCode: null, refCode: null, fbclid: null, gclid: null, utmSource: null, utmMedium: null, utmCampaign: null, utmContent: null, utmTerm: null }, input.surface),
        utmSource: null,
        utmMedium: null,
        utmCampaign: null,
        utmContent: null,
        utmTerm: null,
        qrCode: null,
        refCode: null,
        landingPath: null,
        fbclid: null,
        gclid: null,
        capturedAt: now,
        shopTraderId: null,
      };
      // The admin knows better than any guess, but only from the known channels.
      const chosen = (ATTRIBUTION_CHANNELS as readonly string[]).includes(String(input.channel)) ? (input.channel as AttributionChannel) : null;
      await this.prisma.partRequestAttribution.create({ data: { requestId, ...base, channel: chosen ?? base.channel } });
      return true;
    } catch (err) {
      if ((err as { code?: string })?.code !== 'P2002') this.logger.warn(`Concierge attribution not saved: ${(err as Error)?.message}`);
      return false;
    }
  }

  async recordUser(userId: string, raw: unknown, surface: AttributionSurface = 'WEB'): Promise<boolean> {
    try {
      const a = await this.resolve(raw, surface);
      if (!a) return false;
      // First touch wins: an existing row is never overwritten (P2002 swallowed).
      await this.prisma.userAttribution.create({ data: { userId, ...a } });
      return true;
    } catch (err) {
      if ((err as { code?: string })?.code !== 'P2002') this.logger.warn(`User attribution not saved: ${(err as Error)?.message}`);
      return false;
    }
  }

  /**
   * After a request was created: store its source and (website only) tell Meta.
   * Never awaited by the caller's response path beyond the cheap writes.
   */
  async onRequestCreated(
    args: { userId: string; requestId: string; countryCode: string; source?: string },
    dto: AttributionDto | undefined,
    ctx: { ip?: string; userAgent?: string } = {},
  ): Promise<void> {
    const surface: AttributionSurface = args.source === 'WHATSAPP' ? 'WHATSAPP' : args.source === 'WEB' ? 'WEB' : 'APP';
    if (dto) await this.recordRequest(args.requestId, dto, surface);
    const eventId = cleanEventId(dto?.metaEventId);
    if (!dto || !eventId || surface !== 'WEB') return;
    try {
      const user = await this.prisma.user.findUnique({ where: { id: args.userId }, select: { loginPhone: true, phone: true, email: true } });
      await this.capi.sendLead({
        eventId,
        eventTimeSec: Math.floor(Date.now() / 1000),
        sourceUrl: typeof dto.pageUrl === 'string' && /^https:\/\//.test(dto.pageUrl) ? dto.pageUrl.slice(0, 500) : undefined,
        phone: user?.loginPhone ?? user?.phone,
        email: user?.email,
        fbp: cleanFbCookie(dto.fbp),
        fbc: cleanFbCookie(dto.fbc),
        clientIp: ctx.ip,
        userAgent: ctx.userAgent,
        countryCode: args.countryCode,
      });
    } catch (err) {
      this.logger.warn(`Meta lead not sent: ${(err as Error)?.name ?? 'error'}`);
    }
  }
}
