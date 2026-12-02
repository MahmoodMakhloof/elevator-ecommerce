import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TendersService } from './tenders.service';
import { TenderPaymentsService } from './tender-payments.service';
import { notifyTender, tenderError } from './tenders.util';
import { TenderStatus, customerTenderRecord, tenderTeaser } from './tender-policy';

const num = (v: unknown) => Number((v as { toString(): string })?.toString?.() ?? v);

/**
 * Admin side: list/moderate tenders, finance queue for fee receipts, KPIs.
 * Admins see participant/bid COUNTS before close, never amounts (the detail
 * goes through TendersService.ownerDetail → bidsForOwner).
 */
@Injectable()
export class TendersAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenders: TendersService,
  ) {}

  async list(q: { status?: string; countryCode?: string; q?: string; hidden?: string; page?: number; pageSize?: number }) {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 25;
    const where: Prisma.TenderWhereInput = {
      ...(q.status ? { status: q.status as any } : {}),
      ...(q.countryCode ? { countryCode: q.countryCode } : {}),
      ...(q.hidden === 'true' ? { hiddenAt: { not: null } } : q.hidden === 'false' ? { hiddenAt: null } : {}),
      ...(q.q ? { OR: [{ title: { contains: q.q } }, { reference: { contains: q.q.toUpperCase() } }] } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.tender.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          _count: { select: { items: true, files: true } },
          participants: { where: { status: { in: ['JOINED', 'REFUNDED'] } }, select: { id: true } },
          bids: { where: { status: 'SUBMITTED' }, select: { id: true } },
        },
      }),
      this.prisma.tender.count({ where }),
    ]);
    const users = await this.prisma.user.findMany({
      where: { id: { in: [...new Set(rows.map((r) => r.customerId))] } },
      select: { id: true, name: true, loginPhone: true, phone: true, proType: true, proCompanyName: true },
    });
    return {
      items: rows.map((t) => ({
        ...tenderTeaser(t as any),
        createdAt: t.createdAt,
        creationFee: num(t.creationFee),
        participantsCount: t.participants.length,
        bidsCount: t.bids.length,
        hidden: !!t.hiddenAt,
        customer: users.find((u) => u.id === t.customerId) ?? null,
      })),
      total,
      page,
      pageSize,
    };
  }

  async detail(id: string) {
    const t = await this.prisma.tender.findUnique({ where: { id }, select: { customerId: true } });
    if (!t) throw new NotFoundException('Tender not found');
    const [detail, customer, participants] = await Promise.all([
      this.tenders.ownerDetail(t.customerId, id, { asAdmin: true }),
      this.prisma.user.findUnique({ where: { id: t.customerId }, select: { id: true, name: true, loginPhone: true, phone: true, proType: true, proCompanyName: true, countryCode: true } }),
      this.prisma.tenderParticipant.findMany({
        where: { tenderId: id },
        select: { id: true, userId: true, kind: true, traderId: true, status: true, joinedAt: true, createdAt: true, bid: { select: { status: true, updatedAt: true } } },
      }),
    ]);
    const users = await this.prisma.user.findMany({
      where: { id: { in: participants.map((p) => p.userId) } },
      select: { id: true, name: true, proCompanyName: true, loginPhone: true },
    });
    const record = (await this.tenders.customerRecords([t.customerId])).get(t.customerId) ?? null;
    return {
      ...detail,
      customer: customer ? { ...customer, record } : customer,
      // Who joined and whether they bid — never what they bid (see detail.bids after close).
      participants: participants.map((p) => ({
        ...p,
        user: users.find((u) => u.id === p.userId) ?? null,
        bid: p.bid ? { status: p.bid.status, updatedAt: p.bid.updatedAt } : null,
      })),
    };
  }

  async hide(id: string, adminId: string, reason: string) {
    const t = await this.prisma.tender.findUnique({ where: { id } });
    if (!t) throw new NotFoundException('Tender not found');
    await this.prisma.tender.update({ where: { id }, data: { hiddenAt: new Date(), hiddenById: adminId, hideReason: reason } });
    await notifyTender(this.prisma, t.customerId, 'owner', t, 'hidden', { reason });
    return { hidden: true };
  }

  async unhide(id: string) {
    const { count } = await this.prisma.tender.updateMany({ where: { id }, data: { hiddenAt: null, hiddenById: null, hideReason: null } });
    if (!count) throw new NotFoundException('Tender not found');
    return { hidden: false };
  }

  cancel(id: string, adminId: string, reason: string, refundCreationFee?: boolean) {
    return this.tenders.cancelTender(id, 'ADMIN', adminId, reason, refundCreationFee);
  }

  async payments(q: { status?: string; page?: number; pageSize?: number }) {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 50;
    const where: Prisma.TenderPaymentWhereInput = q.status ? { status: q.status as any } : { status: { in: ['RECEIPT_SUBMITTED', 'REFUND_DUE'] } };
    const [rows, total] = await Promise.all([
      this.prisma.tenderPayment.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { tender: { select: { id: true, reference: true, title: true, status: true, countryCode: true } } },
      }),
      this.prisma.tenderPayment.count({ where }),
    ]);
    const payers = await this.prisma.user.findMany({
      where: { id: { in: [...new Set(rows.map((r) => r.payerId))] } },
      select: { id: true, name: true, loginPhone: true, email: true, proCompanyName: true },
    });
    return {
      items: rows.map((p) => ({
        ...TenderPaymentsService.view(p),
        proofImageUrl: p.proofImageUrl,
        refundReference: p.refundReference,
        tender: p.tender,
        payer: payers.find((u) => u.id === p.payerId) ?? null,
      })),
      total,
      page,
      pageSize,
    };
  }

  confirm(paymentId: string, adminId: string) {
    return this.tenders.confirmPayment(paymentId, adminId);
  }

  reject(paymentId: string, adminId: string, reason: string) {
    return this.tenders.rejectPayment(paymentId, adminId, reason);
  }

  /** A REFUND_DUE (non-wallet currency) refund that finance paid back by hand. */
  async markRefunded(paymentId: string, adminId: string, reference: string) {
    const { count } = await this.prisma.tenderPayment.updateMany({
      where: { id: paymentId, status: 'REFUND_DUE' },
      data: { status: 'REFUNDED', refundedAt: new Date(), refundReference: reference, reviewedById: adminId },
    });
    if (!count) throw tenderError(HttpStatus.CONFLICT, 'PAYMENT_STATE', 'Only a REFUND_DUE payment can be marked refunded');
    return { refunded: true };
  }

  async kpis(q: { countryCode?: string; days?: number }) {
    const since = new Date(Date.now() - (q.days ?? 30) * 86_400_000);
    const country = q.countryCode ? { countryCode: q.countryCode } : {};
    const [byStatus, created, published, awarded, closedish, joined, bidsSubmitted, feeRows, refundRows, receiptsPending] = await Promise.all([
      this.prisma.tender.groupBy({ by: ['status'], where: country, _count: { _all: true } }),
      this.prisma.tender.count({ where: { ...country, createdAt: { gte: since } } }),
      this.prisma.tender.count({ where: { ...country, publishedAt: { gte: since } } }),
      this.prisma.tender.count({ where: { ...country, awardedAt: { gte: since } } }),
      this.prisma.tender.count({ where: { ...country, OR: [{ closedAt: { gte: since } }, { expiredAt: { gte: since } }] } }),
      this.prisma.tenderParticipant.count({ where: { status: { in: ['JOINED', 'REFUNDED'] }, joinedAt: { gte: since }, tender: country } }),
      this.prisma.tenderBid.count({ where: { status: 'SUBMITTED', submittedAt: { gte: since }, tender: country } }),
      this.prisma.tenderPayment.groupBy({ by: ['currency', 'purpose'], where: { status: { in: ['CONFIRMED', 'REFUNDED', 'REFUND_DUE'] }, createdAt: { gte: since }, tender: country }, _sum: { amount: true }, _count: { _all: true } }),
      this.prisma.tenderPayment.groupBy({ by: ['currency'], where: { status: 'REFUNDED', refundedAt: { gte: since }, tender: country }, _sum: { amount: true }, _count: { _all: true } }),
      this.prisma.tenderPayment.count({ where: { status: 'RECEIPT_SUBMITTED' } }),
    ]);
    return {
      since,
      byStatus: Object.fromEntries(byStatus.map((r) => [r.status, r._count._all])),
      created,
      published,
      closedOrExpired: closedish,
      awarded,
      awardRate: closedish ? Math.round((awarded / closedish) * 100) : null,
      companiesJoined: joined,
      bidsSubmitted,
      feesCollected: feeRows.map((r) => ({ currency: r.currency, purpose: r.purpose, amount: num(r._sum.amount ?? 0), count: r._count._all })),
      refunds: refundRows.map((r) => ({ currency: r.currency, amount: num(r._sum.amount ?? 0), count: r._count._all })),
      receiptsPending,
      ...(await this.trustKpis(country, since)),
    };
  }

  /**
   * Seriousness and after-award KPIs: share of new tenders with scale filled,
   * follow-up answers of both sides, company → customer ratings, customers'
   * award rate («نسبة الترسية») over everyone who published.
   */
  private async trustKpis(country: { countryCode?: string }, since: Date) {
    const [created, withScale, owner, bidder, followUpsAsked, custReviews, customers] = await Promise.all([
      this.prisma.tender.count({ where: { ...country, createdAt: { gte: since }, publishedAt: { not: null } } }),
      this.prisma.tender.count({ where: { ...country, createdAt: { gte: since }, publishedAt: { not: null }, OR: [{ buildingType: { not: null } }, { elevatorsCount: { not: null } }, { valueBand: { not: null } }, { floors: { not: null } }] } }),
      this.prisma.tender.groupBy({ by: ['ownerProgress'], where: { ...country, ownerProgressAt: { gte: since } }, _count: { _all: true } }),
      this.prisma.tender.groupBy({ by: ['bidderProgress'], where: { ...country, bidderProgressAt: { gte: since } }, _count: { _all: true } }),
      this.prisma.tender.count({ where: { ...country, followUpAt: { gte: since } } }),
      this.prisma.tenderCustomerReview.aggregate({ where: { createdAt: { gte: since }, tender: country }, _count: { _all: true }, _avg: { rating: true } }),
      this.prisma.tender.findMany({ where: { ...country, publishedAt: { not: null } }, select: { customerId: true, status: true, publishedAt: true, closedAt: true, cancelledBy: true }, take: 20_000 }),
    ]);
    const byCustomer = new Map<string, typeof customers>();
    for (const t of customers) byCustomer.set(t.customerId, [...(byCustomer.get(t.customerId) ?? []), t]);
    const rates: number[] = [];
    for (const rows of byCustomer.values()) {
      const r = customerTenderRecord(rows.map((x) => ({ ...x, status: x.status as TenderStatus })), new Date());
      if (r.awardRate != null) rates.push(r.awardRate);
    }
    const tally = (rows: Array<Record<string, unknown> & { _count: { _all: number } }>, key: string) =>
      Object.fromEntries(rows.filter((r) => r[key]).map((r) => [String(r[key]), r._count._all]));
    return {
      scaleFilledRate: created ? Math.round((withScale / created) * 100) : null,
      followUp: { asked: followUpsAsked, owner: tally(owner as any, 'ownerProgress'), company: tally(bidder as any, 'bidderProgress') },
      customerRatings: { count: custReviews._count._all, average: custReviews._avg.rating ? Math.round(custReviews._avg.rating * 10) / 10 : null },
      customers: { withHistory: rates.length, avgAwardRate: rates.length ? Math.round(rates.reduce((a, b) => a + b, 0) / rates.length) : null },
    };
  }
}
