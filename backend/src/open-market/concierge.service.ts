import { BadRequestException, ConflictException, HttpException, HttpStatus, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { AttributionService } from '../growth/attribution.service';
import { firstWhatsAppTag, RawAttribution } from '../growth/attribution';
import { WhatsAppProvider } from '../whatsapp/providers/whatsapp.provider';
import { WhatsAppOutboxService } from '../whatsapp/whatsapp-outbox.service';
import { WHATSAPP_ENV, WhatsAppEnv } from '../whatsapp/whatsapp.env';
import { templateName } from '../whatsapp/business-templates';
import { WA_MEDIA_FILE, waMediaKey } from '../whatsapp/wa-media';
import { cleanTemplateParam } from '../notifications/whatsapp-fallback';
import { chatIdFromE164, parsePhone } from '../common/phone/international-phone';
import { normalizeLocale, whatsappLang } from '../i18n/i18n';
import { OpenMarketService } from './open-market.service';
import { MarketFilesService } from './market-files.service';
import { readMarketSettings } from './market-settings';
import { MAX_IMAGES } from './open-market.util';
import { issueTrackLink, trackLinkUrl } from './request-track-link';
import { clientBaseUrl } from './trader-link-url';
import { ConciergeRequestDto } from './concierge.dto';
import type { CreatePartRequestDto } from './dto/open-market.dto';

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
const NEW_CUSTOMER_NAME = { ar: 'عميل مونترا', en: 'Montra customer' } as const;

export type NotifyResult =
  | { sent: true; via: 'TEMPLATE' | 'TEXT' }
  | { sent: false; reason: 'NOT_REQUESTED' | 'WHATSAPP_DISABLED' | 'NO_TEMPLATE' | 'FAILED' };

/** The text sent inside the 24-hour window when no template is approved yet (AR+EN, in docs/WHATSAPP_TEMPLATES.md too). */
export function trackingText(locale: string, reference: string, url: string): string {
  return normalizeLocale(locale) === 'en'
    ? `Your request ${reference} reached Montra and is going out to traders now. Follow the offers here without signing in: ${url}`
    : `طلبك رقم ${reference} وصل مونترا واتبعت للتجار. تابع العروض من هنا من غير تسجيل دخول: ${url}`;
}

/**
 * Concierge (item 1): an admin turns a WhatsApp chat or a phone call into a normal part request
 * for the customer. Everything goes through the SAME OpenMarketService.createRequest the apps call
 * (lines, media rules, matching, dispatch, notifications); this service only adds
 *  - who the customer is (their account, or a «shadow» phone-only one an OTP sign-in later takes over),
 *  - copying the chat's photos / voice note into the customer's own private market files, so the
 *    ordinary assertOwnMedia rules hold,
 *  - the attribution row (WhatsApp / phone call / the channel the admin chose) and createdByAdminId,
 *  - the tracking link and the message that carries it (degrades without failing the request).
 */
@Injectable()
export class ConciergeService {
  private readonly logger = new Logger(ConciergeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly market: OpenMarketService,
    private readonly files: MarketFilesService,
    private readonly storage: StorageService,
    private readonly attribution: AttributionService,
    private readonly provider: WhatsAppProvider,
    private readonly outbox: WhatsAppOutboxService,
    @Inject(WHATSAPP_ENV) private readonly env: WhatsAppEnv,
  ) {}

  private e164(phone: string, countryCode: string): string {
    const parsed = parsePhone(phone, countryCode);
    if (!parsed) throw new BadRequestException({ statusCode: 400, code: 'INVALID_PHONE', message: 'Invalid phone number' });
    return parsed.e164;
  }

  /** Who a number is, for the form («عميل جديد» / «عنده حساب»). */
  async lookup(phone: string, countryCode = 'EG') {
    const e164 = this.e164(phone, countryCode);
    const user = await this.prisma.user.findUnique({
      where: { loginPhone: e164 },
      select: { id: true, name: true, role: true, isShadow: true, claimedAt: true, locale: true },
    });
    const requests = user ? await this.prisma.partRequest.count({ where: { userId: user.id } }) : 0;
    return {
      phone: e164,
      exists: !!user,
      shadow: !!user?.isShadow && !user.claimedAt,
      name: user?.name ?? null,
      locale: user?.locale ?? null,
      requests,
    };
  }

  /** Newest requests opened by admins, for the concierge screen. */
  async recent(limit = 30) {
    const rows = await this.prisma.partRequest.findMany({
      where: { createdByAdminId: { not: null } },
      orderBy: { createdAt: 'desc' },
      take: Math.min(100, Math.max(1, limit)),
      select: {
        id: true,
        reference: true,
        title: true,
        source: true,
        status: true,
        offersCount: true,
        lineCount: true,
        countryCode: true,
        createdAt: true,
        createdByAdminId: true,
        user: { select: { id: true, name: true, loginPhone: true, isShadow: true, claimedAt: true } },
        attribution: { select: { channel: true, utmCampaign: true } },
      },
    });
    const adminIds = [...new Set(rows.map((r) => r.createdByAdminId).filter((x): x is string => !!x))];
    const admins = adminIds.length ? await this.prisma.user.findMany({ where: { id: { in: adminIds } }, select: { id: true, name: true } }) : [];
    const adminName = new Map(admins.map((a) => [a.id, a.name]));
    return rows.map(({ createdByAdminId, user, ...r }) => ({
      ...r,
      createdBy: createdByAdminId ? { id: createdByAdminId, name: adminName.get(createdByAdminId) ?? null } : null,
      customer: { id: user.id, name: user.name, phone: user.loginPhone, shadow: user.isShadow && !user.claimedAt },
    }));
  }

  /** 429 once this admin opened their hourly allowance (setting market.conciergeRequestsPerHour). */
  private async assertAdminRate(adminId: string, now: Date) {
    const cap = (await readMarketSettings(this.prisma)).conciergeRequestsPerHour;
    const n = await this.prisma.partRequest.count({ where: { createdByAdminId: adminId, createdAt: { gte: new Date(now.getTime() - HOUR_MS) } } });
    if (n >= cap) {
      throw new HttpException({ statusCode: 429, code: 'CONCIERGE_RATE_LIMIT', message: `Limit reached: ${cap} requests per hour`, limit: cap }, HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  /** The account that owns this number, or a new shadow one. Never touches an email account's data. */
  private async customerFor(e164: string, dto: ConciergeRequestDto): Promise<{ id: string; created: boolean; locale: string }> {
    const find = () =>
      this.prisma.user.findUnique({
        where: { loginPhone: e164 },
        select: { id: true, role: true, isActive: true, anonymizedAt: true, locale: true },
      });
    const existing = await find();
    if (existing) {
      // A request for an admin / finance account, or a disabled one, is never opened this way.
      if (!existing.isActive || existing.anonymizedAt || !['CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER'].includes(existing.role)) {
        throw new ConflictException({ statusCode: 409, code: 'CUSTOMER_NOT_ELIGIBLE', message: 'This number belongs to an account that cannot receive requests' });
      }
      return { id: existing.id, created: false, locale: existing.locale };
    }
    const locale = normalizeLocale(dto.locale ?? 'ar');
    try {
      const user = await this.prisma.user.create({
        data: {
          name: dto.name?.trim() || NEW_CUSTOMER_NAME[locale === 'en' ? 'en' : 'ar'],
          phone: e164,
          loginPhone: e164,
          // Not verified: nobody proved this number yet. The first WhatsApp-code sign-in does, and takes the account over.
          loginPhoneVerifiedAt: null,
          locale,
          countryCode: dto.countryCode,
          // Unusable: the account has no password and no email, only the phone code can open it.
          password: await bcrypt.hash(randomBytes(32).toString('hex'), 10),
          role: 'CUSTOMER',
          isShadow: true,
        },
        select: { id: true, locale: true },
      });
      return { id: user.id, created: true, locale: user.locale };
    } catch (err: any) {
      if (err?.code !== 'P2002') throw err;
      // Someone created it a moment ago (another admin, or the customer signing in): use that one.
      const raced = await find();
      if (!raced) throw err;
      return { id: raced.id, created: false, locale: raced.locale };
    }
  }

  /**
   * Which of the chat's photos / voice note go on the request. Anything that is not an inbound
   * photo or voice note of THIS conversation is refused outright, before any account is touched.
   */
  private async pickMedia(conversation: { id: string } | null, messageIds: string[] | undefined) {
    const ids = [...new Set(messageIds ?? [])];
    if (!ids.length) return [] as Array<{ id: string; mediaFile: string | null; mediaKind: string | null }>;
    if (!conversation) throw new BadRequestException({ statusCode: 400, code: 'MEDIA_NEEDS_CONVERSATION', message: 'Pick the conversation the photos come from' });
    const rows = await this.prisma.whatsAppMessage.findMany({
      where: { id: { in: ids }, conversationId: conversation.id, direction: 'IN' },
      orderBy: { createdAt: 'asc' },
      select: { id: true, mediaFile: true, mediaKind: true },
    });
    if (rows.length !== ids.length || rows.some((r) => !r.mediaFile || !WA_MEDIA_FILE.test(r.mediaFile) || (r.mediaKind !== 'IMAGE' && r.mediaKind !== 'VOICE'))) {
      throw new BadRequestException({ statusCode: 400, code: 'MEDIA_NOT_ALLOWED', message: 'Some of the chosen files are not photos or voice notes of this conversation' });
    }
    if (rows.filter((r) => r.mediaKind === 'VOICE').length > 1) throw new BadRequestException({ statusCode: 400, code: 'ONE_VOICE_NOTE', message: 'A request carries one voice note' });
    if (rows.filter((r) => r.mediaKind === 'IMAGE').length > MAX_IMAGES) throw new BadRequestException({ statusCode: 400, code: 'TOO_MANY_PHOTOS', message: `At most ${MAX_IMAGES} photos` });
    return rows;
  }

  /**
   * The chosen photos / voice note become the CUSTOMER's own private market files (copied, not
   * shared): the request then passes the normal "my own uploads" check (assertOwnMedia).
   */
  private async copyMedia(userId: string, rows: Array<{ mediaFile: string | null; mediaKind: string | null }>) {
    const out: { images: string[]; voiceNoteUrl?: string; skipped: number } = { images: [], skipped: 0 };
    for (const r of [...rows.filter((x) => x.mediaKind === 'IMAGE'), ...rows.filter((x) => x.mediaKind === 'VOICE')]) {
      const bytes = await this.storage.getPrivate(waMediaKey(r.mediaFile!)).catch(() => null);
      if (!bytes) {
        out.skipped++;
        continue;
      }
      try {
        const saved = await this.files.uploadMedia({ id: userId }, { buffer: bytes } as Express.Multer.File, r.mediaKind === 'VOICE' ? 'voice' : 'photo');
        if (r.mediaKind === 'VOICE') out.voiceNoteUrl = saved.url;
        else out.images.push(saved.url);
      } catch (err) {
        this.logger.warn(`Concierge media not copied: ${(err as Error).message}`);
        out.skipped++;
      }
    }
    return out;
  }

  async create(adminId: string, dto: ConciergeRequestDto, now = new Date()) {
    await this.assertAdminRate(adminId, now);
    const e164 = this.e164(dto.phone, dto.countryCode);

    // The chat the request comes from: same person, or nothing from it is used.
    let conversation: { id: string; phone: string | null; lastInboundAt: Date | null } | null = null;
    if (dto.conversationId) {
      conversation = await this.prisma.whatsAppConversation.findUnique({ where: { id: dto.conversationId }, select: { id: true, phone: true, lastInboundAt: true } });
      if (!conversation) throw new NotFoundException('Conversation not found');
      const chatDigits = (conversation.phone ?? '').replace(/\D/g, '');
      if (chatDigits && chatDigits !== e164.replace(/\D/g, '')) {
        throw new BadRequestException({ statusCode: 400, code: 'PHONE_MISMATCH', message: 'The phone does not match the conversation' });
      }
    } else {
      // A call from someone who also wrote to us: their chat carries the tracking link in-window.
      conversation = await this.prisma.whatsAppConversation.findFirst({
        where: { phone: e164.replace(/^\+/, '') },
        select: { id: true, phone: true, lastInboundAt: true },
      });
    }

    const picked = await this.pickMedia(dto.conversationId ? conversation : null, dto.mediaMessageIds);
    const customer = await this.customerFor(e164, dto);
    const media = await this.copyMedia(customer.id, picked);

    const create: CreatePartRequestDto = {
      lines: dto.lines,
      description: dto.description,
      images: media.images.length ? media.images : undefined,
      voiceNoteUrl: media.voiceNoteUrl,
      countryCode: dto.countryCode,
      regionId: dto.regionId,
      city: dto.city,
      source: dto.source,
    } as CreatePartRequestDto;
    const request = (await this.market.createRequest(customer.id, create, now, { createdByAdminId: adminId })) as { id: string; reference: string; title: string };

    // Attribution: the chat's own tag (#QR-/#REF-/#C-) when it has one; the admin's channel/campaign on top.
    let tags: RawAttribution | null = null;
    if (dto.source === 'WHATSAPP' && dto.conversationId) {
      const inbound = await this.prisma.whatsAppMessage.findMany({
        where: { conversationId: dto.conversationId, direction: 'IN' },
        orderBy: { createdAt: 'asc' },
        take: 50,
        select: { body: true },
      });
      tags = firstWhatsAppTag(inbound);
    }
    await this.attribution.recordAdminRequest(request.id, { surface: dto.source, channel: dto.channel, campaign: dto.campaign, landingPath: dto.landingPath, tags }, now);

    const settings = await readMarketSettings(this.prisma);
    const url = trackLinkUrl(clientBaseUrl(), issueTrackLink(request.id, settings.trackLinkTtlHours * HOUR_MS, now.getTime()));
    const notified: NotifyResult =
      dto.notify === false ? { sent: false, reason: 'NOT_REQUESTED' } : await this.notify({ e164, reference: request.reference, title: request.title, url, locale: customer.locale, conversation, adminId, now });

    this.logger.log(`Concierge request ${request.reference} opened by admin ${adminId} via ${dto.source}${customer.created ? ' (new shadow customer)' : ''}`);
    return {
      request: { id: request.id, reference: request.reference, title: request.title },
      customer: { id: customer.id, created: customer.created },
      trackingUrl: url,
      notified,
      skippedMedia: media.skipped,
    };
  }

  /**
   * The customer's message: the approved template (button = the signed link) anywhere, else plain
   * text through the outbox while their chat window is open. Never throws: the request is already open
   * and the admin gets the link back to read out or paste.
   */
  private async notify(a: {
    e164: string;
    reference: string;
    title: string;
    url: string;
    locale: string;
    conversation: { id: string; lastInboundAt: Date | null } | null;
    adminId: string;
    now: Date;
  }): Promise<NotifyResult> {
    if (!this.env.enabled) return { sent: false, reason: 'WHATSAPP_DISABLED' };
    const template = templateName('requestTracking');
    if (template) {
      try {
        const token = a.url.slice(a.url.lastIndexOf('/') + 1);
        await this.provider.sendTemplate(chatIdFromE164(a.e164), {
          name: template,
          params: [a.reference, a.title].map(cleanTemplateParam),
          buttonParam: token,
          lang: whatsappLang(a.locale),
        });
        return { sent: true, via: 'TEMPLATE' };
      } catch (err) {
        this.logger.warn(`Tracking template failed: ${(err as Error).message}`);
      }
    }
    const open = !!a.conversation?.lastInboundAt && a.now.getTime() - a.conversation.lastInboundAt.getTime() < DAY_MS;
    if (a.conversation && open) {
      try {
        await this.outbox.enqueue({ conversationId: a.conversation.id, kind: 'AGENT', body: trackingText(a.locale, a.reference, a.url), sentByUserId: a.adminId }, a.now);
        return { sent: true, via: 'TEXT' };
      } catch (err) {
        this.logger.warn(`Tracking text not queued: ${(err as Error).message}`);
        return { sent: false, reason: 'FAILED' };
      }
    }
    return { sent: false, reason: template ? 'FAILED' : 'NO_TEMPLATE' };
  }
}
