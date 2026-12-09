import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomInt } from 'crypto';
import { clientIdempotencyKey, subscriptionKeyReplay } from '../orders/order-wallet';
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
import { featuredAmount } from './market-phase';
import { hasFeaturedCapacity, isPlacementLive } from './market-featured';
import { WALLET_CURRENCY } from './market-subscriptions.service';
import { notifyMarket } from './market-notify';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newRef = () => `MF-${Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')}`;
const PLAN_LINK = '/dashboard/market/featured';

const ROW_SELECT = {
  id: true,
  categoryId: true,
  countryCode: true,
  months: true,
  amount: true,
  currency: true,
  method: true,
  status: true,
  referenceCode: true,
  proofImageUrl: true,
  startsAt: true,
  endsAt: true,
  reviewedAt: true,
  rejectionReason: true,
  createdAt: true,
} satisfies Prisma.MarketFeaturedPlacementSelect;

type Row = Prisma.MarketFeaturedPlacementGetPayload<{ select: typeof ROW_SELECT }>;

/**
 * «ظهور مميز» (growth item 8). The payment flow is MarketSubscriptionsService's
 * (wallet: instant, idempotent ledger entry under the wallet row lock; bank
 * transfer: receipt → admin approval), reusing its helpers: client idempotency
 * keys (orders/order-wallet), the period rule (provider-policy.subscriptionPeriod),
 * WalletService.applyEntryTx and the exclusive receipt claim. Admins can also
 * feature a trader for free (method ADMIN).
 *
 * The switch `market.featuredEnabled` (off by default) gates every public
 * effect: purchases are refused, MarketInsightsService.featuredIds returns
 * nobody (no badge, no ranking), the trader
 * screen reports `enabled: false`. Admin placements still save (for testing).
 */
@Injectable()
export class MarketFeaturedService {
  private readonly logger = new Logger(MarketFeaturedService.name);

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
      select: {
        id: true,
        isActive: true,
        countryCode: true,
        user: { select: { locale: true } },
        interestCategories: { select: { categoryId: true, category: { select: { id: true, name: true, nameAr: true } } } },
      },
    });
    if (!tr || !tr.isActive) throw new NotFoundException('Trader profile not found');
    return { ...tr, countryCode: tr.countryCode ?? 'EG', locale: tr.user?.locale ?? 'ar' };
  }

  /** Traders live (or booked ahead: ACTIVE, endsAt in the future) in this category + country. */
  private async bookedTraderIds(db: Prisma.TransactionClient | PrismaService, categoryId: string, countryCode: string, now: Date): Promise<string[]> {
    const rows = await db.marketFeaturedPlacement.findMany({
      where: { categoryId, countryCode, status: 'ACTIVE', endsAt: { gt: now } },
      select: { traderId: true },
    });
    return rows.map((r) => r.traderId);
  }

  private async assertCapacity(db: Prisma.TransactionClient | PrismaService, traderId: string, categoryId: string, countryCode: string, max: number, now: Date, locale: string) {
    const booked = await this.bookedTraderIds(db, categoryId, countryCode, now);
    if (!hasFeaturedCapacity(booked, traderId, max)) {
      throw new ConflictException({ statusCode: 409, code: 'FEATURED_FULL', message: t(locale, 'market.featured.full') });
    }
  }

  /**
   * Serialises placements of one category (all countries): two buyers of its
   * last slot cannot both pass the capacity check.
   */
  private async lockCategory(tx: Prisma.TransactionClient, categoryId: string) {
    await tx.$queryRaw(Prisma.sql`SELECT id FROM categories WHERE id = ${categoryId} FOR UPDATE`);
  }

  /** The end of this trader's last booked placement here, so a new one starts after it. */
  private async currentUntil(db: Prisma.TransactionClient | PrismaService, traderId: string, categoryId: string, countryCode: string, now: Date): Promise<Date | null> {
    const last = await db.marketFeaturedPlacement.findFirst({
      where: { traderId, categoryId, countryCode, status: 'ACTIVE', endsAt: { gt: now } },
      orderBy: { endsAt: 'desc' },
      select: { endsAt: true },
    });
    return last?.endsAt ?? null;
  }

  /**
   * GET /trader/market/featured. Off: `{ enabled: false }` and nothing else (the
   * apps hide the screen). `member`: prices and status only — no owner wallet
   * balance, bank details or payment history.
   */
  async plan(userId: string, now = new Date(), opts: { member?: boolean } = {}) {
    const tr = await this.trader(userId);
    const settings = await this.insights.settings();
    if (!settings.featuredEnabled) return { enabled: false as const };
    const member = opts.member === true;
    const [country, rows, balance, bank] = await Promise.all([
      this.geo.country(tr.countryCode),
      this.prisma.marketFeaturedPlacement.findMany({ where: { traderId: tr.id }, orderBy: { createdAt: 'desc' }, take: 30, select: ROW_SELECT }),
      member ? Promise.resolve(null) : this.wallet.getBalance(userId).catch(() => 0),
      member ? Promise.resolve(null) : getPlatformBankDetails(this.prisma).catch(() => null),
    ]);
    const booked = await Promise.all(tr.interestCategories.map((c) => this.bookedTraderIds(this.prisma, c.categoryId, tr.countryCode, now)));
    const categories = tr.interestCategories.map((c, i) => {
      const live = rows.find((r) => r.categoryId === c.categoryId && r.countryCode === tr.countryCode && isPlacementLive(r, now));
      return {
        id: c.categoryId,
        name: c.category?.name ?? '',
        nameAr: c.category?.nameAr ?? null,
        monthlyPrice: featuredAmount(settings, tr.countryCode, c.categoryId, 1),
        available: hasFeaturedCapacity(booked[i], tr.id, settings.featuredMaxPerCategory),
        featuredUntil: live?.endsAt ?? null,
      };
    });
    const base = {
      enabled: true as const,
      currency: country?.currency ?? null,
      currencyDecimals: country?.currencyDecimals ?? 2,
      categories,
    };
    if (member) return base;
    return {
      ...base,
      methods: { wallet: country?.currency === WALLET_CURRENCY, bankTransfer: true },
      walletBalance: balance,
      walletCurrency: WALLET_CURRENCY,
      bankDetails: bank,
      history: rows.map((r) => ({ ...r, amount: toNumber(r.amount), live: isPlacementLive(r, now) })),
    };
  }

  async create(
    userId: string,
    dto: { categoryId: string; months: number; method: 'WALLET' | 'BANK_TRANSFER'; idempotencyKey?: string },
    now = new Date(),
  ) {
    const tr = await this.trader(userId);
    const settings = await this.insights.settings(true);
    if (!settings.featuredEnabled) throw new ConflictException({ statusCode: 409, code: 'FEATURED_OFF', message: t(tr.locale, 'market.featured.off') });
    if (!tr.interestCategories.some((c) => c.categoryId === dto.categoryId)) {
      throw new BadRequestException({ statusCode: 400, code: 'FEATURED_CATEGORY', message: t(tr.locale, 'market.featured.category') });
    }
    const amount = featuredAmount(settings, tr.countryCode, dto.categoryId, dto.months);
    const country = await this.geo.country(tr.countryCode);
    if (amount == null || !country) {
      throw new BadRequestException({ statusCode: 400, code: 'FEATURED_NOT_AVAILABLE', message: t(tr.locale, 'market.featured.noPrice') });
    }
    await this.assertCapacity(this.prisma, tr.id, dto.categoryId, country.code, settings.featuredMaxPerCategory, now, tr.locale);
    if (dto.method === 'BANK_TRANSFER') {
      const row = await this.createRow({
        traderId: tr.id,
        categoryId: dto.categoryId,
        countryCode: country.code,
        months: dto.months,
        amount,
        currency: country.currency,
        method: 'BANK_TRANSFER',
        createdById: userId,
      });
      return { placement: row, bankDetails: await getPlatformBankDetails(this.prisma).catch(() => null) };
    }
    if (country.currency !== WALLET_CURRENCY) {
      throw new BadRequestException({ statusCode: 400, code: 'WALLET_CURRENCY', message: t(tr.locale, 'market.subscription.walletCurrency') });
    }
    const walletRow = await this.wallet.getOrCreateWallet(userId);
    const clientKey = clientIdempotencyKey(dto.idempotencyKey);
    if (clientKey === null) throw new BadRequestException({ statusCode: 400, code: 'INVALID_IDEMPOTENCY_KEY', message: 'Invalid idempotency key' });
    const clientLedgerKey = clientKey ? `market-featured-client:${tr.id}:${clientKey}` : undefined;
    const reference = newRef();
    const result = await this.prisma.$transaction(async (tx) => {
      const rows = (await tx.$queryRaw(Prisma.sql`SELECT balance FROM customer_wallets WHERE id = ${walletRow.id} FOR UPDATE`)) as Array<{ balance: unknown }>;
      // A retried purchase with the same client key (wallet row locked above): answer with the first one.
      if (clientLedgerKey) {
        const prior = await tx.walletTransaction.findUnique({ where: { idempotencyKey: clientLedgerKey } });
        if (prior) {
          if (subscriptionKeyReplay(prior.createdAt, now) === 'REUSED') {
            throw new ConflictException({ statusCode: 409, code: 'IDEMPOTENCY_KEY_REUSED', message: 'This idempotency key was already used' });
          }
          const first = await tx.marketFeaturedPlacement.findFirst({ where: { walletTransactionId: prior.id }, select: { id: true } });
          if (first) return { id: first.id, entry: null, endsAt: null, replayed: true as const };
        }
      }
      const balance = Number(rows[0]?.balance ?? 0);
      if (balance + 1e-9 < amount) {
        throw new BadRequestException({
          statusCode: 400,
          code: 'WALLET_INSUFFICIENT',
          message: t(tr.locale, 'market.featured.walletBalance', {
            balance: formatMoney(balance, WALLET_CURRENCY, 2, tr.locale),
            amount: formatMoney(amount, WALLET_CURRENCY, 2, tr.locale),
          }),
        });
      }
      // Capacity again under the category lock (two buyers of the last slot: one of them waits here).
      await this.lockCategory(tx, dto.categoryId);
      await this.assertCapacity(tx, tr.id, dto.categoryId, country.code, settings.featuredMaxPerCategory, now, tr.locale);
      const period = subscriptionPeriod(await this.currentUntil(tx, tr.id, dto.categoryId, country.code, now), now, dto.months);
      const row = await tx.marketFeaturedPlacement.create({
        data: {
          traderId: tr.id,
          categoryId: dto.categoryId,
          countryCode: country.code,
          months: dto.months,
          amount,
          currency: country.currency,
          method: 'WALLET',
          status: 'ACTIVE',
          referenceCode: reference,
          startsAt: period.startsAt,
          endsAt: period.endsAt,
          reviewedAt: now,
          createdById: userId,
        },
        select: { id: true },
      });
      const entry = await this.wallet.applyEntryTx(tx, walletRow.id, {
        type: 'DEBIT',
        reason: 'ADJUSTMENT',
        amount,
        reference: row.id,
        idempotencyKey: clientLedgerKey ?? `market-featured:${row.id}`,
        description: `Montra featured placement ${reference} (${dto.months} month(s))`,
        createdById: userId,
      });
      await tx.marketFeaturedPlacement.update({ where: { id: row.id }, data: { walletTransactionId: entry.transactionId } });
      return { id: row.id, entry, endsAt: period.endsAt, replayed: false as const };
    });
    if (result.replayed || !result.entry || !result.endsAt) {
      return { placement: await this.prisma.marketFeaturedPlacement.findUniqueOrThrow({ where: { id: result.id }, select: ROW_SELECT }), replayed: true };
    }
    await this.wallet.recordWalletAudit({
      userId,
      actorId: userId,
      type: 'DEBIT',
      reason: 'ADJUSTMENT',
      amount,
      transactionId: result.entry.transactionId,
      balanceAfter: result.entry.balanceAfter,
      description: `Montra featured placement ${reference}`,
    });
    await this.tellActive(tr.id, result.id, dto.categoryId, result.endsAt);
    return { placement: await this.prisma.marketFeaturedPlacement.findUniqueOrThrow({ where: { id: result.id }, select: ROW_SELECT }) };
  }

  private async createRow(d: {
    traderId: string;
    categoryId: string;
    countryCode: string;
    months: number;
    amount: number;
    currency: string;
    method: string;
    createdById: string;
  }): Promise<Row> {
    for (let i = 0; i < 4; i++) {
      try {
        return await this.prisma.marketFeaturedPlacement.create({ data: { ...d, referenceCode: newRef() }, select: ROW_SELECT });
      } catch (err) {
        if (!isUniqueViolation(err)) throw err;
      }
    }
    throw new ConflictException('Please try again');
  }

  private async owned(userId: string, id: string) {
    const tr = await this.trader(userId);
    const row = await this.prisma.marketFeaturedPlacement.findFirst({ where: { id, traderId: tr.id } });
    if (!row) throw new NotFoundException('Featured placement not found');
    return row;
  }

  /** The bank-transfer receipt (POST /upload/receipt first). One receipt backs one payment. */
  async submitReceipt(userId: string, id: string, dto: { proofImageUrl: string }) {
    const row = await this.owned(userId, id);
    if (row.method !== 'BANK_TRANSFER' || (row.status !== 'PENDING' && row.status !== 'RECEIPT_SUBMITTED')) {
      throw new ConflictException(`Cannot attach a receipt to a ${row.status} placement`);
    }
    const { asset, url } = await this.assets.resolveReceiptForAttach(userId, dto.proofImageUrl);
    try {
      await this.prisma.$transaction(async (tx) => {
        await this.assets.claimExclusive(tx, asset.id, `MarketFeaturedPlacement:${id}`);
        const { count } = await tx.marketFeaturedPlacement.updateMany({
          where: { id, status: { in: ['PENDING', 'RECEIPT_SUBMITTED'] } },
          data: { proofImageUrl: url, proofAssetId: asset.id, status: 'RECEIPT_SUBMITTED' },
        });
        if (count !== 1) throw new ConflictException('The placement changed meanwhile — reload it and try again');
      });
    } catch (err) {
      if (isUniqueViolation(err)) throw new ConflictException('This receipt is already attached to another payment');
      throw err;
    }
    await this.notifications
      .create({
        type: 'PAYMENT_RECEIVED',
        title: 'إيصال ظهور مميز لتاجر',
        message: `${row.referenceCode} — ${toNumber(row.amount)} ${row.currency} (${row.months} شهر)`,
        link: '/dashboard/market-settings?tab=featured',
        metadata: { marketFeaturedPlacementId: id },
      })
      .catch(() => undefined);
    return this.prisma.marketFeaturedPlacement.findUniqueOrThrow({ where: { id }, select: ROW_SELECT });
  }

  async cancel(userId: string, id: string) {
    await this.owned(userId, id);
    const { count } = await this.prisma.marketFeaturedPlacement.updateMany({ where: { id, status: { in: ['PENDING', 'RECEIPT_SUBMITTED'] } }, data: { status: 'CANCELLED' } });
    if (count !== 1) throw new ConflictException('This placement can no longer be cancelled');
    return this.prisma.marketFeaturedPlacement.findUniqueOrThrow({ where: { id }, select: ROW_SELECT });
  }

  // ── admin ─────────────────────────────────────────────────────────────────

  async adminList(q: { status?: string; page?: number; limit?: number }, now = new Date()) {
    const page = q.page ?? 1;
    const limit = Math.min(100, q.limit ?? 30);
    const where: Prisma.MarketFeaturedPlacementWhereInput = q.status ? { status: q.status as any } : { status: 'RECEIPT_SUBMITTED' };
    const [items, total, settings] = await Promise.all([
      this.prisma.marketFeaturedPlacement.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: { ...ROW_SELECT, traderId: true, note: true },
      }),
      this.prisma.marketFeaturedPlacement.count({ where }),
      this.insights.settings(),
    ]);
    const [traders, categories] = await Promise.all([
      this.prisma.traderProfile.findMany({
        where: { id: { in: items.map((i) => i.traderId) } },
        select: { id: true, companyName: true, countryCode: true, user: { select: { name: true, loginPhone: true } } },
      }),
      this.prisma.category.findMany({ where: { id: { in: items.map((i) => i.categoryId) } }, select: { id: true, name: true, nameAr: true } }),
    ]);
    const tById = new Map(traders.map((x) => [x.id, x]));
    const cById = new Map(categories.map((x) => [x.id, x]));
    return {
      enabled: settings.featuredEnabled,
      items: items.map((i) => ({
        ...i,
        amount: toNumber(i.amount),
        live: isPlacementLive(i, now),
        trader: tById.get(i.traderId) ?? null,
        category: cById.get(i.categoryId) ?? null,
      })),
      total,
      page,
      limit,
    };
  }

  /** Manual placement: free, active at once (or right after the trader's current one here). */
  async adminCreate(dto: { traderId: string; categoryId: string; months: number; note?: string }, adminId: string, now = new Date()) {
    const [tr, cat, settings] = await Promise.all([
      this.prisma.traderProfile.findUnique({ where: { id: dto.traderId }, select: { id: true, countryCode: true } }),
      this.prisma.category.findUnique({ where: { id: dto.categoryId }, select: { id: true, name: true, nameAr: true } }),
      this.insights.settings(true),
    ]);
    if (!tr) throw new NotFoundException('Trader not found');
    if (!cat) throw new NotFoundException('Category not found');
    const countryCode = tr.countryCode ?? 'EG';
    const country = await this.geo.country(countryCode);
    if (!country) throw new BadRequestException(`Unknown country ${countryCode}`);
    const id = await this.prisma.$transaction(async (tx) => {
      await this.lockCategory(tx, cat.id);
      await this.assertCapacity(tx, tr.id, cat.id, countryCode, settings.featuredMaxPerCategory, now, 'ar');
      const period = subscriptionPeriod(await this.currentUntil(tx, tr.id, cat.id, countryCode, now), now, dto.months);
      for (let i = 0; i < 4; i++) {
        try {
          const row = await tx.marketFeaturedPlacement.create({
            data: {
              traderId: tr.id,
              categoryId: cat.id,
              countryCode,
              months: dto.months,
              amount: 0,
              currency: country.currency,
              method: 'ADMIN',
              status: 'ACTIVE',
              referenceCode: newRef(),
              startsAt: period.startsAt,
              endsAt: period.endsAt,
              note: dto.note?.trim() || null,
              createdById: adminId,
              reviewedById: adminId,
              reviewedAt: now,
            },
            select: { id: true },
          });
          return row.id;
        } catch (err) {
          if (!isUniqueViolation(err)) throw err;
        }
      }
      throw new ConflictException('Please try again');
    });
    const row = await this.prisma.marketFeaturedPlacement.findUniqueOrThrow({ where: { id }, select: ROW_SELECT });
    // The trader hears about it only when it has a public effect.
    if (settings.featuredEnabled && row.endsAt) await this.tellActive(tr.id, id, cat.id, row.endsAt);
    return row;
  }

  async approve(id: string, adminId: string, now = new Date()) {
    const settings = await this.insights.settings(true);
    const out = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT id FROM market_featured_placements WHERE id = ${id} FOR UPDATE`);
      const row = await tx.marketFeaturedPlacement.findUnique({ where: { id } });
      if (!row) throw new NotFoundException('Featured placement not found');
      if (row.status !== 'RECEIPT_SUBMITTED' || !row.proofImageUrl) {
        throw new BadRequestException(`The placement must have a submitted receipt (status: ${row.status})`);
      }
      await this.lockCategory(tx, row.categoryId);
      await this.assertCapacity(tx, row.traderId, row.categoryId, row.countryCode, settings.featuredMaxPerCategory, now, 'ar');
      const period = subscriptionPeriod(await this.currentUntil(tx, row.traderId, row.categoryId, row.countryCode, now), now, row.months);
      await tx.marketFeaturedPlacement.update({
        where: { id },
        data: { status: 'ACTIVE', startsAt: period.startsAt, endsAt: period.endsAt, reviewedById: adminId, reviewedAt: now },
      });
      return { traderId: row.traderId, categoryId: row.categoryId, endsAt: period.endsAt };
    });
    await this.tellActive(out.traderId, id, out.categoryId, out.endsAt);
    return this.prisma.marketFeaturedPlacement.findUniqueOrThrow({ where: { id }, select: ROW_SELECT });
  }

  async reject(id: string, adminId: string, reason: string, now = new Date()) {
    const row = await this.prisma.marketFeaturedPlacement.findUnique({ where: { id }, select: { traderId: true } });
    if (!row) throw new NotFoundException('Featured placement not found');
    const { count } = await this.prisma.marketFeaturedPlacement.updateMany({
      where: { id, status: { in: ['PENDING', 'RECEIPT_SUBMITTED'] } },
      data: { status: 'REJECTED', reviewedById: adminId, reviewedAt: now, rejectionReason: reason },
    });
    if (count !== 1) throw new BadRequestException('This placement can no longer be rejected');
    await notifyMarket(this.prisma, { traderId: row.traderId }, 'market.featured.rejected', { reason }, PLAN_LINK, { marketFeaturedPlacementId: id });
    return this.prisma.marketFeaturedPlacement.findUniqueOrThrow({ where: { id }, select: ROW_SELECT });
  }

  /**
   * Ends a placement now (any open or active one). No automatic refund: a paid
   * placement ended early is refunded, if at all, from the wallet admin screen.
   */
  async adminEnd(id: string, adminId: string, now = new Date()) {
    const row = await this.prisma.marketFeaturedPlacement.findUnique({ where: { id }, select: { status: true, endsAt: true } });
    if (!row) throw new NotFoundException('Featured placement not found');
    if (!['PENDING', 'RECEIPT_SUBMITTED', 'ACTIVE'].includes(row.status)) throw new BadRequestException('This placement is already closed');
    const endsAt = row.endsAt && row.endsAt < now ? row.endsAt : now;
    const { count } = await this.prisma.marketFeaturedPlacement.updateMany({
      where: { id, status: row.status },
      data: { status: 'CANCELLED', endsAt, reviewedById: adminId, reviewedAt: now },
    });
    if (count !== 1) throw new ConflictException('The placement changed meanwhile — reload it and try again');
    return this.prisma.marketFeaturedPlacement.findUniqueOrThrow({ where: { id }, select: ROW_SELECT });
  }

  private async tellActive(traderId: string, placementId: string, categoryId: string, endsAt: Date) {
    const cat = await this.prisma.category.findUnique({ where: { id: categoryId }, select: { name: true, nameAr: true } }).catch(() => null);
    await notifyMarket(
      this.prisma,
      { traderId },
      'market.featured.active',
      { category: cat?.nameAr || cat?.name || '', date: endsAt.toISOString().slice(0, 10) },
      PLAN_LINK,
      { marketFeaturedPlacementId: placementId },
    ).catch((err) => this.logger.warn(`Featured notice failed: ${(err as Error).message}`));
  }
}
