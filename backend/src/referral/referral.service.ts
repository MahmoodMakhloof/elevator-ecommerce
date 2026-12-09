import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { CronLockService } from '../common/cron-lock.service';
import { Prisma } from '@prisma/client';
import { emitNotificationCreated } from '../notifications/notification-events';
import { money, notificationI18n } from '../notifications/notification-i18n';
import { formatMoney, t } from '../i18n/i18n';
import { siteUrl } from '../growth/growth-qr.service';
import { PrismaService } from '../prisma/prisma.service';
import { readRegistryNumbers } from '../settings/settings-reader';
import { WalletService } from '../wallet/wallet.service';
import {
  PayoutDecision, SETTING_KEYS, cleanCode, decidePayout, deviceKey, flagReason, isQualified, makeReferralCode, maskInvitee, monthStart,
  parseAmounts, parseQualifyOn, phoneKey, rewardFor, shareText, whatsappShareLink,
} from './referral-rules';

/** How often the sweep looks for invited accounts that completed their first order. */
const SWEEP_MS = 5 * 60_000;
const SWEEP_BATCH = 500;

const isUnique = (e: unknown) => (e as { code?: string })?.code === 'P2002';
const NUM_KEYS = [SETTING_KEYS.enabled, SETTING_KEYS.monthlyCap, SETTING_KEYS.withdrawable, SETTING_KEYS.flagSameDevice, SETTING_KEYS.qualifyWithinDays] as const;

export interface SignupContext {
  ip?: string | null;
  userAgent?: string | null;
  /** Random install id from the app / website (never stored raw). */
  deviceId?: string | null;
}

/**
 * «هات زميلك»: invite code → sign-up bound to the inviter → first request → wallet credit.
 * Binding and paying are best-effort from the caller's point of view (a failure here never fails a sign-up
 * or a request) but never half-done: the reward and the row change commit together, once.
 */
@Injectable()
export class ReferralService {
  private readonly logger = new Logger(ReferralService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly wallet: WalletService,
    private readonly cronLock: CronLockService,
  ) {}

  private async settings() {
    const n = await readRegistryNumbers(this.prisma as any, NUM_KEYS);
    let amounts: Record<string, number> = {};
    let qualifyOnRaw: string | null = null;
    try {
      const rows = await this.prisma.systemSetting.findMany({
        where: { key: { in: [SETTING_KEYS.rewardAmounts, SETTING_KEYS.qualifyOn] } },
        select: { key: true, value: true },
      });
      const get = (k: string) => rows.find((r) => r.key === k)?.value ?? null;
      amounts = parseAmounts(get(SETTING_KEYS.rewardAmounts) ?? '{}');
      qualifyOnRaw = get(SETTING_KEYS.qualifyOn);
    } catch (err) {
      this.logger.warn(`Referral settings unreadable: ${(err as Error).message}`);
    }
    return {
      enabled: n[SETTING_KEYS.enabled] === 1,
      monthlyCap: Math.max(1, Math.floor(n[SETTING_KEYS.monthlyCap])),
      withdrawable: n[SETTING_KEYS.withdrawable] === 1,
      flagSameDevice: n[SETTING_KEYS.flagSameDevice] === 1,
      qualifyOn: parseQualifyOn(qualifyOnRaw),
      qualifyWithinDays: Math.max(1, Math.floor(n[SETTING_KEYS.qualifyWithinDays] || 90)),
      amounts,
    };
  }

  /** The user's own code (created on first use). */
  async codeFor(userId: string): Promise<string> {
    const existing = await this.prisma.referralCode.findUnique({ where: { userId }, select: { code: true } });
    if (existing) return existing.code;
    for (let attempt = 0; attempt < 8; attempt++) {
      try {
        return (await this.prisma.referralCode.create({ data: { userId, code: makeReferralCode() }, select: { code: true } })).code;
      } catch (err) {
        if (!isUnique(err)) throw err;
        const raced = await this.prisma.referralCode.findUnique({ where: { userId }, select: { code: true } });
        if (raced) return raced.code;
      }
    }
    throw new BadRequestException('Could not create an invite code, please retry');
  }

  /** GET /referral/me */
  async me(userId: string, locale: 'ar' | 'en' = 'ar') {
    const [cfg, user] = await Promise.all([
      this.settings(),
      this.prisma.user.findUnique({ where: { id: userId }, select: { countryCode: true } }),
    ]);
    const code = await this.codeFor(userId);
    const url = `${siteUrl()}/invite/${code}`;
    const text = shareText(locale, code, url);
    const country = user?.countryCode ? await this.prisma.country.findUnique({ where: { code: user.countryCode }, select: { currency: true } }) : null;
    const rows = await this.prisma.referral.findMany({ where: { referrerId: userId }, orderBy: { createdAt: 'desc' }, take: 100 });
    const users = rows.length
      ? await this.prisma.user.findMany({ where: { id: { in: rows.map((r) => r.referredUserId) } }, select: { id: true, name: true, loginPhone: true } })
      : [];
    const byId = new Map(users.map((u) => [u.id, u]));
    const rewarded = rows.filter((r) => r.status === 'REWARDED');
    const earned = rewarded.reduce((sum, r) => sum + Number(r.rewardAmount ?? 0), 0);
    return {
      enabled: cfg.enabled,
      code,
      url,
      shareText: text,
      whatsappUrl: whatsappShareLink(text),
      reward: { amount: rewardFor(cfg.amounts, user?.countryCode), currency: country?.currency ?? null, withdrawable: cfg.withdrawable, qualifyOn: cfg.qualifyOn },
      stats: {
        invited: rows.length,
        qualified: rows.filter((r) => r.qualifiedAt).length,
        rewarded: rewarded.length,
        earned: Math.round(earned * 100) / 100,
        rewardedThisMonth: rewarded.filter((r) => r.rewardedAt && r.rewardedAt >= monthStart(new Date())).length,
        monthlyCap: cfg.monthlyCap,
      },
      invites: rows.map((r) => ({
        id: r.id,
        who: maskInvitee(byId.get(r.referredUserId)?.name, byId.get(r.referredUserId)?.loginPhone),
        // The inviter sees a simple state, not the review machinery.
        state: r.status === 'REWARDED' ? 'REWARDED' : r.status === 'REJECTED' ? 'REJECTED' : r.qualifiedAt ? 'QUALIFIED' : 'WAITING',
        rewardAmount: r.status === 'REWARDED' ? Number(r.rewardAmount ?? 0) : null,
        rewardCurrency: r.rewardCurrency,
        createdAt: r.createdAt.toISOString(),
      })),
    };
  }

  /** Called once for a brand-new account that arrived with a ref code. Never throws. */
  async bindOnSignup(newUserId: string, rawCode: unknown, ctx: SignupContext = {}): Promise<boolean> {
    try {
      const code = cleanCode(rawCode);
      if (!code) return false;
      const cfg = await this.settings();
      if (!cfg.enabled) return false;
      const owner = await this.prisma.referralCode.findUnique({ where: { code }, select: { userId: true } });
      if (!owner || owner.userId === newUserId) return false;
      const [me, inviter] = await Promise.all([
        this.prisma.user.findUnique({ where: { id: newUserId }, select: { loginPhone: true, phone: true, countryCode: true } }),
        this.prisma.user.findUnique({ where: { id: owner.userId }, select: { loginPhone: true, phone: true, countryCode: true, isActive: true } }),
      ]);
      const pKey = phoneKey(me?.loginPhone ?? me?.phone);
      if (!me || !inviter || !inviter.isActive || !pKey) return false;
      const dKey = deviceKey(ctx.ip, ctx.userAgent, ctx.deviceId);
      const sameDeviceOthers = dKey ? await this.prisma.referral.count({ where: { deviceKey: dKey } }) : 0;
      const flag = flagReason({
        flagSameDevice: cfg.flagSameDevice,
        sameDeviceOthers,
        samePhoneAsReferrer: pKey === phoneKey(inviter.loginPhone ?? inviter.phone),
      });
      await this.prisma.referral.create({
        data: {
          referrerId: owner.userId,
          referredUserId: newUserId,
          code,
          countryCode: inviter.countryCode ?? me.countryCode ?? null,
          phoneKey: pKey,
          deviceKey: dKey,
          status: flag ? 'FLAGGED' : 'PENDING',
          flagReason: flag,
        },
      });
      // The earlier look-alikes that are still waiting go to review too.
      if (flag === 'SAME_DEVICE' && dKey) {
        await this.prisma.referral.updateMany({
          where: { deviceKey: dKey, status: 'PENDING', qualifiedAt: null },
          data: { status: 'FLAGGED', flagReason: 'SAME_DEVICE' },
        });
      }
      return true;
    } catch (err) {
      // A unique clash = this phone or account was already invited: nothing to do.
      if (!isUnique(err)) this.logger.warn(`Referral not bound: ${(err as Error).message}`);
      return false;
    }
  }

  /**
   * Every few minutes: invited accounts that completed their first order (setting referral.qualifyOn)
   * are marked qualified, and qualified PENDING ones are paid. A sweep instead of hooks in the order and
   * market code, so every path that completes a deal or a delivery counts, and a failed payout is retried.
   */
  @Interval('referral-sweep', SWEEP_MS)
  async sweepTick(): Promise<void> {
    await this.cronLock.withLock('referral-sweep', SWEEP_MS, () => this.sweep()).catch((err) => this.logger.warn(`Referral sweep failed: ${(err as Error).message}`));
  }

  async sweep(now = new Date()): Promise<{ qualified: number; paid: number }> {
    const cfg = await this.settings();
    const since = new Date(now.getTime() - cfg.qualifyWithinDays * 86_400_000);
    const waiting = await this.prisma.referral.findMany({
      where: { qualifiedAt: null, status: { in: ['PENDING', 'FLAGGED'] }, createdAt: { gte: since } },
      select: { id: true, referredUserId: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
      take: SWEEP_BATCH,
    });
    let qualified = 0;
    if (waiting.length) {
      const ids = waiting.map((w) => w.referredUserId);
      const oldest = waiting[0].createdAt;
      const wantDeal = cfg.qualifyOn !== 'DELIVERED';
      const wantDelivered = cfg.qualifyOn !== 'DEAL';
      const [asBuyer, asTrader, delivered] = await Promise.all([
        wantDeal
          ? this.prisma.partOfferContactReveal.findMany({ where: { userId: { in: ids }, createdAt: { gte: oldest } }, select: { userId: true, createdAt: true } })
          : Promise.resolve([]),
        wantDeal
          ? this.prisma.partOfferContactReveal.findMany({
              where: { createdAt: { gte: oldest }, offer: { trader: { userId: { in: ids } } } },
              select: { createdAt: true, offer: { select: { trader: { select: { userId: true } } } } },
            })
          : Promise.resolve([]),
        wantDelivered
          ? this.prisma.order.findMany({ where: { userId: { in: ids }, status: 'DELIVERED' }, select: { userId: true, createdAt: true } })
          : Promise.resolve([]),
      ]);
      const after = (rows: Array<{ uid: string | null | undefined; at: Date }>) => {
        const m = new Map<string, Date>();
        rows.forEach((r) => r.uid && (!m.has(r.uid) || r.at < m.get(r.uid)!) && m.set(r.uid, r.at));
        return m;
      };
      const deals = after([
        ...(asBuyer as Array<{ userId: string; createdAt: Date }>).map((r) => ({ uid: r.userId, at: r.createdAt })),
        ...(asTrader as Array<{ createdAt: Date; offer: { trader: { userId: string | null } | null } }>).map((r) => ({ uid: r.offer?.trader?.userId, at: r.createdAt })),
      ]);
      const deliveries = after((delivered as Array<{ userId: string; createdAt: Date }>).map((r) => ({ uid: r.userId, at: r.createdAt })));
      for (const w of waiting) {
        // Only what happened after the invite counts.
        const deal = (deals.get(w.referredUserId)?.getTime() ?? 0) >= w.createdAt.getTime();
        const done = isQualified(cfg.qualifyOn, { deal, delivered: (deliveries.get(w.referredUserId)?.getTime() ?? 0) >= w.createdAt.getTime() });
        if (!done) continue;
        const r = await this.prisma.referral.updateMany({ where: { id: w.id, qualifiedAt: null }, data: { qualifiedAt: now } });
        qualified += r.count;
      }
    }
    // Pay what is qualified and not held (includes payouts that failed on an earlier tick).
    const due = await this.prisma.referral.findMany({ where: { status: 'PENDING', qualifiedAt: { not: null } }, select: { id: true }, take: SWEEP_BATCH });
    let paid = 0;
    for (const d of due) {
      try {
        if ((await this.pay(d.id, null, now)).status === 'REWARDED') paid++;
      } catch (err) {
        this.logger.warn(`Referral ${d.id} not paid: ${(err as Error).message}`);
      }
    }
    return { qualified, paid };
  }

  /** Decide and pay one qualified referral. `adminId` set = an admin approved it (cap and flag lifted). */
  async pay(id: string, adminId: string | null, now = new Date()): Promise<{ status: string }> {
    const row = await this.prisma.referral.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Referral not found');
    if (row.status === 'REWARDED' || row.status === 'REJECTED') return { status: row.status };
    if (!row.qualifiedAt) return { status: row.status };
    const cfg = await this.settings();
    const inviter = await this.prisma.user.findUnique({ where: { id: row.referrerId }, select: { countryCode: true } });
    const countryCode = row.countryCode ?? inviter?.countryCode ?? null;
    const country = countryCode ? await this.prisma.country.findUnique({ where: { code: countryCode }, select: { currency: true } }) : null;
    const wallet = await this.prisma.customerWallet.findUnique({ where: { userId: row.referrerId }, select: { currency: true } });
    const rewardedThisMonth = await this.prisma.referral.count({ where: { referrerId: row.referrerId, status: 'REWARDED', rewardedAt: { gte: monthStart(now) } } });
    const decision: PayoutDecision = decidePayout({
      enabled: cfg.enabled,
      amount: rewardFor(cfg.amounts, countryCode),
      rewardedThisMonth,
      monthlyCap: cfg.monthlyCap,
      walletCurrency: wallet?.currency ?? null,
      countryCurrency: country?.currency ?? null,
      adminApproved: !!adminId,
    });
    if (decision.action === 'STOP') {
      await this.prisma.referral.update({ where: { id }, data: { status: decision.status, ...(adminId ? { reviewedById: adminId, reviewedAt: now } : {}) } });
      return { status: decision.status };
    }
    const currency = country?.currency ?? wallet?.currency ?? null;
    if (!currency) {
      // No country currency and no wallet yet: hold it for an admin rather than guess a currency.
      await this.prisma.referral.update({ where: { id }, data: { status: 'HELD' } });
      return { status: 'HELD' };
    }
    try {
      await this.prisma.$transaction(async (tx) => {
        const w = await tx.customerWallet.upsert({ where: { userId: row.referrerId }, create: { userId: row.referrerId, currency }, update: {}, select: { id: true } });
        const entry = await this.wallet.applyEntryTx(tx as any, w.id, {
          type: 'CREDIT',
          reason: 'REFERRAL_REWARD',
          amount: decision.amount,
          reference: `referral:${id}`,
          idempotencyKey: `referral:${id}:reward`,
          description: 'مكافأة دعوة زميل',
          createdById: adminId ?? row.referrerId,
        });
        await tx.referral.update({
          where: { id },
          data: {
            status: 'REWARDED',
            rewardAmount: decision.amount,
            rewardCurrency: currency,
            walletTxId: entry.transactionId,
            rewardedAt: now,
            ...(adminId ? { reviewedById: adminId, reviewedAt: now } : {}),
          },
        });
      });
    } catch (err) {
      // Two payers raced: the other one already credited it.
      if (isUnique(err)) return { status: 'REWARDED' };
      throw err;
    }
    await this.notifyReward(row.referrerId, decision.amount, currency);
    return { status: 'REWARDED' };
  }

  private async notifyReward(userId: string, amount: number, currency: string) {
    try {
      const params = { amount: formatMoney(amount, currency, 2, 'ar') };
      emitNotificationCreated(
        await this.prisma.notification.create({
          data: {
            userId,
            type: 'SYSTEM_ALERT',
            title: t('ar', 'referral.reward.title'),
            message: t('ar', 'referral.reward.body', params),
            link: '/account/wallet',
            metadata: { kind: 'REFERRAL_REWARD', ...notificationI18n('referral.reward.title', 'referral.reward.body', { amount: money(amount, currency) }) } as any,
          },
        }),
      );
    } catch (err) {
      this.logger.warn(`Referral notice failed: ${(err as Error).message}`);
    }
  }

  // ── Admin ──────────────────────────────────────────────────────────────

  async adminReport(q: { from?: string; to?: string; countryCode?: string }, now = new Date()) {
    const end = q.to ? new Date(`${q.to.slice(0, 10)}T00:00:00Z`) : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    end.setUTCDate(end.getUTCDate() + 1);
    const start = q.from ? new Date(`${q.from.slice(0, 10)}T00:00:00Z`) : new Date(end.getTime() - 30 * 86_400_000);
    const where: Prisma.ReferralWhereInput = { createdAt: { gte: start, lt: end }, ...(q.countryCode ? { countryCode: q.countryCode } : {}) };
    const [byStatus, paid, qualified, top, flagged] = await Promise.all([
      this.prisma.referral.groupBy({ by: ['status'], where, _count: { _all: true } }),
      this.prisma.referral.groupBy({ by: ['rewardCurrency'], where: { ...where, status: 'REWARDED' }, _sum: { rewardAmount: true }, _count: { _all: true } }),
      this.prisma.referral.count({ where: { ...where, qualifiedAt: { not: null } } }),
      this.prisma.referral.groupBy({ by: ['referrerId'], where, _count: { _all: true }, orderBy: { _count: { referrerId: 'desc' } }, take: 10 }),
      this.prisma.referral.findMany({ where: { status: 'FLAGGED', ...(q.countryCode ? { countryCode: q.countryCode } : {}) }, orderBy: { createdAt: 'asc' }, take: 200 }),
    ]);
    const ids = [...new Set([...top.map((t) => t.referrerId), ...flagged.flatMap((f) => [f.referrerId, f.referredUserId])])];
    const users = ids.length ? await this.prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, loginPhone: true, role: true } }) : [];
    const byId = new Map(users.map((u) => [u.id, u]));
    const person = (id: string) => {
      const u = byId.get(id);
      return { id, name: u?.name ?? null, phone: u?.loginPhone ?? null, role: u?.role ?? null };
    };
    const counts = Object.fromEntries(byStatus.map((s) => [s.status, s._count._all]));
    const invited = byStatus.reduce((n, s) => n + s._count._all, 0);
    return {
      window: { from: start.toISOString().slice(0, 10), to: new Date(end.getTime() - 1).toISOString().slice(0, 10) },
      invited,
      qualified,
      qualifiedPct: invited ? Math.round((qualified / invited) * 1000) / 10 : null,
      byStatus: counts,
      rewards: paid.map((p) => ({ currency: p.rewardCurrency, count: p._count._all, total: Number(p._sum.rewardAmount ?? 0) })),
      topReferrers: top.map((t) => ({ ...person(t.referrerId), invited: t._count._all })),
      flagged: flagged.map((f) => ({
        id: f.id,
        reason: f.flagReason,
        referrer: person(f.referrerId),
        referred: person(f.referredUserId),
        qualifiedAt: f.qualifiedAt?.toISOString() ?? null,
        sameDeviceCount: 0,
        createdAt: f.createdAt.toISOString(),
      })),
    };
  }

  /** The queue also shows how many accounts share the device, so the admin sees the pattern. */
  async flaggedQueue(countryCode?: string) {
    const report = await this.adminReport({ countryCode });
    const keys = await this.prisma.referral.findMany({ where: { id: { in: report.flagged.map((f) => f.id) } }, select: { id: true, deviceKey: true } });
    const byKey = new Map(keys.map((k) => [k.id, k.deviceKey]));
    const counts = new Map<string, number>();
    const all = [...new Set(keys.map((k) => k.deviceKey).filter(Boolean) as string[])];
    if (all.length) {
      const grouped = await this.prisma.referral.groupBy({ by: ['deviceKey'], where: { deviceKey: { in: all } }, _count: { _all: true } });
      grouped.forEach((g) => g.deviceKey && counts.set(g.deviceKey, g._count._all));
    }
    return report.flagged.map((f) => ({ ...f, sameDeviceCount: counts.get(byKey.get(f.id) ?? '') ?? 0 }));
  }

  /** Admin says yes: clears the review. Pays now if the friend already completed a first order, otherwise waits for it. */
  async approve(id: string, adminId: string) {
    const row = await this.prisma.referral.findUnique({ where: { id }, select: { status: true, qualifiedAt: true } });
    if (!row) throw new NotFoundException('Referral not found');
    if (row.status === 'REWARDED') return { status: 'REWARDED' };
    if (row.status === 'REJECTED') throw new BadRequestException('A rejected referral cannot be approved');
    if (!row.qualifiedAt) {
      await this.prisma.referral.update({ where: { id }, data: { status: 'PENDING', flagReason: null, reviewedById: adminId, reviewedAt: new Date() } });
      return { status: 'PENDING' };
    }
    return this.pay(id, adminId);
  }

  async reject(id: string, adminId: string) {
    const row = await this.prisma.referral.findUnique({ where: { id }, select: { status: true } });
    if (!row) throw new NotFoundException('Referral not found');
    if (row.status === 'REWARDED') throw new BadRequestException('A paid reward cannot be rejected here; adjust the wallet instead');
    await this.prisma.referral.update({ where: { id }, data: { status: 'REJECTED', reviewedById: adminId, reviewedAt: new Date() } });
    return { status: 'REJECTED' };
  }

  /** Total ever credited as invite reward (the withdrawal keeps this out of cash unless allowed). */
  async creditedTotal(walletId: string): Promise<number> {
    const agg = await this.prisma.walletTransaction.aggregate({ where: { walletId, reason: 'REFERRAL_REWARD', type: 'CREDIT' }, _sum: { amount: true } });
    return Number(agg._sum.amount ?? 0);
  }

  async isWithdrawable(): Promise<boolean> {
    return (await this.settings()).withdrawable;
  }
}
