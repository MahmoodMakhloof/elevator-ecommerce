import { Injectable, Logger } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AttributionService } from '../../growth/attribution.service';
import { firstWhatsAppTag } from '../../growth/attribution';
import { OpenMarketService } from '../../open-market/open-market.service';
import { UploadService } from '../../upload/upload.service';
import { listActiveServiceCategories } from '../../providers/service-categories';
import { ServiceJobsService } from '../../service-jobs/service-jobs.service';
import type { ChannelTools } from '../chat.service';
import {
  CHAT_PHOTO_WINDOW_MS,
  DRAFT_TTL_MS,
  MARKET_CHAT_TOOL_DECLARATIONS,
  MAX_CHAT_PHOTOS,
  type QuoteLineArg,
  cleanCountry,
  cleanQuoteLines,
  confirmAllowed,
  draftUsable,
  pickByName,
} from './market-chat-tools';

export const HOW_TO_LINK_MARKET_AR =
  'مش قادر أحدد رقمك من واتساب، فلازم تربطه بحسابك على مونترا: ادخل حسابك من صفحة "حسابي"، اضغط "ربط واتساب"، وابعت الكود اللي هيظهرلك هنا.';

type Customer = { id: string; name: string } | null;

/**
 * The WhatsApp bot's market tools, bound to one chat and its linked account
 * (whatsapp/whatsapp-bot-tools.ts composes them with its own tools). Requests
 * are created through the public services (OpenMarketService.createRequest,
 * ServiceJobsService.createJob), so every cap, check and notification applies.
 */
@Injectable()
export class MarketChatToolsService {
  private readonly logger = new Logger(MarketChatToolsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly market: OpenMarketService,
    private readonly uploads: UploadService,
    private readonly moduleRef: ModuleRef,
  ) {}

  /** Tools for one chat. `customerFor` resolves the linked account (null when the chat is not linked). */
  forChat(chatId: string, customerFor: () => Promise<Customer>, siteUrl: string): ChannelTools {
    return {
      declarations: MARKET_CHAT_TOOL_DECLARATIONS,
      execute: async (name: string, args: any) => {
        const customer = await customerFor().catch(() => null);
        if (!customer) return { linked: false, howToLink: HOW_TO_LINK_MARKET_AR };
        try {
          switch (name) {
            case 'prepare_quote_request':
              return await this.prepareQuote(chatId, customer.id, args ?? {});
            case 'confirm_quote_request':
              return await this.confirmQuote(chatId, customer.id, args ?? {}, siteUrl);
            case 'prepare_technician_request':
              return await this.prepareJob(chatId, customer.id, args ?? {});
            case 'confirm_technician_request':
              return await this.confirmJob(chatId, customer.id, args ?? {}, siteUrl);
            case 'get_my_requests':
              return await this.myRequests(customer.id, siteUrl);
            default:
              return { error: `unknown tool: ${name}` };
          }
        } catch (err) {
          // Caps and validation errors carry a localized message: let the bot explain it.
          const res = (err as { response?: { message?: unknown; code?: string } })?.response;
          const message = typeof res?.message === 'string' ? res.message : null;
          this.logger.warn(`Market chat tool ${name} failed: ${(err as Error).message}`);
          return { ok: false, code: res?.code ?? 'FAILED', message: message ?? 'مش قادر أكمّل دلوقتي، جرّب تاني بعد شوية أو اكتب "موظف".' };
        }
      },
    };
  }

  /**
   * Saves a photo the linked customer just sent (our uploads, their quota) so
   * a quote request or technician job can attach it. Never throws.
   */
  async rememberPhoto(chatId: string, customer: Customer, image: { mimeType: string; data: string }): Promise<void> {
    if (!customer) return;
    try {
      const buffer = Buffer.from(image.data, 'base64');
      const url = await this.uploads.uploadImage(
        { buffer, mimetype: image.mimeType, size: buffer.length, originalname: 'whatsapp.jpg' } as Express.Multer.File,
        { id: customer.id, role: 'CUSTOMER' },
      );
      await this.prisma.chatMarketPhoto.create({ data: { chatId, url } });
    } catch (err) {
      this.logger.warn(`WhatsApp photo not kept for ${chatId}: ${(err as Error).message}`);
    }
  }

  /** The customer answered after the draft was shown (WhatsAppConversation.lastInboundAt). */
  private async customerConfirmedSince(chatId: string, draftCreatedAt: Date): Promise<boolean> {
    const conv = await this.prisma.whatsAppConversation.findUnique({ where: { chatId }, select: { lastInboundAt: true } });
    return confirmAllowed(draftCreatedAt, conv?.lastInboundAt);
  }

  private static readonly ASK_FIRST = {
    ok: false,
    code: 'NEEDS_CONFIRMATION',
    message: 'لسه العميل ماوافقش: اعرض عليه الملخص واسأله "أنشر؟"، واستنى رده قبل ما تستخدم confirm.',
  };

  /** Photos of this chat a new listing can carry (stored under the customer's own account). */
  photosOf(chatId: string, now = new Date()): Promise<string[]> {
    return this.chatPhotos(chatId, now);
  }

  /**
   * The draft the customer is answering: the id the model passed, else the newest one waiting in
   * this chat (the history keeps only message text, so the model often no longer has the id).
   */
  private async draftFor(chatId: string, userId: string, kind: 'MARKET' | 'SERVICE', id: unknown, now: Date) {
    const byId = id ? await this.prisma.chatMarketDraft.findUnique({ where: { id: String(id) } }) : null;
    if (byId && byId.kind === kind && byId.userId === userId && byId.chatId === chatId) return byId;
    return this.prisma.chatMarketDraft.findFirst({ where: { chatId, userId, kind, postedAt: null, expiresAt: { gt: now } }, orderBy: { createdAt: 'desc' } });
  }

  private async chatPhotos(chatId: string, now: Date): Promise<string[]> {
    const rows = await this.prisma.chatMarketPhoto.findMany({
      where: { chatId, createdAt: { gte: new Date(now.getTime() - CHAT_PHOTO_WINDOW_MS) } },
      orderBy: { createdAt: 'desc' },
      take: MAX_CHAT_PHOTOS,
      select: { url: true },
    });
    return rows.map((r) => r.url).reverse();
  }

  private async enabledCountries() {
    return this.prisma.country.findMany({ where: { isEnabled: true }, orderBy: { sortOrder: 'asc' }, select: { code: true, nameAr: true } });
  }

  private async saveDraft(chatId: string, userId: string, kind: 'MARKET' | 'SERVICE', payload: Record<string, unknown>, now: Date) {
    return this.prisma.chatMarketDraft.create({
      data: { chatId, userId, kind, payload: payload as Prisma.InputJsonValue, expiresAt: new Date(now.getTime() + DRAFT_TTL_MS) },
      select: { id: true },
    });
  }

  /** The catalogue products among the lines, in the same order: by id or slug, else by their exact name. */
  private async catalogueOf(lines: QuoteLineArg[]) {
    const names = lines.map((l) => l.name);
    const keys = lines.map((l) => l.itemId).filter((k): k is string => !!k);
    const rows = await this.prisma.item.findMany({
      where: { isActive: true, OR: [...(keys.length ? [{ id: { in: keys } }, { slug: { in: keys } }] : []), { nameAr: { in: names } }, { name: { in: names } }] },
      select: { id: true, slug: true, name: true, nameAr: true, categoryId: true, category: { select: { name: true, nameAr: true } } },
      take: 100,
    });
    return lines.map((l) => rows.find((r) => l.itemId && (r.id === l.itemId || r.slug === l.itemId)) ?? rows.find((r) => r.nameAr === l.name || r.name === l.name) ?? null);
  }

  async prepareQuote(chatId: string, userId: string, args: any, now = new Date()) {
    const said = cleanQuoteLines(args.lines);
    if (!said.length) return { ok: false, needs: ['lines'], message: 'اسأل العميل عن اسم كل قطعة والكمية.' };
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { countryCode: true } });
    const countries = await this.enabledCountries();
    const countryCode = cleanCountry(args.countryCode, user?.countryCode);
    if (!countryCode || !countries.some((c) => c.code === countryCode)) {
      return { ok: false, needs: ['countryCode'], countries: countries.map((c) => ({ code: c.code, name: c.nameAr })), message: 'اسأل العميل القطعة هتتسلّم في أنهي دولة.' };
    }
    const known = await this.catalogueOf(said);
    // A product of the catalogue goes by its own name: what the customer approves is what traders receive.
    const lines = said.map((l, i) => ({ ...l, name: known[i]?.nameAr || known[i]?.name || l.name }));
    // One product of the catalogue: its name, pictures and category come from there, so nothing is asked about it.
    const only = lines.length === 1 ? known[0] : null;
    let categoryId: string | undefined;
    const hint = known.every(Boolean) ? 'unknown' : typeof args.category === 'string' ? args.category.trim() : '';
    if (!hint) {
      const top = await this.prisma.category.findMany({ where: { isActive: true, parentId: null }, select: { nameAr: true, name: true }, take: 40 });
      return { ok: false, needs: ['category'], categories: top.map((c) => c.nameAr || c.name), message: 'اسأل العميل القطعة تبع أنهي قسم، ولو مش عارف ابعت category = "unknown".' };
    }
    if (hint.toLowerCase() !== 'unknown') {
      const cats = await this.prisma.category.findMany({ where: { isActive: true }, select: { id: true, name: true, nameAr: true } });
      const pick = pickByName(hint, cats.map((c) => ({ id: c.id, names: [c.nameAr ?? '', c.name].filter(Boolean) })));
      if (!pick) {
        return { ok: false, needs: ['category'], message: 'القسم مش واضح: اعرض على العميل أقرب أقسام من list_categories أو ابعت "unknown".' };
      }
      categoryId = pick.id;
    }
    const images = args.useChatPhotos === false ? [] : await this.chatPhotos(chatId, now);
    const description = typeof args.description === 'string' ? args.description.trim().slice(0, 2000) || undefined : undefined;
    const payload = {
      ...(only
        ? { storeItemId: only.id, quantity: lines[0].quantity, customerNote: [lines[0].partNumber, lines[0].notes, description].filter(Boolean).join('\n').slice(0, 1000) || undefined }
        : { lines: lines.map(({ itemId: _itemId, ...l }, i) => ({ kind: 'PART', ...l, categoryId: known[i]?.categoryId ?? undefined })), description }),
      countryCode,
      city: typeof args.city === 'string' ? args.city.trim().slice(0, 100) || undefined : undefined,
      categoryId,
      images: images.length ? images : undefined,
      acceptUsed: args.acceptUsed === true,
      source: 'WHATSAPP',
    };
    const draft = await this.saveDraft(chatId, userId, 'MARKET', payload, now);
    return {
      ok: true,
      draftId: draft.id,
      summary: {
        lines: lines.map((l) => `${l.name}${l.quantity > 1 ? ` × ${l.quantity}` : ''}${l.brand ? ` (${l.brand})` : ''}`),
        country: countries.find((c) => c.code === countryCode)?.nameAr ?? countryCode,
        city: payload.city ?? null,
        category: categoryId ? hint : (only?.category?.nameAr ?? only?.category?.name ?? 'غير محدد'),
        photos: images.length,
        acceptUsed: payload.acceptUsed,
      },
      next: 'اعرض الملخص ده على العميل واسأله "أنشر الطلب؟". لو وافق صراحة استخدم confirm_quote_request بنفس draftId.',
    };
  }

  /**
   * Source of a request posted from WhatsApp: the tag (#QR-… / #REF-… / #C-…) a wa.me link
   * pre-filled in the customer's first messages, else plain WHATSAPP. Best effort.
   */
  private async recordWhatsAppSource(chatId: string, requestId: string): Promise<void> {
    try {
      const attribution = this.moduleRef.get(AttributionService, { strict: false });
      const rows = await this.prisma.whatsAppMessage.findMany({
        where: { direction: 'IN', conversation: { chatId } },
        orderBy: { createdAt: 'asc' },
        take: 20,
        select: { body: true },
      });
      await attribution.recordRequest(requestId, firstWhatsAppTag(rows) ?? { utmSource: 'whatsapp' }, 'WHATSAPP');
    } catch (err) {
      this.logger.warn(`WhatsApp request source not saved: ${(err as Error)?.message}`);
    }
  }

  async confirmQuote(chatId: string, userId: string, args: any, siteUrl: string, now = new Date()) {
    const draft = await this.draftFor(chatId, userId, 'MARKET', args.draftId, now);
    const state = draftUsable(draft && draft.kind === 'MARKET' && draft.userId === userId ? draft : null, chatId, now);
    if (state !== 'OK') return { ok: false, code: state, message: state === 'POSTED' ? 'الطلب ده اتنشر قبل كده.' : 'المسودة مش موجودة أو انتهت: جهّز الطلب من جديد.' };
    if (!(await this.customerConfirmedSince(chatId, draft!.createdAt))) return MarketChatToolsService.ASK_FIRST;
    const claimed = await this.prisma.chatMarketDraft.updateMany({ where: { id: draft!.id, postedAt: null }, data: { postedAt: now } });
    if (claimed.count !== 1) return { ok: false, code: 'POSTED', message: 'الطلب ده اتنشر قبل كده.' };
    try {
      const created = await this.market.createRequest(userId, draft!.payload as any, now);
      await this.prisma.chatMarketDraft.update({ where: { id: draft!.id }, data: { postedId: created.id } });
      await this.recordWhatsAppSource(chatId, created.id);
      return {
        ok: true,
        reference: created.reference,
        tradersNotified: created.tradersNotified,
        link: `${siteUrl}/market/requests/${created.id}`,
        next: 'قول للعميل إن الطلب اتنشر ورقمه، والعروض هتوصله إشعارات، ويقدر يقارنها من الرابط.',
      };
    } catch (err) {
      // Not posted: the draft can be confirmed again after fixing the problem.
      await this.prisma.chatMarketDraft.update({ where: { id: draft!.id }, data: { postedAt: null } }).catch(() => undefined);
      throw err;
    }
  }

  /** ServiceJobsService is resolved lazily (ProvidersModule does not export it; no module import cycle). */
  private serviceJobs(): Pick<ServiceJobsService, 'createJob' | 'listMyJobs'> | null {
    try {
      return this.moduleRef.get(ServiceJobsService, { strict: false });
    } catch (err) {
      this.logger.warn(`ServiceJobsService unavailable: ${(err as Error).message}`);
      return null;
    }
  }

  async prepareJob(chatId: string, userId: string, args: any, now = new Date()) {
    const title = typeof args.title === 'string' ? args.title.trim().slice(0, 200) : '';
    if (title.length < 2) return { ok: false, needs: ['title'], message: 'اسأل العميل عن المشكلة في سطر.' };
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { countryCode: true } });
    const countries = await this.enabledCountries();
    const countryCode = cleanCountry(args.countryCode, user?.countryCode);
    if (!countryCode || !countries.some((c) => c.code === countryCode)) {
      return { ok: false, needs: ['countryCode'], countries: countries.map((c) => ({ code: c.code, name: c.nameAr })) };
    }
    const services = await listActiveServiceCategories(this.prisma, countryCode);
    const pick = pickByName(
      typeof args.service === 'string' ? args.service : undefined,
      services.map((s: any) => ({ id: s.id, names: [s.nameAr, s.nameEn].filter(Boolean) })),
    );
    if (!pick) return { ok: false, needs: ['service'], services: services.map((s: any) => s.nameAr), message: 'اسأل العميل نوع الخدمة من القايمة دي.' };
    const images = args.useChatPhotos === false ? [] : (await this.chatPhotos(chatId, now)).slice(0, 6);
    const payload = {
      categoryId: pick.id,
      title,
      description: typeof args.description === 'string' ? args.description.trim().slice(0, 4000) || undefined : undefined,
      brand: typeof args.brand === 'string' ? args.brand.trim().slice(0, 100) || undefined : undefined,
      countryCode,
      city: typeof args.city === 'string' ? args.city.trim().slice(0, 100) || undefined : undefined,
      urgent: args.urgent === true,
      preferredTime: typeof args.preferredTime === 'string' ? args.preferredTime.trim().slice(0, 200) || undefined : undefined,
      images: images.length ? images : undefined,
      // service-jobs accepts APP | WEB only (no WHATSAPP source yet): see docs/OPEN_MARKET.md «WhatsApp bot».
      source: 'WEB',
    };
    const draft = await this.saveDraft(chatId, userId, 'SERVICE', payload, now);
    const serviceName = services.find((s: any) => s.id === pick.id)?.nameAr;
    return {
      ok: true,
      draftId: draft.id,
      summary: { title, service: serviceName, country: countries.find((c) => c.code === countryCode)?.nameAr, city: payload.city ?? null, urgent: payload.urgent, photos: images.length },
      next: 'اعرض الملخص واسأل العميل "أنشر الطلب للفنيين؟". لو وافق صراحة استخدم confirm_technician_request بنفس draftId.',
    };
  }

  async confirmJob(chatId: string, userId: string, args: any, siteUrl: string, now = new Date()) {
    const jobs = this.serviceJobs();
    if (!jobs) return { ok: false, code: 'UNAVAILABLE', message: 'خدمة طلب الفني مش متاحة دلوقتي من الواتساب: ابعت للعميل رابط الموقع.', link: `${siteUrl}/technicians/request` };
    const draft = await this.draftFor(chatId, userId, 'SERVICE', args.draftId, now);
    const state = draftUsable(draft && draft.kind === 'SERVICE' && draft.userId === userId ? draft : null, chatId, now);
    if (state !== 'OK') return { ok: false, code: state, message: state === 'POSTED' ? 'الطلب ده اتنشر قبل كده.' : 'المسودة مش موجودة أو انتهت: جهّز الطلب من جديد.' };
    if (!(await this.customerConfirmedSince(chatId, draft!.createdAt))) return MarketChatToolsService.ASK_FIRST;
    const claimed = await this.prisma.chatMarketDraft.updateMany({ where: { id: draft!.id, postedAt: null }, data: { postedAt: now } });
    if (claimed.count !== 1) return { ok: false, code: 'POSTED', message: 'الطلب ده اتنشر قبل كده.' };
    try {
      const job = await jobs.createJob(userId, draft!.payload as any, now);
      await this.prisma.chatMarketDraft.update({ where: { id: draft!.id }, data: { postedId: job.id } });
      return { ok: true, reference: job.reference, providersNotified: job.providersNotified, link: `${siteUrl}/technicians/jobs/${job.id}` };
    } catch (err) {
      await this.prisma.chatMarketDraft.update({ where: { id: draft!.id }, data: { postedAt: null } }).catch(() => undefined);
      throw err;
    }
  }

  /** «حالة طلباتي»: the last 5 quote requests (offers, best price) and the last 5 technician jobs. */
  async myRequests(userId: string, siteUrl: string) {
    const [requests, jobs] = await Promise.all([
      this.market.listMyRequests(userId, { page: 1, limit: 5 } as any),
      this.serviceJobs()?.listMyJobs(userId, { page: 1, limit: 5 }).catch(() => null) ?? Promise.resolve(null),
    ]);
    const STATUS_AR: Record<string, string> = { OPEN: 'مفتوح', CLOSED: 'مغلق', EXPIRED: 'منتهي', CANCELLED: 'ملغي' };
    return {
      linked: true,
      quoteRequests: requests.items.map((r: any) => ({
        reference: r.reference,
        title: r.title,
        status: STATUS_AR[r.status] ?? r.status,
        offers: r.offersCount,
        bestPrice: r.bestPrice === null ? null : Number(r.bestPrice),
        currency: r.country?.currency ?? null,
        link: `${siteUrl}/market/requests/${r.id}`,
      })),
      technicianJobs: (jobs?.items ?? []).map((j: any) => ({
        reference: j.reference,
        title: j.title,
        status: STATUS_AR[j.status] ?? j.status,
        offers: j.offersCount,
        link: `${siteUrl}/technicians/jobs/${j.id}`,
      })),
    };
  }
}
