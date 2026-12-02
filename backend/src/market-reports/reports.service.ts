import { BadRequestException, ConflictException, ForbiddenException, HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { OpenMarketAdminService } from '../open-market/open-market-admin.service';
import { OpenMarketService } from '../open-market/open-market.service';
import { setMarketReviewVisibility } from '../reviews/market-review-moderation';
import { AdminReportsQueryDto, CreateMarketReportDto, ResolveReportDto } from './dto/market-report.dto';
import { REPORTS_PER_DAY_KEY, hideTargetFor, moderationReason, reporterSide } from './reports.util';
import { readRegistryNumber } from '../settings/settings-reader';

const REASON_AR: Record<string, string> = {
  SPAM: 'إزعاج / محتوى غير متعلق',
  MISLEADING: 'معلومات مضللة',
  ABUSIVE: 'إساءة',
  FRAUD: 'احتيال',
  NO_RESPONSE: 'لا يرد / لم يلتزم',
  PROHIBITED: 'محتوى ممنوع',
  OTHER: 'سبب آخر',
  ALREADY_SOLD: 'بِيع بالفعل',
};
const TARGET_AR: Record<string, string> = { OFFER: 'عرض', TRADER: 'تاجر', REQUEST: 'طلب', CUSTOMER: 'عميل' };

/**
 * Reports (disputes) in the open market. Customers report an offer or a
 * trader; traders report a request or its customer. Admins resolve them:
 * dismiss, hide the content, mute the trader, or hide a review.
 */
@Injectable()
export class MarketReportsService {
  private readonly logger = new Logger(MarketReportsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly ops: OpenMarketAdminService,
    private readonly market: OpenMarketService,
  ) {}

  async create(userId: string, dto: CreateMarketReportDto, now = new Date()) {
    const side = reporterSide(dto.targetType);
    const target = side === 'CUSTOMER' ? await this.customerTarget(userId, dto) : await this.traderTarget(userId, dto);

    const recent = await this.prisma.marketReport.count({
      where: { reporterUserId: userId, createdAt: { gte: new Date(now.getTime() - 86_400_000) } },
    });
    if (recent >= (await readRegistryNumber(this.prisma, REPORTS_PER_DAY_KEY))) {
      throw new HttpException('Too many reports today; Montra support will follow up', HttpStatus.TOO_MANY_REQUESTS);
    }

    // The same open report again: return it rather than a duplicate.
    const existing = await this.prisma.marketReport.findFirst({
      where: {
        reporterUserId: userId,
        targetType: dto.targetType,
        status: 'OPEN',
        requestId: target.requestId,
        offerId: target.offerId,
        traderId: target.traderId,
      },
      select: { id: true, status: true, createdAt: true },
    });
    if (existing) return existing;

    const report = await this.prisma.marketReport.create({
      data: {
        reporterUserId: userId,
        reporterSide: side,
        targetType: dto.targetType,
        reason: dto.reason,
        note: dto.note ?? null,
        ...target,
      },
      select: { id: true, status: true, createdAt: true },
    });

    await this.notifications
      .create({
        type: 'SYSTEM_ALERT',
        title: 'بلاغ جديد في السوق المفتوح',
        message: `${TARGET_AR[dto.targetType]} — ${REASON_AR[dto.reason]}${target.countryCode ? ` (${target.countryCode})` : ''}`,
        link: '/dashboard/market-reports',
        metadata: { marketReportId: report.id, targetType: dto.targetType },
      })
      .catch((err) => this.logger.warn(`Report notification failed: ${(err as Error).message}`));
    return report;
  }

  /** A customer reports an offer on their request, or the trader behind one. */
  private async customerTarget(userId: string, dto: CreateMarketReportDto) {
    let offer: { id: string; traderId: string; request: { id: string; userId: string; countryCode: string } } | null = null;
    const select = { id: true, traderId: true, request: { select: { id: true, userId: true, countryCode: true } } } as const;
    if (dto.offerId) {
      offer = await this.prisma.partOffer.findUnique({ where: { id: dto.offerId }, select });
    } else if (dto.targetType === 'TRADER' && dto.traderId) {
      offer = await this.prisma.partOffer.findFirst({
        where: { traderId: dto.traderId, request: { userId } },
        orderBy: { createdAt: 'desc' },
        select,
      });
    } else {
      throw new BadRequestException(dto.targetType === 'OFFER' ? 'offerId is required' : 'offerId or traderId is required');
    }
    if (!offer || offer.request.userId !== userId) throw new NotFoundException('Offer not found');
    if (dto.traderId && dto.traderId !== offer.traderId) throw new BadRequestException('The offer is not from this trader');
    return {
      requestId: offer.request.id,
      offerId: offer.id,
      traderId: offer.traderId,
      targetUserId: null,
      countryCode: offer.request.countryCode,
    };
  }

  /** A trader reports a request sent to them, or its customer (whose identity stays hidden from the trader). */
  private async traderTarget(userId: string, dto: CreateMarketReportDto) {
    if (!dto.requestId) throw new BadRequestException('requestId is required');
    const trader = await this.prisma.traderProfile.findUnique({ where: { userId }, select: { id: true } });
    if (!trader) throw new ForbiddenException('Only traders can report a request');
    const dispatch = await this.prisma.partRequestDispatch.findUnique({
      where: { requestId_traderId: { requestId: dto.requestId, traderId: trader.id } },
      select: { request: { select: { id: true, userId: true, countryCode: true } } },
    });
    if (!dispatch) throw new NotFoundException('Request not found');
    return {
      requestId: dispatch.request.id,
      offerId: null,
      traderId: null,
      targetUserId: dispatch.request.userId,
      countryCode: dispatch.request.countryCode,
    };
  }

  // ── admin ─────────────────────────────────────────────────────────────────

  async adminList(q: AdminReportsQueryDto, now = new Date()) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 30;
    const scope: Prisma.MarketReportWhereInput = {
      ...(q.countryCode ? { countryCode: q.countryCode } : {}),
      ...(q.targetType ? { targetType: q.targetType } : {}),
    };
    const where: Prisma.MarketReportWhereInput = { ...scope, ...(q.status ? { status: q.status } : {}) };
    const [rows, total, grouped] = await Promise.all([
      this.prisma.marketReport.findMany({ where, orderBy: { createdAt: q.status === 'OPEN' ? 'asc' : 'desc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.marketReport.count({ where }),
      this.prisma.marketReport.groupBy({ by: ['status'], where: scope, _count: { _all: true } }),
    ]);
    const counts = { OPEN: 0, RESOLVED: 0, DISMISSED: 0 };
    for (const g of grouped) counts[g.status] = g._count._all;

    const ids = (pick: (r: (typeof rows)[number]) => string | null) => [...new Set(rows.map(pick).filter((x): x is string => !!x))];
    const requestIds = ids((r) => r.requestId);
    const [requests, offers, traders, users, reviews, priorReports] = await Promise.all([
      this.prisma.partRequest.findMany({
        where: { id: { in: requestIds } },
        select: { id: true, reference: true, title: true, status: true, hiddenAt: true, hiddenReason: true, countryCode: true },
      }),
      this.prisma.partOffer.findMany({
        where: { id: { in: ids((r) => r.offerId) } },
        select: { id: true, minPrice: true, currency: true, status: true, note: true, hiddenAt: true, hiddenReason: true },
      }),
      this.prisma.traderProfile.findMany({
        where: { id: { in: ids((r) => r.traderId) } },
        select: { id: true, companyName: true, countryCode: true, rating: true, marketMutedAt: true, marketMutedUntil: true, marketMuteReason: true },
      }),
      this.prisma.user.findMany({
        where: { id: { in: [...ids((r) => r.reporterUserId), ...ids((r) => r.targetUserId)] } },
        select: { id: true, name: true, loginPhone: true, phone: true, role: true, traderProfile: { select: { id: true, companyName: true } } },
      }),
      this.prisma.review.findMany({
        where: { partOffer: { requestId: { in: requestIds } } },
        select: { id: true, rating: true, comment: true, isPublic: true, traderId: true, userId: true, partOffer: { select: { requestId: true } } },
      }),
      // How often the same trader / customer was reported before (repeat offenders).
      this.prisma.marketReport.groupBy({
        by: ['traderId'],
        where: { traderId: { in: ids((r) => r.traderId) } },
        _count: { _all: true },
      }),
    ]);
    const byId = <T extends { id: string }>(list: T[]) => new Map(list.map((x) => [x.id, x]));
    const req = byId(requests);
    const off = byId(offers);
    const tr = byId(traders);
    const usr = byId(users);
    const traderReports = new Map(priorReports.map((g) => [g.traderId, g._count._all]));

    return {
      items: rows.map((r) => {
        const trader = r.traderId ? tr.get(r.traderId) ?? null : null;
        return {
          ...r,
          reporter: usr.get(r.reporterUserId) ?? null,
          request: r.requestId ? req.get(r.requestId) ?? null : null,
          offer: r.offerId ? off.get(r.offerId) ?? null : null,
          trader: trader
            ? {
                ...trader,
                mutedNow: !!trader.marketMutedAt && (!trader.marketMutedUntil || trader.marketMutedUntil > now),
                reportsCount: traderReports.get(trader.id) ?? 0,
              }
            : null,
          targetUser: r.targetUserId ? usr.get(r.targetUserId) ?? null : null,
          reviews: reviews.filter((v) => v.partOffer?.requestId === r.requestId).map(({ partOffer, ...v }) => v),
        };
      }),
      total,
      page,
      limit,
      counts,
    };
  }

  async resolve(id: string, adminId: string, dto: ResolveReportDto, now = new Date()) {
    const report = await this.prisma.marketReport.findUnique({ where: { id } });
    if (!report) throw new NotFoundException('Report not found');
    if (report.status !== 'OPEN') throw new ConflictException('This report is already closed');
    const reason = moderationReason(report.reason, dto.note);

    switch (dto.action) {
      case 'HIDE_CONTENT': {
        const target = hideTargetFor(report);
        if (!target) throw new BadRequestException('Nothing to hide for this report');
        if (target.kind === 'offer') await this.ops.hideOffer(target.id, adminId, reason, now);
        else await this.ops.hideRequest(target.id, adminId, reason, now);
        break;
      }
      case 'MUTE_TRADER':
        if (!report.traderId) throw new BadRequestException('This report is not about a trader');
        await this.ops.muteTrader(report.traderId, adminId, reason, dto.muteUntil, now);
        break;
      case 'HIDE_REVIEW': {
        if (!dto.reviewId) throw new BadRequestException('reviewId is required');
        const review = await this.prisma.review.findUnique({
          where: { id: dto.reviewId },
          select: { partOffer: { select: { requestId: true } } },
        });
        if (!review?.partOffer || review.partOffer.requestId !== report.requestId) {
          throw new BadRequestException('The review does not belong to this report');
        }
        await setMarketReviewVisibility(this.prisma, (traderId) => this.market.refreshTraderRating(traderId), dto.reviewId, false);
        break;
      }
      default:
        break;
    }

    return this.prisma.marketReport.update({
      where: { id },
      data: {
        status: dto.action === 'DISMISS' ? 'DISMISSED' : 'RESOLVED',
        action: dto.action === 'DISMISS' ? 'NONE' : dto.action,
        resolutionNote: dto.note ?? null,
        resolvedById: adminId,
        resolvedAt: now,
      },
    });
  }
}
