import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, QuoteRequest, QuoteRequestItem, QuoteRequestStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { WhatsAppOutboxService } from '../whatsapp/whatsapp-outbox.service';
import { WHATSAPP_ENV, WhatsAppEnv } from '../whatsapp/whatsapp.env';
import { MIN_MARGIN_SETTING_KEY } from '../projects/project-quotes.service';
import { PaymentOptionsService } from '../settings/payment-options.service';
import {
  CreateQuoteRequestDto,
  QuoteAccessDto,
  QuoteRequestListQueryDto,
  SendQuoteDto,
  UpdateQuoteNotesDto,
  UpdateQuotePaymentDto,
  UpdateQuoteStatusDto,
} from './dto/quote-request.dto';
import {
  ORDER_STATUSES,
  PRICEABLE,
  canAdminMove,
  formatEgp,
  hashAccessToken,
  newAccessToken,
  newQuoteReference,
  normaliseReference,
  quoteMessage,
  quoteTotals,
  whatsappDigits,
} from './quote-request.util';

const DEFAULT_MIN_MARGIN_PERCENT = 10;
const DEFAULT_VALID_DAYS = 3;
export const QUOTE_MARGIN_BELOW_FLOOR_CODE = 'QUOTE_MARGIN_BELOW_FLOOR';

const isUniqueViolation = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

type RequestWithItems = QuoteRequest & { items: QuoteRequestItem[] };

const num = (d: Prisma.Decimal | null | undefined): number | null => (d == null ? null : Number(d));
const firstImage = (images: Prisma.JsonValue | null): string | null =>
  Array.isArray(images) && typeof images[0] === 'string' ? images[0] : null;

@Injectable()
export class QuoteRequestsService {
  private readonly logger = new Logger(QuoteRequestsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly outbox: WhatsAppOutboxService,
    private readonly paymentOptions: PaymentOptionsService,
    @Inject(WHATSAPP_ENV) private readonly whatsapp: WhatsAppEnv,
  ) {}

  // ─── Customer ───────────────────────────────────────────────────────────

  /**
   * Public: the cart becomes a request for the team to price. Lines are
   * snapshotted (name, photo) so the request survives catalog edits.
   */
  async submit(
    dto: CreateQuoteRequestDto,
    userId?: string,
  ): Promise<{ reference: string; token: string }> {
    if (dto.website && dto.website.trim()) {
      // A bot filled the hidden field: answer like a success, store nothing.
      this.logger.warn('Quote request honeypot filled; dropped');
      return { reference: newQuoteReference(), token: newAccessToken() };
    }

    // A deposit is only on offer while the team has deposits switched on.
    if (dto.paymentPreference === 'DEPOSIT' && !(await this.paymentOptions.getPaymentOptions()).depositEnabled) {
      throw new BadRequestException('الدفع بعربون مش متاح دلوقتي — اختار تحويل بنكي أو إنستاباي');
    }

    // The same item twice (two cart lines) becomes one line.
    const quantities = new Map<string, number>();
    for (const line of dto.items) {
      quantities.set(line.itemId, (quantities.get(line.itemId) ?? 0) + line.quantity);
    }
    const items = await this.prisma.item.findMany({
      where: { id: { in: [...quantities.keys()] }, isActive: true },
      select: { id: true, name: true, nameAr: true, images: true },
    });
    if (items.length !== quantities.size) {
      throw new BadRequestException('بعض المنتجات في السلة لم تعد متاحة — حدّث السلة وحاول تاني');
    }
    const byId = new Map(items.map((i) => [i.id, i]));
    const lines = [...quantities.entries()].map(([itemId, quantity], sortOrder) => {
      const item = byId.get(itemId)!;
      const image = firstImage(item.images);
      return {
        itemId,
        itemName: item.name,
        itemNameAr: item.nameAr,
        images: image ? [image] : Prisma.JsonNull,
        quantity,
        sortOrder,
      };
    });

    const token = newAccessToken();
    const data = {
      accessTokenHash: hashAccessToken(token),
      userId: userId ?? null,
      contactName: dto.contactName,
      phone: dto.phone,
      email: dto.email ?? null,
      governorate: dto.governorate,
      city: dto.city ?? null,
      address: dto.address,
      locationUrl: dto.locationUrl ?? null,
      notes: dto.notes ?? null,
      paymentPreference: dto.paymentPreference,
    };
    let created: QuoteRequest | null = null;
    for (let attempt = 0; attempt < 5 && !created; attempt++) {
      try {
        created = await this.prisma.quoteRequest.create({
          data: { ...data, reference: newQuoteReference(), items: { create: lines } },
        });
      } catch (err) {
        if (!isUniqueViolation(err)) throw err; // reference collision: draw again
      }
    }
    if (!created) throw new Error('could not allocate a quote request reference');

    const units = lines.reduce((n, l) => n + l.quantity, 0);
    await this.notifications
      .create({
        type: 'QUOTE_REQUEST_SUBMITTED',
        title: 'طلب عرض سعر جديد',
        message: `${created.contactName} (${created.governorate}) — ${lines.length} صنف / ${units} قطعة — ${created.reference}`,
        link: `/dashboard/quote-requests/${created.id}`,
        metadata: { quoteRequestId: created.id },
      })
      .catch((err) => this.logger.error(`Quote request notification failed: ${(err as Error).message}`));

    return { reference: created.reference, token };
  }

  /** The customer's view: never the team's costs, sources or notes. */
  async view(access: QuoteAccessDto, userId?: string, now = new Date()) {
    return this.customerView(await this.resolve(access, userId), now);
  }

  async mine(userId: string) {
    const rows = await this.prisma.quoteRequest.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { items: { orderBy: { sortOrder: 'asc' } } },
    });
    return rows.map((r) => {
      const view = this.customerView(r);
      return {
        id: r.id,
        reference: r.reference,
        status: r.status,
        createdAt: r.createdAt,
        lineCount: r.items.length,
        total: view.total,
        expired: view.expired,
      };
    });
  }

  async accept(access: QuoteAccessDto, userId?: string, now = new Date()) {
    const request = await this.resolve(access, userId);
    if (request.status !== 'QUOTED') throw new ConflictException('العرض مش متاح للموافقة دلوقتي');
    if (request.validUntil && request.validUntil < now) {
      throw new ConflictException('انتهت صلاحية العرض — كلّمنا ونحدّث لك الأسعار');
    }
    const updated = await this.moveFrom(request.id, 'QUOTED', { status: 'ACCEPTED', respondedAt: now, statusChangedAt: now });
    await this.tellAdmins(updated, 'وافق العميل على عرض السعر');
    return this.customerView(updated, now);
  }

  /** Declining a quote, or withdrawing a request that has not been priced yet. */
  async decline(access: QuoteAccessDto & { reason?: string }, userId?: string, now = new Date()) {
    const request = await this.resolve(access, userId);
    let updated: RequestWithItems;
    if (request.status === 'QUOTED') {
      updated = await this.moveFrom(request.id, 'QUOTED', {
        status: 'DECLINED',
        respondedAt: now,
        declineReason: access.reason ?? null,
        statusChangedAt: now,
      });
      await this.tellAdmins(updated, 'رفض العميل عرض السعر');
    } else if (request.status === 'NEW') {
      updated = await this.moveFrom(request.id, 'NEW', {
        status: 'CANCELLED',
        cancelReason: access.reason ?? 'ألغاه العميل',
        statusChangedAt: now,
      });
      await this.tellAdmins(updated, 'ألغى العميل طلب عرض السعر');
    } else {
      throw new ConflictException('مينفعش تلغي الطلب في المرحلة دي — كلّمنا');
    }
    return this.customerView(updated, now);
  }

  // ─── Team ───────────────────────────────────────────────────────────────

  async list(query: QuoteRequestListQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const search = query.search?.trim();
    const where: Prisma.QuoteRequestWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(search
        ? {
            OR: [
              { reference: { contains: search } },
              { contactName: { contains: search } },
              { phone: { contains: search.replace(/\D/g, '') || search } },
            ],
          }
        : {}),
    };
    const [rows, total, grouped] = await Promise.all([
      this.prisma.quoteRequest.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { items: true },
      }),
      this.prisma.quoteRequest.count({ where }),
      this.prisma.quoteRequest.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);
    const counts = Object.fromEntries(grouped.map((g) => [g.status, g._count._all]));
    return {
      data: rows.map((r) => {
        const totals = this.totals(r);
        return {
          id: r.id,
          reference: r.reference,
          status: r.status,
          contactName: r.contactName,
          phone: r.phone,
          governorate: r.governorate,
          paymentPreference: r.paymentPreference,
          lineCount: r.items.length,
          units: r.items.reduce((n, i) => n + i.quantity, 0),
          total: totals.complete ? totals.total : null,
          paid: r.paidAt != null,
          createdAt: r.createdAt,
          statusChangedAt: r.statusChangedAt,
        };
      }),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
      counts,
    };
  }

  async adminDetail(id: string) {
    return this.adminView(await this.load(id));
  }

  /**
   * Prices every line and sends the quote: status QUOTED, the customer's
   * page shows the prices, and the customer gets it on WhatsApp when they
   * already have a chat with the business number (else the team sends the
   * returned text by hand).
   */
  async sendQuote(id: string, dto: SendQuoteDto, adminId: string, now = new Date()) {
    const request = await this.load(id);
    if (!PRICEABLE.includes(request.status)) {
      throw new ConflictException('الطلب اتوافق عليه أو اتقفل — مينفعش يتسعّر تاني');
    }
    const byId = new Map(dto.lines.map((l) => [l.id, l]));
    if (byId.size !== dto.lines.length || request.items.some((i) => !byId.has(i.id)) || byId.size !== request.items.length) {
      throw new BadRequestException('لازم تسعّر كل أصناف الطلب');
    }

    const totals = quoteTotals(
      request.items.map((i) => ({
        quantity: i.quantity,
        unitPrice: byId.get(i.id)!.unitPrice,
        unitCost: byId.get(i.id)!.unitCost ?? null,
      })),
      dto.shippingFee,
    );
    const floor = await this.minMarginPercent();
    if (totals.marginPercent != null && totals.marginPercent < floor && !dto.confirmLowMargin) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        code: QUOTE_MARGIN_BELOW_FLOOR_CODE,
        message: `الهامش ${totals.marginPercent.toFixed(1)}% أقل من الحد الأدنى ${floor}% — أكّد لو ده مقصود`,
        floor,
        margin: totals.marginPercent,
      });
    }

    const validUntil = new Date(now.getTime() + (dto.validDays ?? DEFAULT_VALID_DAYS) * 86_400_000);
    await this.prisma.$transaction(async (tx) => {
      // Guarded on the status we read, so a customer's accept racing a re-price loses cleanly.
      const moved = await tx.quoteRequest.updateMany({
        where: { id, status: request.status },
        data: {
          status: 'QUOTED',
          shippingFee: dto.shippingFee,
          deliveryDays: dto.deliveryDays ?? null,
          validUntil,
          customerNote: dto.customerNote ?? null,
          ...(dto.adminNotes !== undefined ? { adminNotes: dto.adminNotes } : {}),
          quotedAt: now,
          quotedById: adminId,
          respondedAt: null,
          declineReason: null,
          statusChangedAt: now,
        },
      });
      if (moved.count !== 1) throw new ConflictException('الطلب اتغيّر — حدّث الصفحة');
      for (const line of dto.lines) {
        await tx.quoteRequestItem.update({
          where: { id: line.id },
          data: { unitPrice: line.unitPrice, unitCost: line.unitCost ?? null, sourceNote: line.sourceNote ?? null },
        });
      }
    });

    const updated = await this.load(id);
    const whatsappQueued = await this.queueWhatsApp(updated);
    if (updated.userId) {
      await this.notifications
        .create({
          userId: updated.userId,
          type: 'QUOTE_REQUEST_ANSWERED',
          title: 'عرض السعر جاهز',
          message: `عرض سعر طلبك ${updated.reference}: ${formatEgp(totals.total)}`,
          link: `/quote/track?ref=${updated.reference}`,
          metadata: { quoteRequestId: updated.id },
        })
        .catch((err) => this.logger.error(`Quote notification failed: ${(err as Error).message}`));
    }
    return { ...this.adminView(updated), whatsappQueued };
  }

  async updateStatus(id: string, dto: UpdateQuoteStatusDto, now = new Date()) {
    const request = await this.load(id);
    if (!canAdminMove(request.status, dto.status)) {
      throw new ConflictException(`مينفعش الطلب ينتقل من ${request.status} إلى ${dto.status}`);
    }
    if (dto.status === 'ACCEPTED' && request.validUntil && request.validUntil < now) {
      throw new ConflictException('العرض منتهي — سعّره تاني قبل الموافقة');
    }
    const updated = await this.moveFrom(id, request.status, {
      status: dto.status,
      statusChangedAt: now,
      ...(dto.status === 'ACCEPTED' ? { respondedAt: now } : {}),
      ...(dto.status === 'CANCELLED' ? { cancelReason: dto.reason ?? null } : {}),
    });
    return this.adminView(updated);
  }

  async updatePayment(id: string, dto: UpdateQuotePaymentDto, now = new Date()) {
    const request = await this.load(id);
    if (dto.paid && !ORDER_STATUSES.includes(request.status)) {
      throw new ConflictException('سجّل الدفع بعد موافقة العميل على العرض');
    }
    const updated = await this.prisma.quoteRequest.update({
      where: { id },
      data: { paidAt: dto.paid ? (request.paidAt ?? now) : null },
      include: { items: { orderBy: { sortOrder: 'asc' } } },
    });
    return this.adminView(updated);
  }

  async updateNotes(id: string, dto: UpdateQuoteNotesDto) {
    await this.load(id);
    const updated = await this.prisma.quoteRequest.update({
      where: { id },
      data: { adminNotes: dto.adminNotes ?? null },
      include: { items: { orderBy: { sortOrder: 'asc' } } },
    });
    return this.adminView(updated);
  }

  // ─── Internals ──────────────────────────────────────────────────────────

  private async load(id: string): Promise<RequestWithItems> {
    const request = await this.prisma.quoteRequest.findUnique({
      where: { id },
      include: { items: { orderBy: { sortOrder: 'asc' } } },
    });
    if (!request) throw new NotFoundException('طلب عرض السعر غير موجود');
    return request;
  }

  /** Every miss is the same 404, so a guess learns nothing about which part was wrong. */
  private async resolve(access: QuoteAccessDto, userId?: string): Promise<RequestWithItems> {
    const include = { items: { orderBy: { sortOrder: 'asc' as const } } };
    let request: RequestWithItems | null = null;
    if (access.token) {
      request = await this.prisma.quoteRequest.findUnique({
        where: { accessTokenHash: hashAccessToken(access.token) },
        include,
      });
    } else if (access.reference && access.phone) {
      const found = await this.prisma.quoteRequest.findUnique({
        where: { reference: normaliseReference(access.reference) },
        include,
      });
      request = found && found.phone === access.phone ? found : null;
    } else if (access.id && userId) {
      const found = await this.prisma.quoteRequest.findUnique({ where: { id: access.id }, include });
      request = found && found.userId === userId ? found : null;
    }
    if (!request) throw new NotFoundException('مش لاقيين طلب بالبيانات دي');
    return request;
  }

  private async moveFrom(
    id: string,
    from: QuoteRequestStatus,
    data: Prisma.QuoteRequestUpdateManyMutationInput,
  ): Promise<RequestWithItems> {
    const moved = await this.prisma.quoteRequest.updateMany({ where: { id, status: from }, data });
    if (moved.count !== 1) throw new ConflictException('الطلب اتغيّر — حدّث الصفحة');
    return this.load(id);
  }

  private totals(r: RequestWithItems) {
    return quoteTotals(
      r.items.map((i) => ({ quantity: i.quantity, unitPrice: num(i.unitPrice), unitCost: num(i.unitCost) })),
      num(r.shippingFee),
    );
  }

  private customerView(r: RequestWithItems, now = new Date()) {
    const priced = r.status !== 'NEW';
    const totals = this.totals(r);
    const expired = r.status === 'QUOTED' && r.validUntil != null && r.validUntil < now;
    return {
      id: r.id,
      reference: r.reference,
      status: r.status,
      createdAt: r.createdAt,
      contactName: r.contactName,
      phone: r.phone,
      governorate: r.governorate,
      city: r.city,
      address: r.address,
      paymentPreference: r.paymentPreference,
      notes: r.notes,
      items: r.items.map((i) => {
        const unitPrice = priced ? num(i.unitPrice) : null;
        return {
          id: i.id,
          itemId: i.itemId,
          name: i.itemName,
          nameAr: i.itemNameAr,
          image: firstImage(i.images),
          quantity: i.quantity,
          unitPrice,
          lineTotal: unitPrice == null ? null : Math.round(unitPrice * 100 * i.quantity) / 100,
        };
      }),
      subtotal: priced && totals.complete ? totals.subtotal : null,
      shippingFee: priced && totals.complete ? totals.shippingFee : null,
      total: priced && totals.complete ? totals.total : null,
      deliveryDays: priced ? r.deliveryDays : null,
      validUntil: priced ? r.validUntil : null,
      customerNote: priced ? r.customerNote : null,
      quotedAt: r.quotedAt,
      respondedAt: r.respondedAt,
      paid: r.paidAt != null,
      expired,
      canAccept: r.status === 'QUOTED' && !expired,
      canDecline: r.status === 'QUOTED' || r.status === 'NEW',
    };
  }

  private adminView(r: RequestWithItems) {
    const totals = this.totals(r);
    const link = this.trackLink(r.reference);
    const message = totals.complete
      ? quoteMessage({
          contactName: r.contactName,
          reference: r.reference,
          lines: r.items.map((i) => ({
            name: i.itemNameAr || i.itemName,
            quantity: i.quantity,
            unitPrice: num(i.unitPrice)!,
          })),
          shippingFee: totals.shippingFee,
          total: totals.total,
          deliveryDays: r.deliveryDays,
          validUntil: r.validUntil,
          customerNote: r.customerNote,
          link,
        })
      : null;
    return {
      ...r,
      accessTokenHash: undefined,
      shippingFee: num(r.shippingFee),
      items: r.items.map((i) => ({
        ...i,
        image: firstImage(i.images),
        unitPrice: num(i.unitPrice),
        unitCost: num(i.unitCost),
      })),
      totals,
      customerLink: link,
      whatsappMessage: message,
      whatsappUrl: message
        ? `https://wa.me/${whatsappDigits(r.phone)}?text=${encodeURIComponent(message)}`
        : `https://wa.me/${whatsappDigits(r.phone)}`,
    };
  }

  private trackLink(reference: string): string {
    return `${this.whatsapp.clientUrl}/quote/track?ref=${reference}`;
  }

  /** Queues the quote on WhatsApp when the customer already chats with the business number. */
  private async queueWhatsApp(r: RequestWithItems): Promise<boolean> {
    if (!this.whatsapp.enabled) return false;
    try {
      const conversation = await this.prisma.whatsAppConversation.findFirst({
        where: {
          OR: [{ chatId: `${whatsappDigits(r.phone)}@c.us` }, { phone: whatsappDigits(r.phone) }],
          traderId: null,
        },
        select: { id: true },
      });
      const message = this.adminView(r).whatsappMessage;
      if (!conversation || !message) return false;
      await this.outbox.enqueue({ conversationId: conversation.id, kind: 'NOTIFICATION', body: message, proactive: true });
      return true;
    } catch (err) {
      this.logger.error(`Quote WhatsApp enqueue failed: ${(err as Error).message}`);
      return false;
    }
  }

  private async tellAdmins(r: RequestWithItems, title: string) {
    await this.notifications
      .create({
        type: 'QUOTE_REQUEST_ANSWERED',
        title,
        message: `${r.contactName} — ${r.reference}`,
        link: `/dashboard/quote-requests/${r.id}`,
        metadata: { quoteRequestId: r.id },
      })
      .catch((err) => this.logger.error(`Quote admin notification failed: ${(err as Error).message}`));
  }

  /** Margin floor, clamped to [0, 100] so a bad setting cannot block every quote. */
  private async minMarginPercent(): Promise<number> {
    const setting = await this.prisma.systemSetting.findUnique({ where: { key: MIN_MARGIN_SETTING_KEY } });
    const raw = setting ? parseFloat(setting.value) : DEFAULT_MIN_MARGIN_PERCENT;
    if (!Number.isFinite(raw)) return DEFAULT_MIN_MARGIN_PERCENT;
    return Math.min(100, Math.max(0, raw));
  }
}
