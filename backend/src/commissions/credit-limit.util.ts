import { Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import {
  POLICY_KEYS,
  getNumericSetting,
  effectiveCreditLimit,
} from '../common/platform-settings.util';
import { gte, toNumber } from '../common/money.util';
import { emitNotificationCreated } from '../notifications/notification-events';

const logger = new Logger('CreditLimit');

type Db = Pick<PrismaClient, 'traderProfile' | 'notification' | 'user' | 'systemSetting'>;

/** A trader's effective credit limit; null when unlimited (exempt or feature off). */
export async function resolveEffectiveCreditLimit(
  prisma: Db,
  traderCreditLimit: unknown,
): Promise<number | null> {
  const globalDefault = await getNumericSetting(prisma as any, POLICY_KEYS.CREDIT_LIMIT_DEFAULT);
  const limit = effectiveCreditLimit(
    traderCreditLimit == null ? null : toNumber(traderCreditLimit as any),
    globalDefault,
  );
  return Number.isFinite(limit) ? limit : null;
}

/**
 * Credit control: when a trader's outstanding balance reaches their effective
 * credit limit, flag them as creditBlocked (assignment excludes them live) and
 * notify the trader + admins; lift the block (and say so) when it drops below.
 *
 * Standalone so anything that moves the balance or the limit — accruals,
 * payments, waivers, reversals, an admin editing the limit — can re-run it.
 * Never throws: the money movement that triggered it has already committed.
 */
export async function recheckCreditLimit(prisma: Db, traderId: string): Promise<void> {
  try {
    const trader = await prisma.traderProfile.findUnique({
      where: { id: traderId },
      select: { id: true, companyName: true, commissionBalance: true, creditLimit: true, creditBlocked: true },
    });
    if (!trader) return;

    const limitOrNull = await resolveEffectiveCreditLimit(prisma, trader.creditLimit);
    const limit = limitOrNull ?? Infinity;
    const balance = toNumber(trader.commissionBalance ?? 0);
    const shouldBlock = gte(balance, limit);

    if (shouldBlock === trader.creditBlocked) return;

    await prisma.traderProfile.update({
      where: { id: traderId },
      data: { creditBlocked: shouldBlock },
    });

    if (shouldBlock) {
      logger.warn(`Trader ${trader.companyName} credit-blocked: balance ${balance} >= limit ${limit}`);
      // Announced so an opted-in trader also gets it on WhatsApp.
      emitNotificationCreated(await prisma.notification.create({
        data: {
          traderId,
          type: 'SYSTEM_ALERT',
          title: 'تم إيقاف استقبال طلبات جديدة مؤقتاً',
          message: `رصيد العمولات المستحق عليك (${Math.round(balance)} ج) وصل للحد الائتماني المسموح (${Math.round(limit)} ج). سدّد فاتورة العمولة لاستئناف استقبال الطلبات.`,
          link: '/dashboard/balance',
          metadata: { balance, limit },
        },
      }));
      const admins = await prisma.user.findMany({
        where: { role: 'ADMIN', isActive: true },
        select: { id: true },
      });
      if (admins.length) {
        await prisma.notification.createMany({
          data: admins.map((a) => ({
            userId: a.id,
            type: 'SYSTEM_ALERT' as any,
            title: 'مورّد تجاوز الحد الائتماني',
            message: `المورّد «${trader.companyName}» وصل رصيده المستحق ${Math.round(balance)} ج (الحد: ${Math.round(limit)} ج) وتم إيقاف إسناد طلبات جديدة له تلقائياً.`,
            metadata: { traderId, balance, limit },
          })),
        });
      }
    } else {
      logger.log(`Trader ${trader.companyName} credit-unblocked (balance ${balance} < ${limit})`);
      emitNotificationCreated(await prisma.notification.create({
        data: {
          traderId,
          type: 'SYSTEM_ALERT',
          title: 'تم استئناف استقبال الطلبات',
          message: 'انخفض رصيدك المستحق تحت الحد الائتماني وتم تفعيل استقبال الطلبات الجديدة تلقائياً.',
          link: '/dashboard/balance',
        },
      }));
    }
  } catch (error) {
    logger.error(`checkCreditLimit failed for trader ${traderId}: ${(error as Error).message}`);
  }
}
