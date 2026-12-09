import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { CronLockService } from '../common/cron-lock.service';
import { emitNotificationCreated } from '../notifications/notification-events';
import { money, notificationI18n } from '../notifications/notification-i18n';
import { formatMoney, t } from '../i18n/i18n';
import { PrismaService } from '../prisma/prisma.service';
import { readRegistryNumbers } from '../settings/settings-reader';
import { WalletService } from '../wallet/wallet.service';
import { DEAL_REWARD_KEYS, DealRewardDecision, decideDealReward, monthStart, parseAmounts, rewardFor, sweepWindow } from './deal-reward-rules';

const SWEEP_MS = 10 * 60_000;
const SWEEP_BATCH = 300;
const NUM_KEYS = [DEAL_REWARD_KEYS.monthlyCap, DEAL_REWARD_KEYS.holdHours, DEAL_REWARD_KEYS.windowDays, DEAL_REWARD_KEYS.withdrawable] as const;
const isUnique = (e: unknown) => (e as { code?: string })?.code === 'P2002';

interface Facts {
  boughtFromRevealedTrader: boolean;
  ratedCounted: boolean;
  traderSaysNotSold: boolean;
  countryCurrency: string | null;
  walletCurrency: string | null;
  paidThisMonth: number;
}

/**
 * «اشتريت؟ من مين؟ بكام؟» incentive (docs/DEAL_REWARD.md). A sweep instead of a
 * hook in the deal answer: the reward waits `dealReward.holdHours` so the
 * trader can say the deal did not happen, then pays once per request through
 * the idempotent wallet ledger. Off until `dealReward.amounts` has a country.
 */
@Injectable()
export class DealRewardService {
  private readonly logger = new Logger(DealRewardService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly wallet: WalletService,
    private readonly cronLock: CronLockService,
  ) {}

  async settings() {
    const n = await readRegistryNumbers(this.prisma as any, NUM_KEYS);
    let amounts: Record<string, number> = {};
    try {
      const row = await this.prisma.systemSetting.findUnique({ where: { key: DEAL_REWARD_KEYS.amounts }, select: { value: true } });
      amounts = parseAmounts(row?.value ?? '{}');
    } catch (err) {
      this.logger.warn(`Deal reward amounts unreadable: ${(err as Error).message}`);
    }
    return {
      amounts,
      monthlyCap: n[DEAL_REWARD_KEYS.monthlyCap],
      holdHours: n[DEAL_REWARD_KEYS.holdHours],
      windowDays: n[DEAL_REWARD_KEYS.windowDays],
      withdrawable: n[DEAL_REWARD_KEYS.withdrawable] === 1,
    };
  }

  /** Public: what the «اشتريت؟» card may promise in this country (null = no reward there). */
  async offer(countryCode: string | null | undefined) {
    const cc = String(countryCode ?? '').trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(cc)) return { amount: null, currency: null };
    const cfg = await this.settings();
    const amount = rewardFor(cfg.amounts, cc);
    if (amount === null) return { amount: null, currency: null };
    const country = await this.prisma.country.findUnique({ where: { code: cc }, select: { currency: true } });
    return country ? { amount, currency: country.currency } : { amount: null, currency: null };
  }

  @Interval('deal-reward-sweep', SWEEP_MS)
  async sweepTick(): Promise<void> {
    await this.cronLock
      .withLock('deal-reward-sweep', SWEEP_MS, () => this.sweep())
      .catch((err) => this.logger.warn(`Deal reward sweep failed: ${(err as Error).message}`));
  }

  async sweep(now = new Date()): Promise<{ created: number; paid: number; disputed: number }> {
    const cfg = await this.settings();
    let created = 0;
    let paid = 0;
    if (Object.keys(cfg.amounts).length) {
      const { from, to } = sweepWindow(now, cfg.holdHours, cfg.windowDays);
      const deals = await this.prisma.marketDeal.findMany({
        where: {
          market: 'OPEN',
          outcome: 'BOUGHT',
          traderId: { not: null },
          requestId: { not: null },
          answeredAt: { gte: from, lte: to },
          countryCode: { in: Object.keys(cfg.amounts) },
        },
        select: { id: true },
        orderBy: { answeredAt: 'asc' },
        take: SWEEP_BATCH,
      });
      const known = new Set(
        (await this.prisma.dealConfirmReward.findMany({ where: { dealId: { in: deals.map((d) => d.id) } }, select: { dealId: true } })).map((r) => r.dealId),
      );
      for (const d of deals) {
        if (known.has(d.id)) continue;
        try {
          const r = await this.consider(d.id, null, now, cfg);
          if (r === 'PAID') paid++;
          if (r !== 'WAIT' && r !== 'SKIP') created++;
        } catch (err) {
          this.logger.warn(`Deal reward for ${d.id} failed: ${(err as Error).message}`);
        }
      }
    }
    const disputed = await this.flagDisputes(now);
    return { created, paid, disputed };
  }

  private async facts(deal: { userId: string; requestId: string; traderId: string; countryCode: string }, now: Date): Promise<Facts> {
    const [reveal, review, country, wallet, paidThisMonth] = await Promise.all([
      this.prisma.partOfferContactReveal.findFirst({
        where: { userId: deal.userId, offer: { requestId: deal.requestId, traderId: deal.traderId } },
        select: { traderOutcome: true },
      }),
      this.prisma.review.findFirst({
        where: { userId: deal.userId, excludedReason: null, partOffer: { requestId: deal.requestId, traderId: deal.traderId } },
        select: { id: true },
      }),
      this.prisma.country.findUnique({ where: { code: deal.countryCode }, select: { currency: true } }),
      this.prisma.customerWallet.findUnique({ where: { userId: deal.userId }, select: { currency: true } }),
      this.prisma.dealConfirmReward.count({ where: { userId: deal.userId, status: 'PAID', paidAt: { gte: monthStart(now) } } }),
    ]);
    return {
      boughtFromRevealedTrader: !!reveal,
      ratedCounted: !!review,
      traderSaysNotSold: reveal?.traderOutcome === 'NOT_SOLD',
      countryCurrency: country?.currency ?? null,
      walletCurrency: wallet?.currency ?? null,
      paidThisMonth,
    };
  }

  /**
   * Decide one deal. Creates the reward row the first time a decision other
   * than WAIT/SKIP is reached; `adminId` = an admin approved a held / capped one.
   */
  async consider(dealId: string, adminId: string | null, now = new Date(), cfgIn?: Awaited<ReturnType<DealRewardService['settings']>>): Promise<string> {
    const cfg = cfgIn ?? (await this.settings());
    const deal = await this.prisma.marketDeal.findUnique({
      where: { id: dealId },
      select: { id: true, userId: true, requestId: true, traderId: true, countryCode: true, outcome: true, market: true },
    });
    if (!deal || deal.market !== 'OPEN' || deal.outcome !== 'BOUGHT' || !deal.requestId || !deal.traderId) return 'SKIP';
    const d = { userId: deal.userId, requestId: deal.requestId, traderId: deal.traderId, countryCode: deal.countryCode };
    const f = await this.facts(d, now);
    const decision: DealRewardDecision = decideDealReward({
      amount: rewardFor(cfg.amounts, deal.countryCode),
      ...f,
      monthlyCap: cfg.monthlyCap,
      adminApproved: !!adminId,
    });
    if (decision.action === 'WAIT' || decision.action === 'SKIP') return decision.action;
    const base = { dealId: deal.id, requestId: deal.requestId, userId: deal.userId, traderId: deal.traderId, countryCode: deal.countryCode };
    let row = await this.prisma.dealConfirmReward.findUnique({ where: { dealId: deal.id } });
    if (!row) {
      try {
        row = await this.prisma.dealConfirmReward.create({ data: { ...base, status: 'PENDING' } });
      } catch (err) {
        if (!isUnique(err)) throw err;
        row = await this.prisma.dealConfirmReward.findUnique({ where: { dealId: deal.id } });
      }
    }
    if (!row || row.status === 'PAID' || row.status === 'REJECTED') return row?.status ?? 'SKIP';
    if (decision.action === 'STOP') {
      await this.prisma.dealConfirmReward.update({ where: { id: row.id }, data: { status: decision.status, reason: decision.reason } });
      return decision.status;
    }
    const currency = f.countryCurrency;
    if (!currency) {
      await this.prisma.dealConfirmReward.update({ where: { id: row.id }, data: { status: 'HELD', reason: 'NO_CURRENCY' } });
      return 'HELD';
    }
    const rowId = row.id;
    try {
      await this.prisma.$transaction(async (tx) => {
        const w = await tx.customerWallet.upsert({ where: { userId: deal.userId }, create: { userId: deal.userId, currency }, update: {}, select: { id: true } });
        const entry = await this.wallet.applyEntryTx(tx as any, w.id, {
          type: 'CREDIT',
          reason: 'DEAL_CONFIRM_REWARD',
          amount: decision.amount,
          reference: `deal-reward:${deal.requestId}`,
          idempotencyKey: `deal-reward:${deal.requestId}`,
          description: 'مكافأة تأكيد صفقة وتقييم التاجر',
          createdById: adminId ?? deal.userId,
        });
        await tx.dealConfirmReward.update({
          where: { id: rowId },
          data: {
            status: 'PAID',
            reason: adminId ? 'ADMIN' : null,
            amount: decision.amount,
            currency,
            walletTxId: entry.transactionId,
            paidAt: now,
            ...(adminId ? { reviewedById: adminId, reviewedAt: now } : {}),
          },
        });
      });
    } catch (err) {
      if (isUnique(err)) return 'PAID';
      throw err;
    }
    await this.notifyPaid(deal.userId, decision.amount, currency);
    return 'PAID';
  }

  /** A trader who says «ما تمتش» after the reward was paid: shown to admins, nothing is taken back automatically. */
  private async flagDisputes(now: Date): Promise<number> {
    const paid = await this.prisma.dealConfirmReward.findMany({
      where: { status: 'PAID', disputedAt: null, reviewedAt: null, traderId: { not: null }, paidAt: { gte: new Date(now.getTime() - 90 * 86_400_000) } },
      select: { id: true, userId: true, requestId: true, traderId: true },
      take: SWEEP_BATCH,
    });
    let n = 0;
    for (const r of paid) {
      const reveal = await this.prisma.partOfferContactReveal.findFirst({
        where: { userId: r.userId, traderOutcome: 'NOT_SOLD', offer: { requestId: r.requestId, traderId: r.traderId! } },
        select: { id: true },
      });
      if (!reveal) continue;
      await this.prisma.dealConfirmReward.update({ where: { id: r.id }, data: { disputedAt: now } });
      n++;
    }
    return n;
  }

  private async notifyPaid(userId: string, amount: number, currency: string) {
    try {
      const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { locale: true } });
      const locale = u?.locale ?? 'ar';
      emitNotificationCreated(
        await this.prisma.notification.create({
          data: {
            userId,
            type: 'SYSTEM_ALERT',
            title: t(locale, 'dealReward.title'),
            message: t(locale, 'dealReward.body', { amount: formatMoney(amount, currency, 2, locale) }),
            link: '/wallet',
            metadata: { kind: 'DEAL_CONFIRM_REWARD', ...notificationI18n('dealReward.title', 'dealReward.body', { amount: money(amount, currency) }) } as any,
          },
        }),
      );
    } catch (err) {
      this.logger.warn(`Deal reward notice failed: ${(err as Error).message}`);
    }
  }

  // ── admin ───────────────────────────────────────────────────────────────

  async adminList(q: { status?: string; disputed?: string; page?: number; limit?: number }) {
    const page = Math.max(1, Number(q.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(q.limit) || 50));
    const where = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.disputed === '1' ? { disputedAt: { not: null }, reviewedAt: null } : {}),
    };
    const [items, total, totals] = await Promise.all([
      this.prisma.dealConfirmReward.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.dealConfirmReward.count({ where }),
      this.prisma.dealConfirmReward.groupBy({ by: ['currency'], where: { status: 'PAID' }, _sum: { amount: true }, _count: { _all: true } }),
    ]);
    return {
      items: items.map((r) => ({ ...r, amount: r.amount === null ? null : Number(r.amount) })),
      total,
      page,
      limit,
      paidTotals: totals.map((x) => ({ currency: x.currency, amount: Number(x._sum.amount ?? 0), count: x._count._all })),
    };
  }

  async approve(id: string, adminId: string) {
    const row = await this.prisma.dealConfirmReward.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Reward not found');
    if (row.status === 'PAID' || row.status === 'REJECTED') return { status: row.status };
    return { status: await this.consider(row.dealId, adminId) };
  }

  async reject(id: string, adminId: string) {
    const row = await this.prisma.dealConfirmReward.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Reward not found');
    if (row.status === 'PAID') return { status: 'PAID' };
    await this.prisma.dealConfirmReward.update({ where: { id }, data: { status: 'REJECTED', reason: 'ADMIN', reviewedById: adminId, reviewedAt: new Date() } });
    return { status: 'REJECTED' };
  }

  /** Close a trader dispute on a paid reward after looking at it (money stays; a debit is a separate manual wallet entry). */
  async resolveDispute(id: string, adminId: string) {
    await this.prisma.dealConfirmReward.update({ where: { id }, data: { reviewedById: adminId, reviewedAt: new Date() } });
    return { ok: true };
  }
}
