import { ConflictException, HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { getPlatformBankDetails } from '../common/platform-settings.util';
import { toNumber } from '../common/money.util';
import { readUsedSettings } from '../used-market/used-market.util';
import { PlatformChargesService, chargesLink } from './platform-charges.service';
import { CHARGE_WALLET_CURRENCY, OPEN_STATUSES, chargeKeys, commissionDueAt, commissionForMonth, dueContractMonths } from './platform-charge-policy';

const err = (status: HttpStatus, code: string, message: string) => new HttpException({ statusCode: status, code, message }, status);

/** Creates the invoices: used-market featuring (the seller asks) and maintenance-contract commission (the calendar asks). */
@Injectable()
export class PlatformChargeIssuerService {
  private readonly logger = new Logger(PlatformChargeIssuerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly charges: PlatformChargesService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * POST /me/platform-charges/used-featured: the seller asks to feature a
   * listing. Needs the switch on and a price; an open invoice for the same
   * listing is returned instead of a second one (a double click is harmless).
   */
  async purchaseUsedFeatured(userId: string, listingId: string, now = new Date()) {
    const s = await readUsedSettings(this.prisma);
    if (!s.featuredEnabled) throw err(HttpStatus.CONFLICT, 'FEATURED_OFF', 'Featured listings are not available');
    if (!(s.featuredPrice > 0)) throw err(HttpStatus.CONFLICT, 'FEATURED_NO_PRICE', 'Featured listings have no price set');
    const l = await this.prisma.usedListing.findUnique({ where: { id: listingId }, select: { id: true, sellerUserId: true, status: true, expiresAt: true, reference: true } });
    if (!l || l.sellerUserId !== userId) throw new NotFoundException('Listing not found');
    if (l.status !== 'ACTIVE' || l.expiresAt.getTime() <= now.getTime()) {
      throw err(HttpStatus.CONFLICT, 'LISTING_NOT_ACTIVE', 'Only a live listing can be featured');
    }
    const open = await this.prisma.platformCharge.findFirst({
      where: { kind: 'USED_FEATURED', subjectId: l.id, payerUserId: userId, status: { in: [...OPEN_STATUSES] } },
      orderBy: { createdAt: 'desc' },
    });
    const bank = () => getPlatformBankDetails(this.prisma).catch(() => null);
    if (open) return { charge: PlatformChargesService.view(open, now), bankDetails: await bank() };
    const seq = await this.prisma.platformCharge.count({ where: { kind: 'USED_FEATURED', subjectId: l.id } });
    const { charge } = await this.charges.issue({
      kind: 'USED_FEATURED',
      payerUserId: userId,
      subjectType: 'UsedListing',
      subjectId: l.id,
      description: `تمييز الإعلان ${l.reference} لمدة ${s.featuredDays} يوم`,
      amount: s.featuredPrice,
      currency: CHARGE_WALLET_CURRENCY,
      idempotencyKey: chargeKeys.usedFeatured(l.id, seq),
      meta: { days: s.featuredDays, listingReference: l.reference },
    });
    return { charge: PlatformChargesService.view(charge, now), bankDetails: await bank() };
  }

  /**
   * Daily sweep: one commission invoice per started month of every accepted
   * IN_APP contract (key CONTRACT_COMMISSION:<contract>:<month>, so a re-run,
   * a second instance or a crash halfway creates nothing twice). Montra never
   * holds the contract money: customer and provider settle the monthly price
   * between themselves and the provider owes Montra the frozen commission %.
   */
  async issueContractCommissions(now = new Date()): Promise<{ contracts: number; created: number }> {
    const recent = new Date(now.getTime() - 45 * 86_400_000);
    const contracts = await this.prisma.serviceContract.findMany({
      where: {
        billing: 'IN_APP',
        commissionPercent: { gt: 0 },
        acceptedAt: { not: null },
        startDate: { lte: now },
        OR: [{ status: 'ACTIVE' }, { status: 'COMPLETED', completedAt: { gte: recent } }, { status: 'CANCELLED', cancelledAt: { gte: recent } }],
      },
      orderBy: { id: 'asc' },
      take: 2000,
      select: {
        id: true, reference: true, status: true, billing: true, startDate: true, months: true, acceptedAt: true, cancelledAt: true,
        monthlyPrice: true, currency: true, currencyDecimals: true, commissionPercent: true,
        provider: { select: { userId: true, user: { select: { role: true } } } },
      },
    });
    let created = 0;
    for (const c of contracts) {
      const amount = commissionForMonth(toNumber(c.monthlyPrice), toNumber(c.commissionPercent), c.currencyDecimals);
      if (!(amount > 0)) continue;
      for (const month of dueContractMonths(c, now)) {
        try {
          const { charge, created: isNew } = await this.charges.issue({
            kind: 'CONTRACT_COMMISSION',
            payerUserId: c.provider.userId,
            subjectType: 'ServiceContract',
            subjectId: c.id,
            periodIndex: month,
            description: `عمولة مونترا على عقد الصيانة ${c.reference} — الشهر ${month + 1} من ${c.months}`,
            amount,
            currency: c.currency,
            idempotencyKey: chargeKeys.contractCommission(c.id, month),
            dueAt: commissionDueAt(c.startDate, month),
            meta: { percent: toNumber(c.commissionPercent), monthlyPrice: toNumber(c.monthlyPrice), month: month + 1 },
          });
          if (isNew) {
            created += 1;
            await this.notifications
              .create({
                userId: c.provider.userId,
                type: 'SYSTEM_ALERT',
                title: 'فاتورة عمولة جديدة من مونترا',
                message: `${charge.referenceCode} — ${toNumber(charge.amount)} ${charge.currency}`,
                link: chargesLink(c.provider.user?.role),
                metadata: { platformChargeId: charge.id, kind: 'CONTRACT_COMMISSION' },
              })
              .catch(() => undefined);
          }
        } catch (e) {
          if (e instanceof ConflictException) continue;
          this.logger.warn(`commission invoice ${c.reference}#${month} failed: ${(e as Error).message}`);
        }
      }
    }
    return { contracts: contracts.length, created };
  }
}
