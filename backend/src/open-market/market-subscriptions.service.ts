import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { clientIdempotencyKey, subscriptionKeyReplay } from '../orders/order-wallet';
import { Prisma } from '@prisma/client';
import { randomInt } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { GeoService } from '../geo/geo.service';
import { WalletService } from '../wallet/wallet.service';
import { UploadedAssetService } from '../upload/uploaded-asset.service';
import { getPlatformBankDetails } from '../common/platform-settings.util';
import { formatMoney, t } from '../i18n/i18n';
import { toNumber } from '../common/money.util';
import { isUniqueViolation } from '../providers/providers.common';
import { subscriptionPeriod } from '../providers/provider-policy';
import { MarketInsightsService } from './market-insights.service';
import { MarketTier, marketSubscriptionAmount } from './market-phase';
import { notifyMarket } from './market-notify';

/** The customer wallet holds this currency only (same rule as provider subscriptions). */
export const WALLET_CURRENCY = 'EGP';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newRef = () => `MS-${Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')}`;

const SUB_SELECT = {
  id: true,
  months: true,
  amount: true,
  currency: true,
  countryCode: true,
  method: true,
  status: true,
  referenceCode: true,
  proofImageUrl: true,
  startsAt: true,
  endsAt: true,
  reviewedAt: true,
  rejectionReason: true,
  createdAt: true,
} satisfies Prisma.MarketSubscriptionSelect;

/**
 * Open-market trader subscriptions (profit switch `market.phase` QUOTA or
 * SUBSCRIPTION). Same flow as ProviderSubscriptionsService (wallet: instant,
 * idempotent ledger entry; bank transfer: receipt → admin approval), reusing its
 * pure period rule (provider-policy.subscriptionPeriod). The plan row
 * (market_trader_plans) carries the tier and `subscribedUntil`.
 */
@Injectable()
export class MarketSubscriptionsService {
  private readonly logger = new Logger(MarketSubscriptionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly geo: GeoService,
    private readonly wallet: WalletService,
    private readonly assets: UploadedAssetService,
    private readonly insights: MarketInsightsService,
  ) {}

  private async trader(userId: string) {
    const tr = await this.prisma.traderProfile.findUnique({
      where: { userId },
      select: { id: true, isActive: true, isFoundingTrader: true, countryCode: true, companyName: true, user: { select: { locale: true } } },
    });
    if (!tr || !tr.isActive) throw new NotFoundException('Trader profile not found');
    return { ...tr, countryCode: tr.countryCode ?? 'EG', locale: tr.user?.locale ?? 'ar' };
  }

  /**
   * GET /trader/market/plan: phase, usage meter, price, methods, bank details and history.
   * `member` (a team member acting for the business): plan and usage only — the
   * owner's personal wallet balance and subscription payment history are the
   * owner's (security review of team access); neither is even read.
   */
  async plan(userId: string, now = new Date(), opts: { member?: boolean } = {}) {
    const tr = await this.trader(userId);
    const member = opts.member === true;
    const [settings, usage, country, history, balance, bank] = await Promise.all([
      this.insights.settings(),
      this.insights.usage(tr.id, now),
      this.geo.country(tr.countryCode),
      member
        ? Promise.resolve(null)
        : this.prisma.marketSubscription.findMany({ where: { traderId: tr.id }, orderBy: { createdAt: 'desc' }, take: 20, select: SUB_SELECT }),
      member ? Promise.resolve(null) : this.wallet.getBalance(userId).catch(() => 0),
      member ? Promise.resolve(null) : getPlatformBankDetails(this.prisma).catch(() => null),
    ]);
    const monthly = marketSubscriptionAmount(settings, tr.countryCode, 1);
    if (member) {
      return {
        phase: settings.phase,
        isFoundingTrader: tr.isFoundingTrader,
        usage,
        freeOffersPerMonth: settings.freeOffersPerMonth,
        available: settings.phase !== 'OPEN' && monthly != null,
        monthlyPrice: monthly,
        currency: country?.currency ?? null,
        currencyDecimals: country?.currencyDecimals ?? 2,
      };
    }
    return {
      phase: settings.phase,
      isFoundingTrader: tr.isFoundingTrader,
      usage,
      freeOffersPerMonth: settings.freeOffersPerMonth,
      available: settings.phase !== 'OPEN' && monthly != null,
      monthlyPrice: monthly,
      currency: country?.currency ?? null,
      currencyDecimals: country?.currencyDecimals ?? 2,
      methods: { wallet: country?.currency === WALLET_CURRENCY, bankTransfer: true },
      walletBalance: balance,
      walletCurrency: WALLET_CURRENCY,
      bankDetails: bank,
      history: (history ?? []).map((h) => ({ ...h, amount: toNumber(h.amount) })),
    };
  }

  async create(userId: string, dto: { months: number; method: 'WALLET' | 'BANK_TRANSFER'; idempotencyKey?: string }, now = new Date()) {
    const tr = await this.trader(userId);
    const settings = await this.insights.settings(true);
    if (settings.phase === 'OPEN') throw new ConflictException({ statusCode: 409, code: 'SUBSCRIPTIONS_OFF', message: t(tr.locale, 'market.subscription.off') });
    const amount = marketSubscriptionAmount(settings, tr.countryCode, dto.months);
    const country = await this.geo.country(tr.countryCode);
    if (amount == null || !country) {
      throw new BadRequestException({ statusCode: 400, code: 'SUBSCRIPTION_NOT_AVAILABLE', message: t(tr.locale, 'market.subscription.noPrice') });
    }
    if (dto.method === 'BANK_TRANSFER') {
      const sub = await this.createRow(tr.id, { months: dto.months, amount, currency: country.currency, countryCode: country.code, method: 'BANK_TRANSFER' });
      return { subscription: sub, bankDetails: await getPlatformBankDetails(this.prisma).catch(() => null) };
    }
    if (country.currency !== WALLET_CURRENCY) {
      throw new BadRequestException({ statusCode: 400, code: 'WALLET_CURRENCY', message: t(tr.locale, 'market.subscription.walletCurrency') });
    }
    const walletRow = await this.wallet.getOrCreateWallet(userId);
    // Optional client idempotency key (body or Idempotency-Key header): a
    // retried purchase within CLIENT_KEY_WINDOW_MS replays the first one.
    const clientKey = clientIdempotencyKey(dto.idempotencyKey);
    if (clientKey === null) throw new BadRequestException({ statusCode: 400, code: 'INVALID_IDEMPOTENCY_KEY', message: 'Invalid idempotency key' });
    const clientLedgerKey = clientKey ? `market-subscription-client:${tr.id}:${clientKey}` : undefined;
    const reference = newRef();
    const result = await this.prisma.$transaction(async (tx) => {
      const rows = (await tx.$queryRaw(Prisma.sql`SELECT balance FROM customer_wallets WHERE id = ${walletRow.id} FOR UPDATE`)) as Array<{ balance: unknown }>;
      // Same client key within the window (wallet row locked above, so a
      // concurrent duplicate waits here): answer with the first purchase.
      if (clientLedgerKey) {
        const prior = await tx.walletTransaction.findUnique({ where: { idempotencyKey: clientLedgerKey } });
        if (prior) {
          if (subscriptionKeyReplay(prior.createdAt, now) === 'REUSED') {
            throw new ConflictException({ statusCode: 409, code: 'IDEMPOTENCY_KEY_REUSED', message: 'This idempotency key was already used' });
          }
          const first = await tx.marketSubscription.findFirst({ where: { walletTransactionId: prior.id }, select: { id: true } });
          if (first) return { subId: first.id, entry: null, period: null, replayed: true as const };
        }
      }
      const balance = Number(rows[0]?.balance ?? 0);
      if (balance + 1e-9 < amount) {
        throw new BadRequestException({
          statusCode: 400,
          code: 'WALLET_INSUFFICIENT',
          message: t(tr.locale, 'market.subscription.walletBalance', {
            balance: formatMoney(balance, WALLET_CURRENCY, 2, tr.locale),
            amount: formatMoney(amount, WALLET_CURRENCY, 2, tr.locale),
          }),
        });
      }
      // Lock the plan row (created if missing) so two payments extend one after the other.
      await tx.marketTraderPlan.upsert({ where: { traderId: tr.id }, create: { traderId: tr.id }, update: {} });
      await tx.$queryRaw(Prisma.sql`SELECT traderId FROM market_trader_plans WHERE traderId = ${tr.id} FOR UPDATE`);
      const plan = await tx.marketTraderPlan.findUniqueOrThrow({ where: { traderId: tr.id } });
      const period = subscriptionPeriod(plan.subscribedUntil, now, dto.months);
      const sub = await tx.marketSubscription.create({
        data: {
          traderId: tr.id,
          months: dto.months,
          amount,
          currency: country.currency,
          countryCode: country.code,
          method: 'WALLET',
          status: 'ACTIVE',
          referenceCode: reference,
          startsAt: period.startsAt,
          endsAt: period.endsAt,
          reviewedAt: now,
        },
        select: { id: true },
      });
      const entry = await this.wallet.applyEntryTx(tx, walletRow.id, {
        type: 'DEBIT',
        reason: 'ADJUSTMENT',
        amount,
        reference: sub.id,
        idempotencyKey: clientLedgerKey ?? `market-subscription:${sub.id}`,
        description: `Montra market subscription ${reference} (${dto.months} month(s))`,
        createdById: userId,
      });
      await tx.marketSubscription.update({ where: { id: sub.id }, data: { walletTransactionId: entry.transactionId } });
      await tx.marketTraderPlan.update({
        where: { traderId: tr.id },
        data: { subscribedUntil: period.endsAt, expiryNoticeFor: null, ...(plan.tier === 'EXEMPT' ? {} : { tier: 'SUBSCRIBED' }) },
      });
      return { subId: sub.id, entry, period, replayed: false as const };
    });
    if (result.replayed || !result.entry || !result.period) {
      return { subscription: await this.prisma.marketSubscription.findUniqueOrThrow({ where: { id: result.subId }, select: SUB_SELECT }), replayed: true };
    }
    await this.wallet.recordWalletAudit({
      userId,
      actorId: userId,
      type: 'DEBIT',
      reason: 'ADJUSTMENT',
      amount,
      transactionId: result.entry.transactionId,
      balanceAfter: result.entry.balanceAfter,
      description: `Montra market subscription ${reference}`,
    });
    await this.tellActive(tr.id, result.subId, result.period.endsAt);
    return { subscription: await this.prisma.marketSubscription.findUniqueOrThrow({ where: { id: result.subId }, select: SUB_SELECT }) };
  }

  private async createRow(traderId: string, d: { months: number; amount: number; currency: string; countryCode: string; method: string }) {
    for (let i = 0; i < 4; i++) {
      try {
        return await this.prisma.marketSubscription.create({ data: { traderId, ...d, referenceCode: newRef() }, select: SUB_SELECT });
      } catch (err) {
        if (!isUniqueViolation(err)) throw err;
      }
    }
    throw new ConflictException('Please try again');
  }

  private async owned(userId: string, id: string) {
    const tr = await this.trader(userId);
    const sub = await this.prisma.marketSubscription.findFirst({ where: { id, traderId: tr.id } });
    if (!sub) throw new NotFoundException('Subscription not found');
    return sub;
  }

  /** The bank-transfer receipt (POST /upload/receipt first). One receipt backs one payment. */
  async submitReceipt(userId: string, id: string, dto: { proofImageUrl: string }) {
    const sub = await this.owned(userId, id);
    if (sub.method !== 'BANK_TRANSFER' || (sub.status !== 'PENDING' && sub.status !== 'RECEIPT_SUBMITTED')) {
      throw new ConflictException(`Cannot attach a receipt to a ${sub.status} subscription`);
    }
    const { asset, url } = await this.assets.resolveReceiptForAttach(userId, dto.proofImageUrl);
    try {
      await this.prisma.$transaction(async (tx) => {
        await this.assets.claimExclusive(tx, asset.id, `MarketSubscription:${id}`);
        const { count } = await tx.marketSubscription.updateMany({
          where: { id, status: { in: ['PENDING', 'RECEIPT_SUBMITTED'] } },
          data: { proofImageUrl: url, proofAssetId: asset.id, status: 'RECEIPT_SUBMITTED' },
        });
        if (count !== 1) throw new ConflictException('The subscription changed meanwhile — reload it and try again');
      });
    } catch (err) {
      if (isUniqueViolation(err)) throw new ConflictException('This receipt is already attached to another payment');
      throw err;
    }
    await this.notifications
      .create({
        type: 'PAYMENT_RECEIVED',
        title: 'إيصال اشتراك تاجر في السوق المفتوح',
        message: `${sub.referenceCode} — ${toNumber(sub.amount)} ${sub.currency} (${sub.months} شهر)`,
        link: '/dashboard/market-settings?tab=subscriptions',
        metadata: { marketSubscriptionId: id },
      })
      .catch(() => undefined);
    return this.prisma.marketSubscription.findUniqueOrThrow({ where: { id }, select: SUB_SELECT });
  }

  async cancel(userId: string, id: string) {
    await this.owned(userId, id);
    const { count } = await this.prisma.marketSubscription.updateMany({ where: { id, status: { in: ['PENDING', 'RECEIPT_SUBMITTED'] } }, data: { status: 'CANCELLED' } });
    if (count !== 1) throw new ConflictException('This subscription can no longer be cancelled');
    return this.prisma.marketSubscription.findUniqueOrThrow({ where: { id }, select: SUB_SELECT });
  }

  // ── admin ─────────────────────────────────────────────────────────────────

  async adminList(q: { status?: string; page?: number; limit?: number }) {
    const page = q.page ?? 1;
    const limit = Math.min(100, q.limit ?? 30);
    const where: Prisma.MarketSubscriptionWhereInput = q.status ? { status: q.status as any } : { status: 'RECEIPT_SUBMITTED' };
    const [items, total] = await Promise.all([
      this.prisma.marketSubscription.findMany({ where, orderBy: { createdAt: 'asc' }, skip: (page - 1) * limit, take: limit, select: { ...SUB_SELECT, traderId: true } }),
      this.prisma.marketSubscription.count({ where }),
    ]);
    const traders = await this.prisma.traderProfile.findMany({
      where: { id: { in: items.map((i) => i.traderId) } },
      select: { id: true, companyName: true, countryCode: true, user: { select: { name: true, loginPhone: true } } },
    });
    const byId = new Map(traders.map((x) => [x.id, x]));
    return { items: items.map((i) => ({ ...i, amount: toNumber(i.amount), trader: byId.get(i.traderId) ?? null })), total, page, limit };
  }

  /** Subscribed / exempt traders right now (admin «المشتركون» list). */
  async adminSubscribers(now = new Date()) {
    const plans = await this.prisma.marketTraderPlan.findMany({
      where: { OR: [{ tier: 'EXEMPT' }, { subscribedUntil: { gt: now } }] },
      orderBy: { subscribedUntil: 'desc' },
      take: 500,
    });
    const traders = await this.prisma.traderProfile.findMany({ where: { id: { in: plans.map((p) => p.traderId) } }, select: { id: true, companyName: true, countryCode: true } });
    const byId = new Map(traders.map((x) => [x.id, x]));
    return plans.map((p) => ({ traderId: p.traderId, tier: p.tier, subscribedUntil: p.subscribedUntil, trader: byId.get(p.traderId) ?? null }));
  }

  async approve(id: string, adminId: string, now = new Date()) {
    const out = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT id FROM market_subscriptions WHERE id = ${id} FOR UPDATE`);
      const sub = await tx.marketSubscription.findUnique({ where: { id } });
      if (!sub) throw new NotFoundException('Subscription not found');
      if (sub.status !== 'RECEIPT_SUBMITTED' || !sub.proofImageUrl) {
        throw new BadRequestException(`The subscription must have a submitted receipt (status: ${sub.status})`);
      }
      await tx.marketTraderPlan.upsert({ where: { traderId: sub.traderId }, create: { traderId: sub.traderId }, update: {} });
      await tx.$queryRaw(Prisma.sql`SELECT traderId FROM market_trader_plans WHERE traderId = ${sub.traderId} FOR UPDATE`);
      const plan = await tx.marketTraderPlan.findUniqueOrThrow({ where: { traderId: sub.traderId } });
      const period = subscriptionPeriod(plan.subscribedUntil, now, sub.months);
      await tx.marketSubscription.update({ where: { id }, data: { status: 'ACTIVE', startsAt: period.startsAt, endsAt: period.endsAt, reviewedById: adminId, reviewedAt: now } });
      await tx.marketTraderPlan.update({
        where: { traderId: sub.traderId },
        data: { subscribedUntil: period.endsAt, ...(plan.tier === 'EXEMPT' ? {} : { tier: 'SUBSCRIBED' }) },
      });
      return { traderId: sub.traderId, endsAt: period.endsAt };
    });
    await this.tellActive(out.traderId, id, out.endsAt);
    return this.prisma.marketSubscription.findUniqueOrThrow({ where: { id }, select: SUB_SELECT });
  }

  async reject(id: string, adminId: string, reason: string, now = new Date()) {
    const sub = await this.prisma.marketSubscription.findUnique({ where: { id }, select: { traderId: true } });
    if (!sub) throw new NotFoundException('Subscription not found');
    const { count } = await this.prisma.marketSubscription.updateMany({
      where: { id, status: { in: ['PENDING', 'RECEIPT_SUBMITTED'] } },
      data: { status: 'REJECTED', reviewedById: adminId, reviewedAt: now, rejectionReason: reason },
    });
    if (count !== 1) throw new BadRequestException('This subscription can no longer be rejected');
    await notifyMarket(this.prisma, { traderId: sub.traderId }, 'market.subscription.rejected', { reason }, '/dashboard/market/plan', { marketSubscriptionId: id });
    return this.prisma.marketSubscription.findUniqueOrThrow({ where: { id }, select: SUB_SELECT });
  }

  /** PATCH /admin/market/traders/:id/plan {tier}: EXEMPT (never limited) or back to FREE/SUBSCRIBED by date. */
  async setTier(traderId: string, tier: MarketTier) {
    const exists = await this.prisma.traderProfile.findUnique({ where: { id: traderId }, select: { id: true } });
    if (!exists) throw new NotFoundException('Trader not found');
    return this.prisma.marketTraderPlan.upsert({ where: { traderId }, create: { traderId, tier }, update: { tier } });
  }

  private async tellActive(traderId: string, subscriptionId: string, endsAt: Date) {
    await notifyMarket(
      this.prisma,
      { traderId },
      'market.subscription.active',
      { date: endsAt.toISOString().slice(0, 10) },
      '/dashboard/market/plan',
      { marketSubscriptionId: subscriptionId },
    ).catch((err) => this.logger.warn(`Subscription notice failed: ${(err as Error).message}`));
  }
}
