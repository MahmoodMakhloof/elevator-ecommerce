import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PlatformChargesService } from '../platform-charges/platform-charges.service';
import { CHARGE_WALLET_CURRENCY } from '../platform-charges/platform-charge-policy';
import { appendTraderLedgerEntries, ledgerKeys } from '../commissions/trader-dues-ledger';
import { getPlatformBankDetails } from '../common/platform-settings.util';
import { formatMoney, t } from '../i18n/i18n';
import { track } from '../analytics/track';
import { FULFILMENT_STATUSES, canMoveFulfilment, montraDealLocked, type FulfilmentStatus } from './concierge-offers';
import { readMarketSettings } from './market-settings';
import { defaultMarginPercent, montraContact } from './concierge-offers';
import { isManagedOffer, resolveMarketMode, managedChargeKey, managedMoveBlocked, paymentView, refundDue } from './managed-market';
import { notifyMarket } from './market-notify';

const err = (status: number, code: string, message: string) => ({ statusCode: status, code, message });

export type ManagedQueue = 'ALL' | 'AWAITING_PAYMENT' | 'AWAITING_PICKUP' | 'ACTIVE' | 'DELIVERED' | 'CANCELLED' | 'REFUND_DUE';

/**
 * Managed market mode (docs/OPEN_MARKET.md «وضع السوق», docs/MONEY.md §6): the customer orders a managed
 * offer through Montra, pays Montra (platform_charges kind MANAGED_DEAL: wallet or receipt → admin confirms),
 * Montra picks the goods up and delivers them; on DELIVERED Montra owes the trader their own price, booked
 * once on the trader dues ledger.
 */
@Injectable()
export class ManagedMarketService {
  private readonly logger = new Logger(ManagedMarketService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly charges: PlatformChargesService,
  ) {}

  private async localeOf(userId: string) {
    return (await this.prisma.user.findUnique({ where: { id: userId }, select: { locale: true } }))?.locale ?? 'ar';
  }

  // ── customer ──────────────────────────────────────────────────────────────

  /**
   * «اطلب عبر مونترا»: the customer chooses a managed offer. Creates the deal (Montra is the seller, source
   * CONCIERGE + `managed`) and the invoice the customer pays. Idempotent per offer; while nothing is paid the
   * customer may switch to another offer (the old invoice is cancelled). A paid or picked-up order is locked.
   */
  async order(userId: string, offerId: string, now = new Date()) {
    const locale = await this.localeOf(userId);
    const offer = await this.prisma.partOffer.findUnique({
      where: { id: offerId },
      select: {
        id: true,
        requestId: true,
        traderId: true,
        status: true,
        validUntil: true,
        hiddenAt: true,
        source: true,
        montraBranded: true,
        costAmount: true,
        sellAmount: true,
        marginAmount: true,
        currency: true,
        request: { select: { id: true, userId: true, title: true, reference: true, countryCode: true, mode: true, status: true, hiddenAt: true, lineCount: true } },
      },
    });
    if (!offer || offer.request.userId !== userId || offer.hiddenAt || offer.request.hiddenAt) throw new NotFoundException('Offer not found');
    if (!isManagedOffer(offer) || offer.request.mode !== 'MANAGED' || offer.costAmount == null || offer.sellAmount == null) {
      throw new ConflictException(err(409, 'NOT_MANAGED_OFFER', 'This offer is not handled through Montra'));
    }
    if (offer.currency !== CHARGE_WALLET_CURRENCY) {
      // The trader dues ledger is EGP only (docs/MONEY.md): other currencies cannot be settled yet.
      throw new ConflictException(err(409, 'MANAGED_CURRENCY_UNSUPPORTED', 'Managed orders are available in EGP only for now'));
    }
    const sell = Number(offer.sellAmount);
    const closed = () => new ConflictException(err(409, 'OFFER_CLOSED', t(locale, 'market.managed.offerClosed')));

    const out = await this.prisma.$transaction(async (tx) => {
      // One order decision per request at a time (two taps, two devices).
      await tx.$queryRaw(Prisma.sql`SELECT id FROM part_requests WHERE id = ${offer.requestId} FOR UPDATE`);
      const deal = await tx.marketDeal.findUnique({ where: { requestId: offer.requestId } });
      if (deal?.managed && deal.offerId === offer.id && deal.fulfilmentStatus !== 'CANCELLED') {
        return { dealId: deal.id, replayed: true as const };
      }
      if (deal && (montraDealLocked(deal) || (deal.managed && deal.paymentStatus === 'PAID' && deal.fulfilmentStatus !== 'CANCELLED'))) {
        throw new ConflictException(err(409, 'DEAL_LOCKED', t(locale, 'market.managed.locked')));
      }
      if (offer.status !== 'ACTIVE' || offer.validUntil.getTime() <= now.getTime() || offer.request.status !== 'OPEN') throw closed();

      // Switching: an earlier unpaid managed invoice is withdrawn (its receipt, if any, is released).
      if (deal?.managed && deal.paymentChargeId && deal.paymentStatus !== 'PAID') {
        await tx.platformCharge.updateMany({ where: { id: deal.paymentChargeId, status: { in: ['PENDING', 'RECEIPT_SUBMITTED'] } }, data: { status: 'CANCELLED' } });
      }
      const money = { amount: sell, currency: offer.currency, costAmount: offer.costAmount, sellAmount: offer.sellAmount, marginAmount: offer.marginAmount };
      const data = {
        offerId: offer.id,
        traderId: offer.traderId,
        outcome: 'BOUGHT' as const,
        source: 'CONCIERGE',
        managed: true,
        paymentStatus: 'UNPAID',
        paymentChargeId: null,
        paidAt: null,
        payableBookedAt: null,
        answeredAt: now,
        fulfilmentStatus: 'PENDING_PICKUP',
        fulfilmentUpdatedAt: now,
        fulfilmentNote: null,
        ...money,
      };
      const saved = deal
        ? await tx.marketDeal.update({ where: { id: deal.id }, data })
        : await tx.marketDeal.create({ data: { market: 'OPEN', userId, requestId: offer.requestId, countryCode: offer.request.countryCode, ...data } });
      const seq = await tx.platformCharge.count({ where: { kind: 'MANAGED_DEAL', subjectId: saved.id } });
      const { charge } = await this.charges.issue(
        {
          kind: 'MANAGED_DEAL',
          payerUserId: userId,
          subjectType: 'MarketDeal',
          subjectId: saved.id,
          description: `طلب عبر مونترا ${offer.request.reference}`,
          amount: sell,
          currency: offer.currency,
          idempotencyKey: managedChargeKey(saved.id, offer.id, seq),
          meta: { requestId: offer.requestId, offerId: offer.id, reference: offer.request.reference },
        },
        tx,
      );
      await tx.marketDeal.update({ where: { id: saved.id }, data: { paymentChargeId: charge.id } });
      // The trader is not asked «هل تمت الصفقة؟» and cannot be rated: Montra answers for the order.
      await tx.partOfferContactReveal
        .create({ data: { offerId: offer.id, userId, traderAskedAt: now, reviewRequestedAt: now } })
        .catch((e: { code?: string }) => {
          if (e?.code !== 'P2002') throw e;
        });
      return { dealId: saved.id, replayed: false as const };
    });

    if (!out.replayed) {
      track('market.managed_ordered', { userId, countryCode: offer.request.countryCode, props: { requestId: offer.requestId, offerId } });
      await notifyMarket(this.prisma, { userId }, 'market.managedOrdered', { title: offer.request.title, price: formatMoney(sell, offer.currency, 2, 'ar') }, `/market/requests/${offer.requestId}`, { partRequestId: offer.requestId });
      await notifyMarket(this.prisma, { traderId: offer.traderId }, 'market.managedTraderOrdered', { title: offer.request.title }, `/dashboard/market/${offer.requestId}`, { partRequestId: offer.requestId });
    }
    return this.view(userId, offer.requestId);
  }

  /** The customer's order on a request with the payment methods (wallet / bank details) the payment panel needs. */
  async view(userId: string, requestId: string) {
    const deal = await this.prisma.marketDeal.findFirst({ where: { requestId, userId, managed: true } });
    if (!deal) throw new NotFoundException('Order not found');
    const charge = deal.paymentChargeId ? await this.prisma.platformCharge.findUnique({ where: { id: deal.paymentChargeId } }) : null;
    const pay = paymentView(charge);
    return {
      dealId: deal.id,
      requestId,
      offerId: deal.offerId,
      amount: Number(deal.sellAmount ?? 0),
      currency: deal.currency,
      fulfilmentStatus: deal.fulfilmentStatus,
      payment: {
        chargeId: charge?.id ?? null,
        referenceCode: charge?.referenceCode ?? null,
        status: deal.paymentStatus === 'PAID' ? 'PAID' : pay.status,
        method: pay.method,
        rejectionReason: pay.rejectionReason,
        hasReceipt: !!charge?.proofImageUrl,
        paidAt: deal.paidAt,
        methods: { wallet: deal.currency === CHARGE_WALLET_CURRENCY, bankTransfer: true },
        bankDetails: await getPlatformBankDetails(this.prisma).catch(() => null),
      },
    };
  }

  /** The customer withdraws an order that is still unpaid and not picked up. */
  async cancelMine(userId: string, requestId: string, now = new Date()) {
    const locale = await this.localeOf(userId);
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT id FROM part_requests WHERE id = ${requestId} FOR UPDATE`);
      const deal = await tx.marketDeal.findFirst({ where: { requestId, userId, managed: true } });
      if (!deal) throw new NotFoundException('Order not found');
      if (deal.fulfilmentStatus === 'CANCELLED') return;
      if (deal.paymentStatus === 'PAID' || deal.fulfilmentStatus !== 'PENDING_PICKUP') {
        throw new ConflictException(err(409, 'DEAL_LOCKED', t(locale, 'market.managed.locked')));
      }
      if (deal.paymentChargeId) {
        await tx.platformCharge.updateMany({ where: { id: deal.paymentChargeId, status: { in: ['PENDING', 'RECEIPT_SUBMITTED'] } }, data: { status: 'CANCELLED' } });
      }
      await tx.marketDeal.update({
        where: { id: deal.id },
        data: { fulfilmentStatus: 'CANCELLED', paymentStatus: 'VOID', fulfilmentUpdatedAt: now, fulfilmentNote: 'Cancelled by the customer' },
      });
    });
    return this.view(userId, requestId);
  }

  // ── admin ─────────────────────────────────────────────────────────────────

  /** What the switch means right now for a country: its mode, margin, and how many live requests are in each mode. */
  async summary(countryCode: string, now = new Date()) {
    const code = countryCode.toUpperCase();
    const [settings, grouped, deals] = await Promise.all([
      readMarketSettings(this.prisma, true),
      this.prisma.partRequest.groupBy({ by: ['mode'], where: { countryCode: code, status: 'OPEN', expiresAt: { gt: now } }, _count: { _all: true } }),
      this.prisma.marketDeal.count({ where: { managed: true, countryCode: code, fulfilmentStatus: { in: ['PENDING_PICKUP', 'PICKED_UP'] } } }),
    ]);
    const n = (m: string) => grouped.find((g) => g.mode === m)?._count._all ?? 0;
    return {
      countryCode: code,
      mode: resolveMarketMode(settings, code),
      marginPercent: defaultMarginPercent(settings, code),
      contactSet: !!montraContact(settings, code),
      openRequests: { OPEN: n('OPEN'), MANAGED: n('MANAGED') },
      activeManagedDeals: deals,
    };
  }

  /** The managed-deals queue: payment, fulfilment and the trader settlement of every managed order. */
  async adminDeals(queue: ManagedQueue = 'ALL') {
    const where: Prisma.MarketDealWhereInput = { managed: true };
    if (queue === 'AWAITING_PAYMENT') Object.assign(where, { paymentStatus: 'UNPAID', fulfilmentStatus: 'PENDING_PICKUP' });
    else if (queue === 'AWAITING_PICKUP') Object.assign(where, { paymentStatus: 'PAID', fulfilmentStatus: 'PENDING_PICKUP' });
    else if (queue === 'ACTIVE') Object.assign(where, { fulfilmentStatus: { in: ['PENDING_PICKUP', 'PICKED_UP'] } });
    else if (queue === 'DELIVERED' || queue === 'CANCELLED') Object.assign(where, { fulfilmentStatus: queue });
    else if (queue === 'REFUND_DUE') Object.assign(where, { paymentStatus: 'PAID', fulfilmentStatus: 'CANCELLED' });
    const deals = await this.prisma.marketDeal.findMany({ where, orderBy: { answeredAt: 'desc' }, take: 300 });
    const uniq = (xs: Array<string | null>) => [...new Set(xs.filter((x): x is string => !!x))];
    const [requests, customers, traders, charges] = await Promise.all([
      this.prisma.partRequest.findMany({ where: { id: { in: uniq(deals.map((d) => d.requestId)) } }, select: { id: true, reference: true, title: true } }),
      this.prisma.user.findMany({ where: { id: { in: uniq(deals.map((d) => d.userId)) } }, select: { id: true, name: true, loginPhone: true, phone: true } }),
      this.prisma.traderProfile.findMany({ where: { id: { in: uniq(deals.map((d) => d.traderId)) } }, select: { id: true, companyName: true, phone: true, commissionBalance: true } }),
      this.prisma.platformCharge.findMany({ where: { id: { in: uniq(deals.map((d) => d.paymentChargeId)) } } }),
    ]);
    const by = <T extends { id: string }>(xs: T[]) => new Map(xs.map((x) => [x.id, x]));
    const req = by(requests);
    const cus = by(customers);
    const trd = by(traders);
    const chg = by(charges);
    const num = (v: Prisma.Decimal | null) => (v === null ? null : Number(v));
    const items = deals.map((d) => {
      const c = d.paymentChargeId ? chg.get(d.paymentChargeId) ?? null : null;
      const pay = paymentView(c);
      const trader = d.traderId ? trd.get(d.traderId) : null;
      return {
        id: d.id,
        requestId: d.requestId,
        reference: (d.requestId && req.get(d.requestId)?.reference) || null,
        title: (d.requestId && req.get(d.requestId)?.title) || null,
        customer: cus.get(d.userId) ? { name: cus.get(d.userId)!.name, phone: cus.get(d.userId)!.loginPhone ?? cus.get(d.userId)!.phone } : null,
        trader: trader ? { id: trader.id, companyName: trader.companyName, phone: trader.phone } : null,
        currency: d.currency,
        costAmount: num(d.costAmount),
        sellAmount: num(d.sellAmount),
        marginAmount: num(d.marginAmount),
        fulfilmentStatus: d.fulfilmentStatus,
        fulfilmentNote: d.fulfilmentNote,
        fulfilmentUpdatedAt: d.fulfilmentUpdatedAt,
        answeredAt: d.answeredAt,
        payment: {
          status: d.paymentStatus === 'PAID' ? 'PAID' : pay.status,
          chargeId: c?.id ?? null,
          referenceCode: c?.referenceCode ?? null,
          method: pay.method,
          proofImageUrl: c?.proofImageUrl ?? null,
          rejectionReason: pay.rejectionReason,
          paidAt: d.paidAt,
        },
        refundDue: refundDue(d),
        // What Montra owes the trader for this order: nothing until it is delivered; then booked once on their ledger.
        settlement: {
          status: d.payableBookedAt ? 'BOOKED' : d.fulfilmentStatus === 'CANCELLED' ? 'NONE' : 'ON_DELIVERY',
          amount: num(d.costAmount),
          bookedAt: d.payableBookedAt,
          traderOwedNow: trader ? Math.max(0, -Number(trader.commissionBalance ?? 0)) : null,
        },
      };
    });
    const totals: Record<string, { sell: number; cost: number; margin: number; deals: number; awaitingPayment: number }> = {};
    for (const r of items) {
      if (r.fulfilmentStatus === 'CANCELLED' || !r.currency) continue;
      const tt = (totals[r.currency] ??= { sell: 0, cost: 0, margin: 0, deals: 0, awaitingPayment: 0 });
      tt.sell += r.sellAmount ?? 0;
      tt.cost += r.costAmount ?? 0;
      tt.margin += r.marginAmount ?? 0;
      tt.deals += 1;
      if (r.payment.status !== 'PAID') tt.awaitingPayment += r.sellAmount ?? 0;
    }
    for (const tt of Object.values(totals)) for (const k of ['sell', 'cost', 'margin', 'awaitingPayment'] as const) tt[k] = Math.round(tt[k] * 1000) / 1000;
    const counts = {
      awaitingPayment: items.filter((i) => i.payment.status !== 'PAID' && i.fulfilmentStatus === 'PENDING_PICKUP').length,
      awaitingPickup: items.filter((i) => i.payment.status === 'PAID' && i.fulfilmentStatus === 'PENDING_PICKUP').length,
      refundDue: items.filter((i) => i.refundDue).length,
    };
    return { items, totals, counts };
  }

  /**
   * PENDING_PICKUP → PICKED_UP → DELIVERED, or CANCELLED. Needs the customer's payment before pickup. On
   * DELIVERED the trader payable (their own price) is booked ONCE on the dues ledger, in the same transaction.
   */
  async updateFulfilment(id: string, adminId: string, dto: { status: FulfilmentStatus; note?: string }, now = new Date()) {
    if (!(FULFILMENT_STATUSES as readonly string[]).includes(dto.status)) throw new BadRequestException(err(400, 'FULFILMENT_STEP', 'Unknown step'));
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT id FROM market_deals WHERE id = ${id} FOR UPDATE`);
      const deal = await tx.marketDeal.findUnique({ where: { id } });
      if (!deal || !deal.managed || !deal.fulfilmentStatus) throw new NotFoundException('Deal not found');
      if (!canMoveFulfilment(deal.fulfilmentStatus, dto.status)) {
        throw new BadRequestException(err(400, 'FULFILMENT_STEP', `Cannot move from ${deal.fulfilmentStatus} to ${dto.status}`));
      }
      if (managedMoveBlocked(deal, dto.status)) {
        throw new ConflictException(err(409, 'PAYMENT_REQUIRED', 'The customer has not paid yet: confirm the payment first'));
      }
      let booked = false;
      if (dto.status === 'DELIVERED') {
        const ref = deal.requestId ? (await tx.partRequest.findUnique({ where: { id: deal.requestId }, select: { reference: true } }))?.reference : null;
        if (!deal.traderId || deal.costAmount == null) throw new ConflictException(err(409, 'NO_TRADER_PRICE', 'The deal has no trader price'));
        const res = await appendTraderLedgerEntries(tx, deal.traderId, [
          {
            entryType: 'DEPOSIT_PAYABLE',
            amount: new Prisma.Decimal(deal.costAmount).negated(),
            idempotencyKey: ledgerKeys.managedDealPayable(deal.id),
            description: `Montra order ${ref ?? deal.id} delivered — owed to the supplier`,
            metadata: { source: 'MANAGED_DEAL', dealId: deal.id, requestId: deal.requestId },
          },
        ]);
        booked = res.created > 0;
      }
      if (dto.status === 'CANCELLED' && deal.paymentChargeId) {
        // An invoice that is still open is withdrawn; a paid one stays CONFIRMED and the deal shows «يحتاج رد».
        await tx.platformCharge.updateMany({ where: { id: deal.paymentChargeId, status: { in: ['PENDING', 'RECEIPT_SUBMITTED'] } }, data: { status: 'CANCELLED' } });
      }
      const updated = await tx.marketDeal.update({
        where: { id },
        data: {
          fulfilmentStatus: dto.status,
          fulfilmentNote: dto.note ?? undefined,
          fulfilmentUpdatedAt: now,
          fulfilmentById: adminId,
          ...(dto.status === 'DELIVERED' ? { payableBookedAt: deal.payableBookedAt ?? now } : {}),
          ...(dto.status === 'CANCELLED' && deal.paymentStatus !== 'PAID' ? { paymentStatus: 'VOID' } : {}),
        },
      });
      return { deal: updated, booked };
    });

    const d = result.deal;
    if (d.requestId) {
      const r = await this.prisma.partRequest.findUnique({ where: { id: d.requestId }, select: { title: true } });
      const title = r?.title ?? '';
      if (dto.status === 'DELIVERED') {
        await notifyMarket(this.prisma, { userId: d.userId }, 'market.managedDelivered', { title }, `/market/requests/${d.requestId}`, { partRequestId: d.requestId });
        if (d.traderId) {
          await notifyMarket(this.prisma, { traderId: d.traderId }, 'market.managedTraderDelivered', { title, amount: formatMoney(Number(d.costAmount ?? 0), d.currency ?? 'EGP', 2, 'ar') }, `/dashboard/market/${d.requestId}`, { partRequestId: d.requestId });
        }
      } else if (dto.status === 'CANCELLED') {
        await notifyMarket(this.prisma, { userId: d.userId }, 'market.managedCancelled', { title }, `/market/requests/${d.requestId}`, { partRequestId: d.requestId });
      }
    }
    return { ...d, costAmount: d.costAmount === null ? null : Number(d.costAmount), sellAmount: d.sellAmount === null ? null : Number(d.sellAmount), marginAmount: d.marginAmount === null ? null : Number(d.marginAmount), amount: d.amount === null ? null : Number(d.amount) };
  }
}
