import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { emitNotificationCreated } from '../notifications/notification-events';
import { money, notificationI18n } from '../notifications/notification-i18n';
import { formatMoney, t } from '../i18n/i18n';
import type { MessageKey } from '../i18n/messages/ar';
import { round2, toNumber } from '../common/money.util';
import { WalletService } from './wallet.service';
import { WithdrawalProblem, withdrawalAmount, withdrawalKeys } from './wallet-withdrawal';
import { readRegistryNumber } from '../settings/settings-reader';
import { SETTING_KEYS, withdrawableBalance } from '../referral/referral-rules';
import { DEAL_REWARD_KEYS } from '../ops/deal-reward-rules';

const ERR: Record<WithdrawalProblem, MessageKey> = {
  AMOUNT: 'wallet.withdrawal.err.amount',
  BALANCE: 'wallet.withdrawal.err.balance',
  PENDING: 'wallet.withdrawal.err.pending',
  DETAILS: 'wallet.withdrawal.err.details',
};

const arMoney = (amount: number, currency: string) =>
  formatMoney(amount, currency === 'EGP' ? t('ar', 'currency.EGP') : currency, 2, 'ar');

/**
 * «سحب الرصيد» (wallet-withdrawal.ts): request (balance reserved under the
 * wallet row lock, exactly once), finance pays (reference) or rejects (the
 * reserved amount is credited back, exactly once).
 */
@Injectable()
export class WalletWithdrawalService {
  private readonly logger = new Logger(WalletWithdrawalService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly wallet: WalletService,
  ) {}

  private view(w: any) {
    return { ...w, amount: toNumber(w.amount) };
  }

  /** POST /wallet/withdrawals */
  async request(userId: string, dto: { method: string; accountDetails: string; amount?: number }) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { name: true, locale: true } });
    const locale = user?.locale ?? 'ar';
    const wallet = await this.prisma.customerWallet.findUnique({ where: { userId }, select: { id: true, currency: true } });
    if (!wallet) throw this.fail(locale, 'BALANCE', 0);

    // Invite and deal-confirmation rewards are internal credit: with their *.withdrawable setting off
    // they stay out of a cash payout.
    const referralCashable = (await readRegistryNumber(this.prisma as any, SETTING_KEYS.withdrawable)) === 1;
    const dealRewardCashable = (await readRegistryNumber(this.prisma as any, DEAL_REWARD_KEYS.withdrawable)) === 1;
    const nonCashableReasons = [...(referralCashable ? [] : ['REFERRAL_REWARD' as const]), ...(dealRewardCashable ? [] : ['DEAL_CONFIRM_REWARD' as const])];
    const created = await this.prisma.$transaction(async (tx) => {
      // Lock the wallet row first: a second request (or a spend) waits here and
      // then sees the reserved balance and the pending request.
      const rows = (await tx.$queryRaw`SELECT balance FROM customer_wallets WHERE id = ${wallet.id} FOR UPDATE`) as Array<{ balance: unknown }>;
      const fullBalance = toNumber(round2((rows[0]?.balance as any) ?? 0));
      const credited = nonCashableReasons.length
        ? Number((await tx.walletTransaction.aggregate({ where: { walletId: wallet.id, reason: { in: nonCashableReasons }, type: 'CREDIT' }, _sum: { amount: true } }))._sum.amount ?? 0)
        : 0;
      const balance = withdrawableBalance(fullBalance, credited, nonCashableReasons.length === 0);
      const pending = await tx.walletWithdrawal.count({ where: { walletId: wallet.id, status: 'PENDING' } });
      const clean = withdrawalAmount(dto, balance, pending);
      if (clean.ok === false) throw this.fail(locale, clean.code, balance, wallet.currency);
      const w = await tx.walletWithdrawal.create({
        data: {
          walletId: wallet.id,
          userId,
          amount: clean.amount,
          currency: wallet.currency,
          method: dto.method,
          accountDetails: dto.accountDetails.trim(),
          status: 'PENDING',
        },
      });
      await this.wallet.applyEntryTx(tx, wallet.id, {
        type: 'DEBIT',
        reason: 'ADJUSTMENT',
        amount: clean.amount,
        reference: `withdrawal:${w.id}`,
        idempotencyKey: withdrawalKeys.reserve(w.id),
        description: `حجز مبلغ طلب سحب الرصيد (${w.id.slice(0, 8)})`,
        createdById: userId,
      });
      return w;
    });

    // Finance staff: a new item in their queue (their own inbox, not the admin broadcast).
    try {
      const staff = await this.prisma.user.findMany({ where: { role: 'FINANCE', isActive: true }, select: { id: true } });
      const params = { name: user?.name ?? '', amount: arMoney(toNumber(created.amount), created.currency), method: created.method };
      for (const s of staff) {
        emitNotificationCreated(
          await this.prisma.notification.create({
            data: {
              userId: s.id,
              type: 'SYSTEM_ALERT',
              title: t('ar', 'wallet.withdrawal.requested.title'),
              message: t('ar', 'wallet.withdrawal.requested.body', params),
              link: `/dashboard/wallet/withdrawals?id=${created.id}`,
              metadata: { withdrawalId: created.id, kind: 'WALLET_WITHDRAWAL' },
            },
          }),
        );
      }
    } catch (err) {
      this.logger.warn(`Withdrawal alert failed: ${(err as Error).message}`);
    }
    return this.view(created);
  }

  private fail(locale: string, code: WithdrawalProblem, balance: number, currency = 'EGP') {
    const message = t(locale, ERR[code], { balance: formatMoney(balance, currency, 2, locale) });
    const body = { statusCode: code === 'PENDING' ? 409 : 400, code: `WITHDRAWAL_${code}`, message };
    return code === 'PENDING' ? new ConflictException(body) : new BadRequestException(body);
  }

  /** GET /wallet/withdrawals — mine, newest first. */
  async mine(userId: string) {
    const rows = await this.prisma.walletWithdrawal.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 50 });
    return rows.map((w) => this.view(w));
  }

  /** GET /admin/wallet-withdrawals — finance queue. */
  async list(status?: string) {
    const rows = await this.prisma.walletWithdrawal.findMany({
      where: status ? { status: status as any } : {},
      orderBy: { createdAt: status === 'PENDING' || !status ? 'asc' : 'desc' },
      take: 200,
    });
    const users = await this.prisma.user.findMany({
      where: { id: { in: [...new Set(rows.map((r) => r.userId))] } },
      select: { id: true, name: true, loginPhone: true, phone: true, email: true },
    });
    const byId = new Map(users.map((u) => [u.id, u]));
    return rows.map((w) => ({ ...this.view(w), user: byId.get(w.userId) ?? null }));
  }

  /** Finance paid it: record the transfer reference (the amount was reserved at the request). */
  async approve(id: string, financeUserId: string, reference: string, now = new Date()) {
    const ref = String(reference ?? '').trim();
    if (!ref) throw new BadRequestException('A transfer reference is required');
    const claimed = await this.prisma.walletWithdrawal.updateMany({
      where: { id, status: 'PENDING' },
      data: { status: 'PAID', reference: ref.slice(0, 120), processedById: financeUserId, processedAt: now, paidAt: now },
    });
    const w = await this.prisma.walletWithdrawal.findUnique({ where: { id } });
    if (!w) throw new NotFoundException('Withdrawal not found');
    if (claimed.count !== 1) {
      if (w.status === 'PAID') return this.view(w); // idempotent retry
      throw new ConflictException('This withdrawal was already processed');
    }
    await this.notifyCustomer(w.userId, w.id, 'paid', { amount: toNumber(w.amount), currency: w.currency, reference: ref });
    return this.view(w);
  }

  /** Finance rejects: the reserved amount goes back to the wallet, exactly once. */
  async reject(id: string, financeUserId: string, reason: string, now = new Date()) {
    const why = String(reason ?? '').trim();
    if (!why) throw new BadRequestException('A reason is required');
    const w = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.walletWithdrawal.updateMany({
        where: { id, status: 'PENDING' },
        data: { status: 'REJECTED', rejectReason: why.slice(0, 500), processedById: financeUserId, processedAt: now },
      });
      const row = await tx.walletWithdrawal.findUnique({ where: { id } });
      if (!row) throw new NotFoundException('Withdrawal not found');
      if (claimed.count !== 1) {
        if (row.status === 'REJECTED') return { row, fresh: false };
        throw new ConflictException('This withdrawal was already processed');
      }
      await this.wallet.applyEntryTx(tx, row.walletId, {
        type: 'CREDIT',
        reason: 'ADJUSTMENT',
        amount: toNumber(row.amount),
        reference: `withdrawal:${row.id}`,
        idempotencyKey: withdrawalKeys.release(row.id),
        description: `إعادة مبلغ طلب سحب مرفوض (${row.id.slice(0, 8)})`,
        createdById: financeUserId,
      });
      return { row, fresh: true };
    });
    if (w.fresh) await this.notifyCustomer(w.row.userId, w.row.id, 'rejected', { amount: toNumber(w.row.amount), currency: w.row.currency, reason: why });
    return this.view(w.row);
  }

  private async notifyCustomer(userId: string, withdrawalId: string, kind: 'paid' | 'rejected', p: { amount: number; currency: string; reference?: string; reason?: string }) {
    try {
      const title = `wallet.withdrawal.${kind}.title` as MessageKey;
      const body = `wallet.withdrawal.${kind}.body` as MessageKey;
      const arParams = { amount: arMoney(p.amount, p.currency), reference: p.reference ?? '', reason: p.reason ?? '' };
      emitNotificationCreated(
        await this.prisma.notification.create({
          data: {
            userId,
            type: 'SYSTEM_ALERT',
            title: t('ar', title, arParams),
            message: t('ar', body, arParams),
            link: '/account/wallet',
            metadata: {
              withdrawalId,
              kind: 'WALLET_WITHDRAWAL',
              ...notificationI18n(title, body, { amount: money(p.amount, p.currency), reference: p.reference ?? '', reason: p.reason ?? '' }),
            } as any,
          },
        }),
      );
    } catch (err) {
      this.logger.warn(`Withdrawal notice failed: ${(err as Error).message}`);
    }
  }
}
