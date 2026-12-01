import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { clientIdempotencyKey, subscriptionKeyReplay } from '../orders/order-wallet';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { GeoService } from '../geo/geo.service';
import { WalletService } from '../wallet/wallet.service';
import { UploadedAssetService } from '../upload/uploaded-asset.service';
import { getPlatformBankDetails } from '../common/platform-settings.util';
import { formatMoney, t } from '../i18n/i18n';
import { toNumber } from '../common/money.util';
import { CreateSubscriptionDto, SubscriptionReceiptDto } from './dto/providers.dto';
import { effectiveTier, subscriptionAmount, subscriptionPeriod } from './provider-policy';
import { isUniqueViolation, newReference, readProviderSettings } from './providers.common';
import { ProvidersService } from './providers.service';

/** The customer wallet holds this currency only (CustomerWallet.currency default). */
const WALLET_CURRENCY = 'EGP';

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
} satisfies Prisma.ProviderSubscriptionSelect;

/**
 * Phase 2 (SUBSCRIPTION): a provider pays for N months from the wallet
 * (instant, idempotent ledger entry) or by bank transfer with a receipt that
 * finance/admin approves — the same patterns as wallet top-ups.
 */
@Injectable()
export class ProviderSubscriptionsService {
  private readonly logger = new Logger(ProviderSubscriptionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly geo: GeoService,
    private readonly wallet: WalletService,
    private readonly assets: UploadedAssetService,
    private readonly providers: ProvidersService,
  ) {}

  /** GET /provider/subscription: price, my status, methods, bank details and history. */
  async plan(userId: string, now = new Date()) {
    const p = await this.providers.requireProvider(userId);
    const [settings, country, history, balance, bank] = await Promise.all([
      readProviderSettings(this.prisma),
      this.geo.country(p.countryCode),
      this.prisma.providerSubscription.findMany({ where: { providerId: p.id }, orderBy: { createdAt: 'desc' }, take: 20, select: SUB_SELECT }),
      this.wallet.getBalance(userId).catch(() => 0),
      getPlatformBankDetails(this.prisma).catch(() => null),
    ]);
    const monthly = subscriptionAmount(settings, p.countryCode, 1);
    return {
      phase: settings.phase,
      available: settings.phase !== 'OPEN' && monthly != null,
      monthlyPrice: monthly,
      currency: country?.currency ?? null,
      currencyDecimals: country?.currencyDecimals ?? 2,
      tier: effectiveTier(p, now),
      subscribedUntil: p.subscribedUntil,
      freeJobsPerMonth: settings.freeJobsPerMonth,
      methods: {
        wallet: country?.currency === WALLET_CURRENCY,
        bankTransfer: true,
      },
      walletBalance: balance,
      walletCurrency: WALLET_CURRENCY,
      bankDetails: bank,
      history,
    };
  }

  async create(userId: string, dto: CreateSubscriptionDto, now = new Date()) {
    const p = await this.providers.requireProvider(userId);
    const settings = await readProviderSettings(this.prisma, true);
    if (settings.phase === 'OPEN') throw new ConflictException({ statusCode: 409, code: 'SUBSCRIPTIONS_OFF', message: t(p.locale, 'services.subscription.off') });
    const amount = subscriptionAmount(settings, p.countryCode, dto.months);
    const country = await this.geo.country(p.countryCode);
    if (amount == null || !country) throw new BadRequestException({ statusCode: 400, code: 'SUBSCRIPTION_NOT_AVAILABLE', message: t(p.locale, 'services.subscription.noPrice') });

    if (dto.method === 'BANK_TRANSFER') {
      const sub = await this.createRow(p.id, { months: dto.months, amount, currency: country.currency, countryCode: country.code, method: 'BANK_TRANSFER' });
      return { subscription: sub, bankDetails: await getPlatformBankDetails(this.prisma).catch(() => null) };
    }

    // Wallet: instant, one idempotent DEBIT per subscription row.
    if (country.currency !== WALLET_CURRENCY) {
      throw new BadRequestException({ statusCode: 400, code: 'WALLET_CURRENCY', message: t(p.locale, 'services.subscription.walletCurrency') });
    }
    const walletRow = await this.wallet.getOrCreateWallet(userId);
    // Optional client idempotency key (body or Idempotency-Key header): a
    // retried purchase within CLIENT_KEY_WINDOW_MS replays the first one.
    const clientKey = clientIdempotencyKey(dto.idempotencyKey);
    if (clientKey === null) throw new BadRequestException({ statusCode: 400, code: 'INVALID_IDEMPOTENCY_KEY', message: 'Invalid idempotency key' });
    const clientLedgerKey = clientKey ? `provider-subscription-client:${p.id}:${clientKey}` : undefined;
    const reference = newReference('SUB');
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
          const first = await tx.providerSubscription.findFirst({ where: { walletTransactionId: prior.id }, select: { id: true } });
          if (first) return { subId: first.id, entry: null, period: null, replayed: true as const };
        }
      }
      const balance = Number(rows[0]?.balance ?? 0);
      if (balance + 1e-9 < amount) {
        throw new BadRequestException({
          statusCode: 400,
          code: 'WALLET_INSUFFICIENT',
          message: t(p.locale, 'services.subscription.walletBalance', {
            balance: formatMoney(balance, WALLET_CURRENCY, 2, p.locale),
            amount: formatMoney(amount, WALLET_CURRENCY, 2, p.locale),
          }),
        });
      }
      // Lock the provider row so two payments extend one after the other.
      await tx.$queryRaw(Prisma.sql`SELECT id FROM service_provider_profiles WHERE id = ${p.id} FOR UPDATE`);
      const prov = await tx.serviceProviderProfile.findUniqueOrThrow({ where: { id: p.id }, select: { subscribedUntil: true, tier: true } });
      const period = subscriptionPeriod(prov.subscribedUntil, now, dto.months);
      const sub = await tx.providerSubscription.create({
        data: {
          providerId: p.id,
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
        idempotencyKey: clientLedgerKey ?? `provider-subscription:${sub.id}`,
        description: `Montra services subscription ${reference} (${dto.months} month(s))`,
        createdById: userId,
      });
      await tx.providerSubscription.update({ where: { id: sub.id }, data: { walletTransactionId: entry.transactionId } });
      await tx.serviceProviderProfile.update({
        where: { id: p.id },
        data: { subscribedUntil: period.endsAt, ...(prov.tier === 'EXEMPT' ? {} : { tier: 'SUBSCRIBED' }) },
      });
      return { subId: sub.id, entry, period, replayed: false as const };
    });
    if (result.replayed || !result.entry || !result.period) {
      return { subscription: await this.prisma.providerSubscription.findUniqueOrThrow({ where: { id: result.subId }, select: SUB_SELECT }), replayed: true };
    }
    await this.wallet.recordWalletAudit({
      userId,
      actorId: userId,
      type: 'DEBIT',
      reason: 'ADJUSTMENT',
      amount,
      transactionId: result.entry.transactionId,
      balanceAfter: result.entry.balanceAfter,
      description: `Montra services subscription ${reference}`,
    });
    await this.tellActive(userId, result.subId, result.period.endsAt);
    return { subscription: await this.prisma.providerSubscription.findUniqueOrThrow({ where: { id: result.subId }, select: SUB_SELECT }) };
  }

  private async createRow(providerId: string, d: { months: number; amount: number; currency: string; countryCode: string; method: string }) {
    for (let i = 0; i < 4; i++) {
      try {
        return await this.prisma.providerSubscription.create({ data: { providerId, ...d, referenceCode: newReference('SUB') }, select: SUB_SELECT });
      } catch (err) {
        if (!isUniqueViolation(err)) throw err;
      }
    }
    throw new ConflictException('Please try again');
  }

  private async owned(userId: string, id: string) {
    const p = await this.providers.requireProvider(userId);
    const sub = await this.prisma.providerSubscription.findFirst({ where: { id, providerId: p.id } });
    if (!sub) throw new NotFoundException('Subscription not found');
    return { p, sub };
  }

  /** Attach the bank-transfer receipt (POST /upload/receipt first). One receipt backs one payment. */
  async submitReceipt(userId: string, id: string, dto: SubscriptionReceiptDto) {
    const { sub } = await this.owned(userId, id);
    if (sub.method !== 'BANK_TRANSFER' || (sub.status !== 'PENDING' && sub.status !== 'RECEIPT_SUBMITTED')) {
      throw new ConflictException(`Cannot attach a receipt to a ${sub.status} subscription`);
    }
    const { asset, url } = await this.assets.resolveReceiptForAttach(userId, dto.proofImageUrl);
    try {
      await this.prisma.$transaction(async (tx) => {
        await this.assets.claimExclusive(tx, asset.id, `ProviderSubscription:${id}`);
        const { count } = await tx.providerSubscription.updateMany({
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
        title: 'إيصال اشتراك مقدّم خدمة',
        message: `${sub.referenceCode} — ${toNumber(sub.amount)} ${sub.currency} (${sub.months} شهر)`,
        link: '/dashboard/providers/subscriptions',
        metadata: { providerSubscriptionId: id },
      })
      .catch(() => undefined);
    return this.prisma.providerSubscription.findUniqueOrThrow({ where: { id }, select: SUB_SELECT });
  }

  async cancel(userId: string, id: string) {
    await this.owned(userId, id);
    const { count } = await this.prisma.providerSubscription.updateMany({ where: { id, status: { in: ['PENDING', 'RECEIPT_SUBMITTED'] } }, data: { status: 'CANCELLED' } });
    if (count !== 1) throw new ConflictException('This subscription can no longer be cancelled');
    return this.prisma.providerSubscription.findUniqueOrThrow({ where: { id }, select: SUB_SELECT });
  }

  // ── admin / finance ───────────────────────────────────────────────────────

  async adminList(q: { status?: string; page?: number; limit?: number }) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 30;
    const where: Prisma.ProviderSubscriptionWhereInput = q.status ? { status: q.status as any } : { status: 'RECEIPT_SUBMITTED' };
    const [items, total] = await Promise.all([
      this.prisma.providerSubscription.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          ...SUB_SELECT,
          provider: { select: { id: true, displayName: true, countryCode: true, user: { select: { id: true, name: true, loginPhone: true } } } },
        },
      }),
      this.prisma.providerSubscription.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  /** Confirms a bank-transfer receipt: the paid period starts now or where the current one ends. */
  async approve(id: string, adminId: string, now = new Date()) {
    const out = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT id FROM provider_subscriptions WHERE id = ${id} FOR UPDATE`);
      const sub = await tx.providerSubscription.findUnique({ where: { id } });
      if (!sub) throw new NotFoundException('Subscription not found');
      if (sub.status !== 'RECEIPT_SUBMITTED' || !sub.proofImageUrl) {
        throw new BadRequestException(`The subscription must have a submitted receipt (status: ${sub.status})`);
      }
      await tx.$queryRaw(Prisma.sql`SELECT id FROM service_provider_profiles WHERE id = ${sub.providerId} FOR UPDATE`);
      const prov = await tx.serviceProviderProfile.findUniqueOrThrow({ where: { id: sub.providerId }, select: { subscribedUntil: true, tier: true, userId: true } });
      const period = subscriptionPeriod(prov.subscribedUntil, now, sub.months);
      await tx.providerSubscription.update({
        where: { id },
        data: { status: 'ACTIVE', startsAt: period.startsAt, endsAt: period.endsAt, reviewedById: adminId, reviewedAt: now },
      });
      await tx.serviceProviderProfile.update({
        where: { id: sub.providerId },
        data: { subscribedUntil: period.endsAt, ...(prov.tier === 'EXEMPT' ? {} : { tier: 'SUBSCRIBED' }) },
      });
      return { userId: prov.userId, endsAt: period.endsAt };
    });
    await this.tellActive(out.userId, id, out.endsAt);
    return this.prisma.providerSubscription.findUniqueOrThrow({ where: { id }, select: SUB_SELECT });
  }

  async reject(id: string, adminId: string, reason: string, now = new Date()) {
    const sub = await this.prisma.providerSubscription.findUnique({ where: { id }, select: { provider: { select: { userId: true, user: { select: { locale: true } } } } } });
    if (!sub) throw new NotFoundException('Subscription not found');
    const { count } = await this.prisma.providerSubscription.updateMany({
      where: { id, status: { in: ['PENDING', 'RECEIPT_SUBMITTED'] } },
      data: { status: 'REJECTED', reviewedById: adminId, reviewedAt: now, rejectionReason: reason },
    });
    if (count !== 1) throw new BadRequestException('This subscription can no longer be rejected');
    const locale = sub.provider.user?.locale ?? 'ar';
    await this.notifications
      .create({
        userId: sub.provider.userId,
        type: 'PAYMENT_RECEIVED',
        title: t(locale, 'services.subscription.rejected.title'),
        message: t(locale, 'services.subscription.rejected.body', { reason }),
        link: '/provider/subscription',
        metadata: { kind: 'PROVIDER_SUBSCRIPTION', providerSubscriptionId: id },
      })
      .catch(() => undefined);
    return this.prisma.providerSubscription.findUniqueOrThrow({ where: { id }, select: SUB_SELECT });
  }

  private async tellActive(userId: string, subscriptionId: string, endsAt: Date) {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { locale: true } });
    const locale = u?.locale ?? 'ar';
    const date = endsAt.toISOString().slice(0, 10);
    await this.notifications
      .create({
        userId,
        type: 'PAYMENT_RECEIVED',
        title: t(locale, 'services.subscription.active.title'),
        message: t(locale, 'services.subscription.active.body', { date }),
        link: '/provider/subscription',
        metadata: { kind: 'PROVIDER_SUBSCRIPTION', providerSubscriptionId: subscriptionId },
      })
      .catch((err) => this.logger.warn(`Subscription notice failed: ${(err as Error).message}`));
  }
}
