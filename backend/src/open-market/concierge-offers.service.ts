import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { track } from '../analytics/track';
import { PrismaService } from '../prisma/prisma.service';
import { OpenMarketService } from './open-market.service';
import { readMarketSettings } from './market-settings';
import { offerValidUntil } from './open-market.util';
import {
  FULFILMENT_STATUSES,
  canMoveFulfilment,
  conciergeEnabled,
  defaultMarginPercent,
  montraContact,
  priceConciergeOffer,
  weeklyShare,
  weeklyWindowStart,
  type FulfilmentStatus,
} from './concierge-offers';
import { ConciergeFulfilmentDto, ConciergeOfferDto } from './concierge-offers.dto';

const HOUR_MS = 3_600_000;
const MAX_REPORT_ROWS = 100_000;

const PRICING_MESSAGES: Record<string, string> = {
  NO_PRICE: 'The price must be a positive number',
  MARGIN_REQUIRED: 'Set a margin percent or a sell price (no default margin for this country)',
  SELL_BELOW_COST: 'The sell price is below the trader price',
  BAD_MARGIN: 'The margin percent is not valid',
};

/**
 * Manual concierge offers (item 3, docs/OPEN_MARKET.md «الكونسيرج اليدوي»): where the trader answered on
 * WhatsApp, an admin enters their price so the customer compares it like any other offer. Switch:
 * `market.concierge.enabled` per country. Admin only (controller); cost and margin never leave the admin API.
 */
@Injectable()
export class ConciergeOffersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly market: OpenMarketService,
  ) {}

  /** What the admin form needs for a country: is it on, the default margin, and whether a Montra number is set. */
  async status(countryCode: string) {
    const s = await readMarketSettings(this.prisma, true);
    return {
      countryCode,
      enabled: conciergeEnabled(s, countryCode),
      defaultMarginPercent: defaultMarginPercent(s, countryCode),
      montraContactSet: !!montraContact(s, countryCode),
    };
  }

  async addOffer(adminId: string, dto: ConciergeOfferDto, now = new Date()) {
    const request = await this.prisma.partRequest.findUnique({
      where: { id: dto.requestId },
      select: {
        id: true,
        userId: true,
        title: true,
        status: true,
        expiresAt: true,
        hiddenAt: true,
        lineCount: true,
        countryCode: true,
        country: { select: { currency: true, currencyDecimals: true } },
      },
    });
    if (!request) throw new NotFoundException('Request not found');
    const settings = await readMarketSettings(this.prisma, true);
    if (!conciergeEnabled(settings, request.countryCode)) {
      throw new ForbiddenException({ statusCode: 403, code: 'CONCIERGE_OFF', message: 'Manual concierge is off for this country' });
    }
    if (request.status !== 'OPEN' || request.expiresAt <= now || request.hiddenAt) throw new ConflictException('This request no longer accepts offers');
    // A lump price fits one item; per-line prices on a quote stay with the trader (signed link or app).
    if (request.lineCount > 1) {
      throw new BadRequestException({ statusCode: 400, code: 'MULTI_LINE_NOT_SUPPORTED', message: 'Concierge offers cover single-item requests; send the trader the reply link for a quote' });
    }

    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: dto.traderId },
      select: { id: true, userId: true, isActive: true, lightAt: true, countryCode: true, servedCountries: { select: { countryCode: true } } },
    });
    if (!trader || !trader.isActive) throw new NotFoundException('Trader not found');
    if (trader.userId === request.userId) throw new BadRequestException('A trader cannot offer on their own request');
    if (trader.countryCode !== request.countryCode && !trader.servedCountries.some((c) => c.countryCode === request.countryCode)) {
      throw new BadRequestException('The trader does not work in the request country');
    }
    // A registered trader has an app and a say: the admin confirms they agreed to have their price used.
    if (!trader.lightAt && dto.traderConsent !== true) {
      throw new BadRequestException({ statusCode: 400, code: 'CONSENT_REQUIRED', message: 'This trader is registered: confirm they agreed to have their price used' });
    }
    const already = await this.prisma.partOffer.findUnique({
      where: { requestId_traderId: { requestId: request.id, traderId: trader.id } },
      select: { id: true },
    });
    if (already) throw new ConflictException('This trader already has an offer on the request');

    const priced = priceConciergeOffer({
      display: dto.display,
      price: dto.price,
      sellPrice: dto.sellPrice,
      marginPercent: dto.marginPercent,
      defaultPercent: defaultMarginPercent(settings, request.countryCode),
      decimals: request.country.currencyDecimals,
    });
    if (priced.ok === false) {
      throw new BadRequestException({ statusCode: 400, code: priced.code, message: PRICING_MESSAGES[priced.code] ?? priced.code });
    }
    const branded = dto.display === 'MONTRA';
    const options = [{ label: '', price: priced.price }];
    const data = {
      requestId: request.id,
      traderId: trader.id,
      options: options as unknown as Prisma.InputJsonValue,
      minPrice: priced.price,
      currency: request.country.currency,
      isAgent: dto.isAgent ?? null,
      origin: dto.origin ?? null,
      warrantyMonths: dto.warrantyMonths ?? null,
      deliveryDays: dto.deliveryDays ?? null,
      note: dto.note ?? null,
      validUntil: offerValidUntil(dto.validHours ? new Date(now.getTime() + dto.validHours * HOUR_MS) : undefined, now),
      status: 'ACTIVE' as const,
      source: 'CONCIERGE',
      createdByAdminId: adminId,
      montraBranded: branded,
      costAmount: priced.cost,
      sellAmount: priced.sell,
      marginAmount: priced.margin,
    };
    let offer;
    try {
      offer = await this.prisma.$transaction(async (tx) => {
        const created = await tx.partOffer.create({ data });
        await tx.partRequest.update({ where: { id: request.id }, data: { offersCount: { increment: 1 } } });
        // The trader's row for this request: seen (no WhatsApp nudge), and the admin who invited them.
        await tx.partRequestDispatch.upsert({
          where: { requestId_traderId: { requestId: request.id, traderId: trader.id } },
          create: { requestId: request.id, traderId: trader.id, invitedById: adminId, notifyPending: false, seenAt: now, notifiedAt: now },
          update: { seenAt: now, declinedAt: null },
        });
        return created;
      });
    } catch (err) {
      if ((err as { code?: string })?.code === 'P2002') throw new ConflictException('This trader already has an offer on the request');
      throw err;
    }
    track('market.offer_sent', { countryCode: request.countryCode, props: { requestId: request.id, offerId: offer.id, optionCount: 1, source: 'CONCIERGE', montra: branded } });
    await this.market.announceOffer(
      { id: request.id, userId: request.userId, title: request.title, lineCount: request.lineCount },
      offer.id,
      options,
      request.country.currency,
      request.country.currencyDecimals,
      now,
      { priced: 1, of: 1 },
    );
    return offer;
  }

  /** Montra-fulfilled deals: who bought what from whom, cost, sell, margin and the fulfilment step. */
  async deals(status?: FulfilmentStatus | 'ACTIVE') {
    const where: Prisma.MarketDealWhereInput = {
      source: 'CONCIERGE',
      // Managed-market orders (payment + settlement) have their own queue: /admin/managed-market/deals.
      managed: false,
      fulfilmentStatus: status === 'ACTIVE' ? { in: ['PENDING_PICKUP', 'PICKED_UP'] } : status ?? { not: null },
    };
    const deals = await this.prisma.marketDeal.findMany({ where, orderBy: { answeredAt: 'desc' }, take: 300 });
    const uniq = (xs: Array<string | null>) => [...new Set(xs.filter((x): x is string => !!x))];
    const [requests, customers, traders] = await Promise.all([
      this.prisma.partRequest.findMany({ where: { id: { in: uniq(deals.map((d) => d.requestId)) } }, select: { id: true, reference: true, title: true } }),
      this.prisma.user.findMany({ where: { id: { in: uniq(deals.map((d) => d.userId)) } }, select: { id: true, name: true, loginPhone: true, phone: true } }),
      this.prisma.traderProfile.findMany({ where: { id: { in: uniq(deals.map((d) => d.traderId)) } }, select: { id: true, companyName: true, phone: true } }),
    ]);
    const byId = <T extends { id: string }>(xs: T[]) => new Map(xs.map((x) => [x.id, x]));
    const req = byId(requests);
    const cus = byId(customers);
    const trd = byId(traders);
    const num = (v: Prisma.Decimal | null) => (v === null ? null : Number(v));
    const rows = deals.map((d) => ({
      id: d.id,
      requestId: d.requestId,
      reference: (d.requestId && req.get(d.requestId)?.reference) || null,
      title: (d.requestId && req.get(d.requestId)?.title) || null,
      customer: cus.get(d.userId) ? { name: cus.get(d.userId)!.name, phone: cus.get(d.userId)!.loginPhone ?? cus.get(d.userId)!.phone } : null,
      trader: d.traderId && trd.get(d.traderId) ? { id: d.traderId, companyName: trd.get(d.traderId)!.companyName, phone: trd.get(d.traderId)!.phone } : null,
      currency: d.currency,
      costAmount: num(d.costAmount),
      sellAmount: num(d.sellAmount),
      marginAmount: num(d.marginAmount),
      fulfilmentStatus: d.fulfilmentStatus,
      fulfilmentNote: d.fulfilmentNote,
      fulfilmentUpdatedAt: d.fulfilmentUpdatedAt,
      answeredAt: d.answeredAt,
    }));
    // Money that is real: cancelled deals are left out.
    const totals: Record<string, { sell: number; cost: number; margin: number; deals: number }> = {};
    for (const r of rows) {
      if (r.fulfilmentStatus === 'CANCELLED' || !r.currency) continue;
      const t = (totals[r.currency] ??= { sell: 0, cost: 0, margin: 0, deals: 0 });
      t.sell += r.sellAmount ?? 0;
      t.cost += r.costAmount ?? 0;
      t.margin += r.marginAmount ?? 0;
      t.deals += 1;
    }
    for (const t of Object.values(totals)) {
      t.sell = Math.round(t.sell * 1000) / 1000;
      t.cost = Math.round(t.cost * 1000) / 1000;
      t.margin = Math.round(t.margin * 1000) / 1000;
    }
    return { items: rows, totals };
  }

  async updateFulfilment(id: string, adminId: string, dto: ConciergeFulfilmentDto, now = new Date()) {
    const deal = await this.prisma.marketDeal.findUnique({ where: { id }, select: { id: true, source: true, fulfilmentStatus: true, managed: true } });
    if (!deal || deal.source !== 'CONCIERGE' || !deal.fulfilmentStatus) throw new NotFoundException('Deal not found');
    // A managed order moves only through its own queue (it needs the payment check and books the trader payable).
    if (deal.managed) throw new ConflictException({ statusCode: 409, code: 'USE_MANAGED_QUEUE', message: 'This is a managed-market order: use the managed orders page' });
    if (!(FULFILMENT_STATUSES as readonly string[]).includes(dto.status) || !canMoveFulfilment(deal.fulfilmentStatus, dto.status)) {
      throw new BadRequestException({ statusCode: 400, code: 'FULFILMENT_STEP', message: `Cannot move from ${deal.fulfilmentStatus} to ${dto.status}` });
    }
    return this.prisma.marketDeal.update({
      where: { id },
      data: { fulfilmentStatus: dto.status, fulfilmentNote: dto.note ?? undefined, fulfilmentUpdatedAt: now, fulfilmentById: adminId },
    });
  }

  /** Weekly share of concierge offers (the trend of how much still depends on manual work) + the margin of the window. */
  async report(weeks = 12, countryCode?: string, now = new Date()) {
    const from = weeklyWindowStart(now, weeks);
    const rows = await this.prisma.partOffer.findMany({
      where: { createdAt: { gte: from }, ...(countryCode ? { request: { countryCode } } : {}) },
      select: { createdAt: true, source: true, montraBranded: true },
      take: MAX_REPORT_ROWS,
    });
    const deals = await this.prisma.marketDeal.findMany({
      where: { source: 'CONCIERGE', answeredAt: { gte: from }, fulfilmentStatus: { not: 'CANCELLED' }, ...(countryCode ? { countryCode } : {}) },
      select: { currency: true, sellAmount: true, marginAmount: true },
      take: MAX_REPORT_ROWS,
    });
    const margin: Record<string, { sell: number; margin: number; deals: number }> = {};
    for (const d of deals) {
      if (!d.currency) continue;
      const m = (margin[d.currency] ??= { sell: 0, margin: 0, deals: 0 });
      m.sell += Number(d.sellAmount ?? 0);
      m.margin += Number(d.marginAmount ?? 0);
      m.deals += 1;
    }
    for (const m of Object.values(margin)) {
      m.sell = Math.round(m.sell * 1000) / 1000;
      m.margin = Math.round(m.margin * 1000) / 1000;
    }
    return { weeks: weeklyShare(rows, now, weeks), margin };
  }
}
