import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { IntegrationOutboxService } from '../integration/integration-outbox.service';
import { traderDealReportsFor, traderReportOf } from './trader-deal-reports';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { t } from '../i18n/i18n';
import type { MessageKey } from '../i18n/messages/ar';
import { notifyUsed } from '../used-market/used-market.util';
import { VISIBLE_OFFER } from './open-market-admin.filters';
import { kpiWindow, num } from './open-market-admin.util';
import { batchHeadline, requestHeadline } from './market-text';
import { groupByBatch } from './market-batch';
import { notifyMarket } from './market-notify';
import { NOT_CANCELLED_DEAL, traderDealAmount } from './concierge-offers';
import { quietCountryCodes } from '../common/quiet-countries.util';
import { DealOutcome, NO_OFFERS_ASK_DELAY_MS, NO_REVEAL_ASK_WINDOW_MS, cleanDealAnswer, dealKpis, dealPromptDue, endedAt, isFinalOutcome, usedDealPromptDue } from './market-deals';
import { track } from '../analytics/track';
import { whatsappFallback } from '../notifications/whatsapp-fallback';
import { TEMPLATES } from './open-market.scheduler';

const BATCH = 50;

/** An ended request without a reveal past its asking window: never asked, stop looking at it. */
function isStaleNoReveal(r: { status: string; expiresAt: Date; closedAt: Date | null }, now: Date): boolean {
  const ended = endedAt(r, now);
  return !!ended && now.getTime() - ended.getTime() > NO_REVEAL_ASK_WINDOW_MS + NO_OFFERS_ASK_DELAY_MS;
}

const ERROR_KEYS: Record<string, MessageKey> = {
  UNKNOWN_OUTCOME: 'market.deal.err.amount',
  TRADER_REQUIRED: 'market.deal.err.trader',
  TRADER_NOT_REVEALED: 'market.deal.err.notRevealed',
  BAD_AMOUNT: 'market.deal.err.amount',
  NO_REVEAL_OUTCOME: 'market.deal.err.noRevealOutcome',
};

/**
 * Deal confirmation (docs/OPEN_MARKET.md «Deal confirmation»): the customer's
 * answer after a contact reveal (open market) or a used-listing reveal, the
 * prompts that ask for it (scheduler), the trader's confirmed deals and the
 * admin KPIs (GMV, conversion).
 */
@Injectable()
export class MarketDealsService {
  private readonly logger = new Logger(MarketDealsService.name);

  constructor(
    private readonly prisma: PrismaService,
    // Optional: unit tests build the service with the database alone.
    @Optional() private readonly outbox?: IntegrationOutboxService,
  ) {}

  private async locale(userId: string) {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { locale: true } });
    return u?.locale ?? 'ar';
  }

  private fail(locale: string, code: string): never {
    throw new BadRequestException({ statusCode: 400, code: `DEAL_${code}`, message: t(locale, ERROR_KEYS[code] ?? 'market.deal.err.amount') });
  }

  /** POST /market/requests/:id/deal — upsert of the one answer per request. */
  async answerRequest(userId: string, requestId: string, dto: { outcome: string; traderId?: string; amount?: number; sellerName?: string }, now = new Date()) {
    const locale = await this.locale(userId);
    const r = await this.prisma.partRequest.findFirst({
      where: { id: requestId, userId },
      select: {
        id: true,
        status: true,
        countryCode: true,
        country: { select: { currency: true, currencyDecimals: true } },
        offers: {
          where: { reveals: { some: { userId } }, ...VISIBLE_OFFER },
          select: { id: true, traderId: true },
        },
      },
    });
    if (!r) throw new NotFoundException('Request not found');
    // A cancelled request has nothing to ask (the customer withdrew it).
    if (r.status === 'CANCELLED') throw new ForbiddenException({ statusCode: 403, code: 'DEAL_NO_REVEAL', message: t(locale, 'market.deal.err.noReveal') });
    // No reveal: every ended request is still asked, with the answers that fit
    // (bought elsewhere / not yet / gave up — market-deals.NO_REVEAL_OUTCOMES).
    const noReveal = r.offers.length === 0;
    const clean = cleanDealAnswer(dto, r.offers.map((o) => o.traderId), r.country.currencyDecimals, { requireTrader: true, noReveal });
    if (clean.ok === false) this.fail(locale, clean.code);
    const offerId = clean.traderId ? r.offers.find((o) => o.traderId === clean.traderId)?.id ?? null : null;
    const data = {
      outcome: clean.outcome,
      traderId: clean.traderId,
      offerId,
      amount: clean.amount,
      currency: clean.amount != null ? r.country.currency : null,
      sellerName: clean.sellerName,
      answeredAt: now,
    };
    // The customer chose a Montra-fulfilled offer: that deal is Montra's record (price, margin, fulfilment), not an answer to change.
    const existing = await this.prisma.marketDeal.findUnique({ where: { requestId }, select: { source: true } });
    if (existing?.source === 'CONCIERGE') {
      throw new ConflictException({ statusCode: 409, code: 'DEAL_MONTRA', message: 'This deal is handled by Montra' });
    }
    const deal = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.marketDeal.upsert({
        where: { requestId },
        create: { market: 'OPEN', userId, requestId, countryCode: r.countryCode, ...data },
        update: data,
      });
      // The buyer's own system hears «اشتريت» (amount only: never which trader).
      if (clean.outcome === 'BOUGHT') {
        await this.outbox?.enqueueForRequest(
          tx,
          requestId,
          'deal.confirmed',
          { requestId, outcome: 'BOUGHT', amount: clean.amount ?? null, currency: clean.amount != null ? r.country.currency : null, confirmedAt: now.toISOString() },
          now,
        );
      }
      return saved;
    });
    track('deal.answered', { userId, countryCode: r.countryCode, props: { market: 'OPEN', outcome: clean.outcome, hasAmount: clean.amount != null, refId: requestId } });
    if (clean.outcome === 'BOUGHT' && clean.traderId) {
      // The trader sees «صفقة مؤكدة» on their history (in-app; a push routes to the request).
      await notifyMarket(this.prisma, { traderId: clean.traderId }, 'market.dealConfirmed', {}, `/dashboard/market/${requestId}`, { partRequestId: requestId });
    }
    return { ...deal, amount: deal.amount === null ? null : Number(deal.amount) };
  }

  /** POST /used/reveals/:revealId/deal — «اشتريت الإعلان ده؟» (one answer per listing and buyer). */
  async answerUsed(userId: string, revealId: string, dto: { outcome: string; amount?: number }, now = new Date()) {
    const locale = await this.locale(userId);
    const reveal = await this.prisma.usedContactReveal.findUnique({ where: { id: revealId } });
    if (!reveal || reveal.buyerUserId !== userId || !reveal.listingId) throw new NotFoundException('Contact not found');
    const l = await this.prisma.usedListing.findUnique({ where: { id: reveal.listingId }, select: { id: true, countryCode: true, currency: true, currencyDecimals: true } });
    if (!l) throw new NotFoundException('Listing not found');
    const clean = cleanDealAnswer(dto, [], l.currencyDecimals, { requireTrader: false });
    if (clean.ok === false) this.fail(locale, clean.code);
    const data = { outcome: clean.outcome, amount: clean.amount, currency: clean.amount != null ? l.currency : null, answeredAt: now };
    const deal = await this.prisma.marketDeal.upsert({
      where: { listingId_userId: { listingId: l.id, userId } },
      create: { market: 'USED', userId, listingId: l.id, sellerUserId: reveal.sellerUserId, countryCode: l.countryCode, ...data },
      update: data,
    });
    track('deal.answered', { userId, countryCode: l.countryCode, props: { market: 'USED', outcome: clean.outcome, hasAmount: clean.amount != null, refId: l.id } });
    return { ...deal, amount: deal.amount === null ? null : Number(deal.amount) };
  }

  /** GET /trader/market/deals — requests whose customer confirmed buying from me. */
  async traderDeals(traderId: string, q: { page?: number; limit?: number }) {
    const page = q.page ?? 1;
    const limit = Math.min(50, q.limit ?? 20);
    // A Montra deal Montra cancelled was never a sale for the trader.
    const where: Prisma.MarketDealWhereInput = { traderId, outcome: 'BOUGHT', ...NOT_CANCELLED_DEAL };
    const [rows, total] = await Promise.all([
      this.prisma.marketDeal.findMany({ where, orderBy: { answeredAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.marketDeal.count({ where }),
    ]);
    const requests = await this.prisma.partRequest.findMany({
      where: { id: { in: rows.map((r) => r.requestId).filter((x): x is string => !!x) } },
      select: { id: true, reference: true, title: true, lineCount: true },
    });
    const byId = new Map(requests.map((r) => [r.id, r]));
    return {
      items: rows.map((d) => ({
        requestId: d.requestId,
        request: d.requestId ? byId.get(d.requestId) ?? null : null,
        // A Montra deal's `amount` is the customer's (sell) price: the trader sees the price they quoted.
        amount: traderDealAmount(d),
        currency: d.currency,
        answeredAt: d.answeredAt,
      })),
      total,
      page,
      limit,
    };
  }

  // ── prompts (scheduler) ───────────────────────────────────────────────────

  /** «هل اشتريت؟»: 24 h after the first reveal, again at close/expiry (market-deals.dealPromptDue). */
  async promptRequests(now = new Date()): Promise<number> {
    // Quiet hours (22:00–08:00 in the request's country): asked in the morning.
    const quiet = await quietCountryCodes(this.prisma, now);
    const rows = await this.prisma.partRequest.findMany({
      where: {
        dealAskCount: { lt: 2 },
        ...(quiet.length ? { countryCode: { notIn: quiet } } : {}),
        status: { not: 'CANCELLED' },
        hiddenAt: null,
        // Every request that ended is asked (with or without a reveal), plus
        // open ones 24 h after their first reveal.
        OR: [
          { dealAskCount: 0, offers: { some: { reveals: { some: { createdAt: { lte: new Date(now.getTime() - 24 * 3_600_000) } } } } } },
          // Ended in the last 30 days (the window keeps old history out of the batch).
          { status: 'CLOSED', updatedAt: { gte: new Date(now.getTime() - 30 * 86_400_000) } },
          { status: 'EXPIRED', offers: { some: {} }, updatedAt: { gte: new Date(now.getTime() - 30 * 86_400_000) } },
          // Expired without any offer: asked a day later (after the «repost?» notice), so
          // those rows never sit in the batch waiting.
          {
            status: 'EXPIRED',
            offers: { none: {} },
            expiresAt: { lte: new Date(now.getTime() - NO_OFFERS_ASK_DELAY_MS) },
            updatedAt: { gte: new Date(now.getTime() - 30 * 86_400_000) },
          },
          { status: 'OPEN', expiresAt: { lte: now } },
        ],
      },
      orderBy: { updatedAt: 'asc' },
      take: BATCH,
      select: {
        id: true,
        userId: true,
        reference: true,
        title: true,
        lineCount: true,
        batchId: true,
        status: true,
        expiresAt: true,
        closedAt: true,
        dealAskCount: true,
        dealAskedAt: true,
        offersCount: true,
        user: { select: { locale: true } },
        offers: { select: { reveals: { select: { createdAt: true }, orderBy: { createdAt: 'asc' }, take: 1 } } },
      },
    });
    if (!rows.length) return 0;
    const deals = await this.prisma.marketDeal.findMany({ where: { requestId: { in: rows.map((r) => r.id) } }, select: { requestId: true, outcome: true } });
    const outcome = new Map(deals.map((d) => [d.requestId, d.outcome as DealOutcome]));
    const asks: Array<{ r: (typeof rows)[number]; firstRevealAt: Date | null }> = [];
    for (const r of rows) {
      const firsts = r.offers.flatMap((o) => o.reveals.map((v) => v.createdAt.getTime()));
      const firstRevealAt = firsts.length ? new Date(Math.min(...firsts)) : null;
      const due = dealPromptDue({ ...r, firstRevealAt, hasOffers: r.offers.length > 0 || r.offersCount > 0, outcome: outcome.get(r.id) ?? null }, now);
      if (!due) {
        // Final answer given, or an ended request without a reveal already asked
        // (or answered): stop looking at this request.
        const ended = endedAt(r, now);
        const settled =
          isFinalOutcome(outcome.get(r.id)) ||
          // Asked after it ended: nothing left to ask.
          (!!ended && !!r.dealAskedAt && r.dealAskCount > 0 && r.dealAskedAt >= ended) ||
          (!firstRevealAt && r.status !== 'OPEN' && (r.dealAskCount > 0 || outcome.has(r.id) || isStaleNoReveal(r, now)));
        if (settled) await this.prisma.partRequest.update({ where: { id: r.id }, data: { dealAskCount: 2 } });
        continue;
      }
      const claimed = await this.prisma.partRequest.updateMany({
        where: { id: r.id, dealAskCount: r.dealAskCount },
        data: { dealAskCount: { increment: 1 }, dealAskedAt: now },
      });
      if (claimed.count !== 1) continue;
      asks.push({ r, firstRevealAt });
    }
    // Quote cart: the items of one batch asked in the same run get ONE question (their batch page).
    let sent = 0;
    for (const group of groupByBatch(asks, (d) => d.r.batchId)) {
      if (group.length > 1) {
        const { r } = group[0];
        const anyReveal = group.some((d) => !!d.firstRevealAt);
        await notifyMarket(
          this.prisma,
          { userId: r.userId },
          anyReveal ? 'market.deal' : 'market.dealNoReveal',
          { title: batchHeadline(r.title, group.length, 'ar') },
          `/market/batches/${r.batchId}`,
          {
            partRequestId: r.id,
            reference: r.reference,
            batchId: r.batchId,
            count: group.length,
            requestIds: group.map((d) => d.r.id),
            action: 'deal',
            noReveal: !anyReveal,
            ...whatsappFallback(TEMPLATES.dealCheck, [batchHeadline(r.title, group.length, r.user?.locale ?? 'ar')], r.id),
          },
        );
        sent += group.length;
        continue;
      }
      const { r, firstRevealAt } = group[0];
      const title = requestHeadline(r.title, r.lineCount, 'ar');
      await notifyMarket(
        this.prisma,
        { userId: r.userId },
        // Without a reveal the question is «هل حصلت على القطعة؟» (bought elsewhere / not yet / gave up).
        firstRevealAt ? 'market.deal' : 'market.dealNoReveal',
        { title },
        `/market/requests/${r.id}#deal`,
        {
          partRequestId: r.id,
          reference: r.reference,
          action: 'deal',
          noReveal: !firstRevealAt,
          // No app: the montra_deal_check WhatsApp template (open-market.scheduler TEMPLATES.dealCheck).
          ...whatsappFallback(TEMPLATES.dealCheck, [requestHeadline(r.title, r.lineCount, r.user?.locale ?? 'ar')], r.id),
        },
      );
      sent++;
    }
    return sent;
  }

  /** «اشتريت الإعلان ده؟»: 24 h after a used-listing reveal, or when the seller marks it «مباع». */
  async promptUsed(now = new Date()): Promise<number> {
    const quiet = new Set(await quietCountryCodes(this.prisma, now));
    const reveals = await this.prisma.usedContactReveal.findMany({
      where: { listingId: { not: null }, dealAskCount: { lt: 2 }, createdAt: { gte: new Date(now.getTime() - 60 * 86_400_000) } },
      orderBy: { createdAt: 'asc' },
      take: BATCH * 4,
      select: { id: true, buyerUserId: true, listingId: true, createdAt: true, dealAskCount: true, dealAskedAt: true },
    });
    if (!reveals.length) return 0;
    const listingIds = [...new Set(reveals.map((r) => r.listingId!))];
    const [listings, deals] = await Promise.all([
      this.prisma.usedListing.findMany({ where: { id: { in: listingIds } }, select: { id: true, title: true, reference: true, soldAt: true, status: true, countryCode: true } }),
      this.prisma.marketDeal.findMany({ where: { listingId: { in: listingIds } }, select: { listingId: true, userId: true, outcome: true } }),
    ]);
    const lById = new Map(listings.map((l) => [l.id, l]));
    const dealOf = new Map(deals.map((d) => [`${d.listingId}:${d.userId}`, d.outcome as DealOutcome]));
    let sent = 0;
    for (const r of reveals) {
      if (sent >= BATCH) break;
      const l = lById.get(r.listingId!);
      if (!l || quiet.has(l.countryCode)) continue;
      const outcome = dealOf.get(`${r.listingId}:${r.buyerUserId}`) ?? null;
      const due = usedDealPromptDue({ revealedAt: r.createdAt, dealAskCount: r.dealAskCount, dealAskedAt: r.dealAskedAt, soldAt: l.status === 'SOLD' ? l.soldAt : null, outcome }, now);
      if (!due) {
        if (isFinalOutcome(outcome)) await this.prisma.usedContactReveal.update({ where: { id: r.id }, data: { dealAskCount: 2 } });
        continue;
      }
      const claimed = await this.prisma.usedContactReveal.updateMany({ where: { id: r.id, dealAskCount: r.dealAskCount }, data: { dealAskCount: { increment: 1 }, dealAskedAt: now } });
      if (claimed.count !== 1) continue;
      await notifyUsed(this.prisma, r.buyerUserId, 'deal', { title: l.title, reference: l.reference }, { revealId: r.id, listingId: l.id });
      sent++;
    }
    return sent;
  }

  // ── admin ─────────────────────────────────────────────────────────────────

  /** Deal KPIs for the admin dashboards: GMV (self-reported), conversion, answers; open and used markets. */
  async kpis(q: { from?: string; to?: string; countryCode?: string }, now = new Date()) {
    const { start, end } = kpiWindow(q.from, q.to, now);
    const cc = q.countryCode ?? undefined;
    const range = { gte: start, lt: end };
    const [openRows, usedRows, revealedRequests, revealedListings] = await Promise.all([
      this.prisma.marketDeal.findMany({ where: { market: 'OPEN', answeredAt: range, ...(cc ? { countryCode: cc } : {}) }, select: { outcome: true, amount: true, currency: true } }),
      this.prisma.marketDeal.findMany({ where: { market: 'USED', answeredAt: range, ...(cc ? { countryCode: cc } : {}) }, select: { outcome: true, amount: true, currency: true } }),
      this.prisma.$queryRaw<Array<{ n: unknown }>>`
        SELECT COUNT(DISTINCT o.requestId) AS n
        FROM part_offer_contact_reveals v JOIN part_offers o ON o.id = v.offerId JOIN part_requests r ON r.id = o.requestId
        WHERE v.createdAt >= ${start} AND v.createdAt < ${end} ${cc ? Prisma.sql`AND r.countryCode = ${cc}` : Prisma.empty}`,
      this.prisma.$queryRaw<Array<{ n: unknown }>>`
        SELECT COUNT(DISTINCT v.listingId) AS n
        FROM used_contact_reveals v JOIN used_listings l ON l.id = v.listingId
        WHERE v.createdAt >= ${start} AND v.createdAt < ${end} ${cc ? Prisma.sql`AND l.countryCode = ${cc}` : Prisma.empty}`,
    ]);
    const asRows = (rows: Array<{ outcome: string; amount: unknown; currency: string | null }>) =>
      rows.map((r) => ({ outcome: r.outcome as DealOutcome, amount: r.amount === null ? null : Number(r.amount), currency: r.currency }));
    return {
      window: { from: start.toISOString().slice(0, 10), to: new Date(end.getTime() - 1).toISOString().slice(0, 10), countryCode: cc ?? null },
      open: dealKpis(asRows(openRows), num(revealedRequests[0]?.n)),
      used: dealKpis(asRows(usedRows), num(revealedListings[0]?.n)),
    };
  }

  /** GET /admin/market/deals — the answers, newest first (open + used). */
  async adminList(q: { market?: string; outcome?: string; countryCode?: string; page?: number; limit?: number }) {
    const page = q.page ?? 1;
    const limit = Math.min(100, q.limit ?? 30);
    const where: Prisma.MarketDealWhereInput = {
      ...(q.market ? { market: q.market } : {}),
      ...(q.outcome ? { outcome: q.outcome as DealOutcome } : {}),
      ...(q.countryCode ? { countryCode: q.countryCode } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.marketDeal.findMany({ where, orderBy: { answeredAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.marketDeal.count({ where }),
    ]);
    const [requests, traders, listings, traderReports] = await Promise.all([
      this.prisma.partRequest.findMany({ where: { id: { in: rows.map((r) => r.requestId).filter((x): x is string => !!x) } }, select: { id: true, reference: true, title: true } }),
      this.prisma.traderProfile.findMany({ where: { id: { in: rows.map((r) => r.traderId).filter((x): x is string => !!x) } }, select: { id: true, companyName: true } }),
      this.prisma.usedListing.findMany({ where: { id: { in: rows.map((r) => r.listingId).filter((x): x is string => !!x) } }, select: { id: true, reference: true, title: true } }),
      // The named trader's own answer for the whole page, one query (no per-row request detail).
      traderDealReportsFor(this.prisma, rows.filter((r) => r.market === 'OPEN')),
    ]);
    const R = new Map(requests.map((x) => [x.id, x]));
    const T = new Map(traders.map((x) => [x.id, x]));
    const L = new Map(listings.map((x) => [x.id, x]));
    return {
      items: rows.map((d) => ({
        ...d,
        amount: d.amount === null ? null : Number(d.amount),
        request: d.requestId ? R.get(d.requestId) ?? null : null,
        trader: d.traderId ? T.get(d.traderId) ?? null : null,
        listing: d.listingId ? L.get(d.listingId) ?? null : null,
        /** The trader's «هل تمت الصفقة؟» answer beside the customer's: { outcome SOLD|NOT_SOLD, amount, currency, reportedAt } | null. */
        traderReport: d.market === 'OPEN' ? traderReportOf(traderReports, d) : null,
      })),
      total,
      page,
      limit,
    };
  }
}
