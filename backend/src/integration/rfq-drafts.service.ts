import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OpenMarketService, traderContactCard } from '../open-market/open-market.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AccountLinkService } from './account-link.service';
import { CreateRfqDraftDto } from './dto/integration.dto';

type Client = { id: string; name: string };

const pickContact = (c: { phone: string | null; whatsapp: string | null; whatsappUrl: string | null }) => ({ phone: c.phone, whatsapp: c.whatsapp, whatsappUrl: c.whatsappUrl });

/** RFQ drafts on behalf of a linked buyer. The buyer still publishes and chooses (docs/OPEN_MARKET.md). */
@Injectable()
export class RfqDraftsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly market: OpenMarketService,
    private readonly links: AccountLinkService,
    private readonly notifications: NotificationsService,
  ) {}

  private view(r: { id: string; reference: string; status: string }, externalRef: string, replay: boolean) {
    const base = process.env.FRONTEND_CLIENT_URL?.trim() || 'https://montralift.com';
    return { id: r.id, reference: r.reference, status: r.status, externalRef, idempotentReplay: replay, publishUrl: `${base}/market/requests/${r.id}` };
  }

  async create(client: Client, dto: CreateRfqDraftDto, now = new Date()) {
    const existing = await this.prisma.integrationRfqOrigin.findUnique({
      where: { clientId_externalRef: { clientId: client.id, externalRef: dto.externalRef } },
      select: { partRequest: { select: { id: true, reference: true, status: true } } },
    });
    if (existing) return this.view(existing.partRequest, dto.externalRef, true);

    const link = await this.links.requireActive(client.id, dto.externalTenantId, dto.externalUserId);
    try {
      const created = await this.market.createRequest(
        link.userId,
        {
          title: dto.title,
          description: dto.notes,
          countryCode: dto.countryCode.toUpperCase(),
          regionId: dto.regionId,
          city: dto.city,
          source: 'WEB',
          lines: dto.lines.map((l) => ({ kind: 'PART', name: l.name, quantity: l.quantity ?? 1, partNumber: l.partNumber, brand: l.brand, unit: l.unit, notes: l.notes })),
        } as never,
        now,
        { draft: { clientId: client.id, linkId: link.id, externalTenantId: dto.externalTenantId, externalRef: dto.externalRef } },
      );
      await this.notifications
        .create({
          userId: link.userId,
          type: 'SYSTEM_ALERT',
          title: 'طلب تسعير جاهز للنشر',
          message: `«${client.name}» جهّز لك طلب تسعير (${dto.lines.length} بند). راجعه وانشره ليصل للتجار.`,
          link: `/market/requests/${created.id}`,
          metadata: { partRequestId: created.id, kind: 'RFQ_DRAFT' },
        })
        .catch(() => undefined);
      return this.view({ id: created.id, reference: created.reference, status: 'DRAFT' }, dto.externalRef, false);
    } catch (err) {
      // A concurrent call with the same externalRef won the unique index: answer with its draft.
      const again = await this.prisma.integrationRfqOrigin.findUnique({
        where: { clientId_externalRef: { clientId: client.id, externalRef: dto.externalRef } },
        select: { partRequest: { select: { id: true, reference: true, status: true } } },
      });
      if (again) return this.view(again.partRequest, dto.externalRef, true);
      if (err instanceof ConflictException) throw err;
      throw err;
    }
  }

  /** Status + offers summary. Trader contact only for offers THIS buyer already revealed (same rule as the site). */
  async get(client: Client, id: string, now = new Date()) {
    const origin = await this.prisma.integrationRfqOrigin.findFirst({
      where: { partRequestId: id, clientId: client.id },
      select: { externalRef: true, linkId: true },
    });
    if (!origin) throw new NotFoundException('RFQ not found');
    const r = await this.prisma.partRequest.findUnique({
      where: { id },
      select: {
        id: true, reference: true, status: true, userId: true, expiresAt: true, lineCount: true, countryCode: true,
        country: { select: { currency: true } },
        offers: {
          where: { status: 'ACTIVE', hiddenAt: null },
          orderBy: { minPrice: 'asc' },
          select: {
            id: true, minPrice: true, currency: true, deliveryDays: true, montraBranded: true, validUntil: true,
            reveals: { select: { userId: true } },
            trader: { select: { companyName: true, phone: true, whatsappPhone: true, address: true, openingHours: true, countryRef: { select: { timezone: true } }, user: { select: { loginPhone: true, phone: true } } } },
          },
        },
      },
    });
    if (!r) throw new NotFoundException('RFQ not found');
    const totals = r.offers.map((o) => Number(o.minPrice));
    return {
      id: r.id,
      reference: r.reference,
      status: r.status,
      externalRef: origin.externalRef,
      expiresAt: r.expiresAt,
      lineCount: r.lineCount,
      currency: r.country.currency,
      offers: {
        count: r.offers.length,
        minTotal: totals.length ? Math.min(...totals) : null,
        maxTotal: totals.length ? Math.max(...totals) : null,
        items: r.offers.map((o) => {
          const revealed = !o.montraBranded && o.reveals.some((x) => x.userId === r.userId);
          return {
            id: o.id,
            total: Number(o.minPrice),
            currency: o.currency ?? r.country.currency,
            deliveryDays: o.deliveryDays,
            validUntil: o.validUntil,
            contactRevealed: revealed,
            // Only after the buyer pressed «تواصل» on the site/app; Montra-branded offers never expose a trader.
            contact: revealed ? { companyName: o.trader.companyName, ...pickContact(traderContactCard(o.trader, now)) } : null,
          };
        }),
      },
    };
  }
}
