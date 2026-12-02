import { ForbiddenException, HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { REPORTS_PER_DAY_KEY, moderationReason } from '../market-reports/reports.util';
import { readRegistryNumber } from '../settings/settings-reader';
import { AdminReportsQueryDto, CreateServiceReportDto, ResolveServiceReportDto } from './dto/providers.dto';
import { ProvidersAdminService } from './providers-admin.service';

const REASON_AR: Record<string, string> = {
  SPAM: 'إزعاج / محتوى غير متعلق',
  MISLEADING: 'معلومات مضللة',
  ABUSIVE: 'إساءة',
  FRAUD: 'احتيال',
  NO_RESPONSE: 'لا يرد / لم يلتزم',
  PROHIBITED: 'محتوى ممنوع',
  OTHER: 'سبب آخر',
};
const TARGET_AR: Record<string, string> = { OFFER: 'عرض', PROVIDER: 'مقدّم خدمة', JOB: 'طلب فني', CUSTOMER: 'عميل' };

/** Customers report offers and providers; providers report jobs and their customers. */
export function serviceReporterSide(target: string): 'CUSTOMER' | 'PROVIDER' {
  return target === 'OFFER' || target === 'PROVIDER' ? 'CUSTOMER' : 'PROVIDER';
}

/**
 * Reports on services, the same pattern as open-market reports
 * (market-reports/): rate-limited per account, a repeat of an open report
 * returns it, admins resolve with dismiss / hide content / mute / hide the
 * provider / hide a review.
 */
@Injectable()
export class ServiceReportsService {
  private readonly logger = new Logger(ServiceReportsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly admin: ProvidersAdminService,
  ) {}

  async create(userId: string, dto: CreateServiceReportDto, now = new Date()) {
    const side = serviceReporterSide(dto.targetType);
    const target = side === 'CUSTOMER' ? await this.customerTarget(userId, dto) : await this.providerTarget(userId, dto);
    const recent = await this.prisma.serviceReport.count({ where: { reporterUserId: userId, createdAt: { gte: new Date(now.getTime() - 86_400_000) } } });
    if (recent >= (await readRegistryNumber(this.prisma, REPORTS_PER_DAY_KEY))) throw new HttpException('Too many reports today; Montra support will follow up', HttpStatus.TOO_MANY_REQUESTS);
    const existing = await this.prisma.serviceReport.findFirst({
      where: { reporterUserId: userId, targetType: dto.targetType, status: 'OPEN', jobId: target.jobId, offerId: target.offerId, providerId: target.providerId },
      select: { id: true, status: true, createdAt: true },
    });
    if (existing) return existing;
    const report = await this.prisma.serviceReport.create({
      data: { reporterUserId: userId, reporterSide: side, targetType: dto.targetType, reason: dto.reason, note: dto.note ?? null, ...target },
      select: { id: true, status: true, createdAt: true },
    });
    await this.notifications
      .create({
        type: 'SYSTEM_ALERT',
        title: 'بلاغ جديد في خدمات الفنيين',
        message: `${TARGET_AR[dto.targetType]} — ${REASON_AR[dto.reason]}${target.countryCode ? ` (${target.countryCode})` : ''}`,
        link: '/dashboard/providers/reports',
        metadata: { serviceReportId: report.id },
      })
      .catch(() => undefined);
    return report;
  }

  private async customerTarget(userId: string, dto: CreateServiceReportDto) {
    if (dto.targetType === 'OFFER' || dto.offerId) {
      if (!dto.offerId) throw new NotFoundException('offerId is required');
      const offer = await this.prisma.serviceJobOffer.findUnique({
        where: { id: dto.offerId },
        select: { id: true, providerId: true, jobId: true, job: { select: { userId: true, countryCode: true } } },
      });
      if (!offer || offer.job.userId !== userId) throw new NotFoundException('Offer not found');
      return { jobId: offer.jobId, offerId: offer.id, providerId: offer.providerId, targetUserId: null, countryCode: offer.job.countryCode };
    }
    if (!dto.providerId) throw new NotFoundException('providerId is required');
    const p = await this.prisma.serviceProviderProfile.findUnique({ where: { id: dto.providerId }, select: { id: true, userId: true, countryCode: true } });
    if (!p) throw new NotFoundException('Provider not found');
    if (p.userId === userId) throw new ForbiddenException('You cannot report your own profile');
    return { jobId: null, offerId: null, providerId: p.id, targetUserId: null, countryCode: p.countryCode };
  }

  private async providerTarget(userId: string, dto: CreateServiceReportDto) {
    if (!dto.jobId) throw new NotFoundException('jobId is required');
    const me = await this.prisma.serviceProviderProfile.findUnique({ where: { userId }, select: { id: true } });
    if (!me) throw new ForbiddenException('Providers only');
    const d = await this.prisma.serviceJobDispatch.findUnique({
      where: { jobId_providerId: { jobId: dto.jobId, providerId: me.id } },
      select: { job: { select: { id: true, userId: true, countryCode: true } } },
    });
    if (!d) throw new NotFoundException('Job not found');
    return { jobId: d.job.id, offerId: null, providerId: null, targetUserId: d.job.userId, countryCode: d.job.countryCode };
  }

  // ── admin ─────────────────────────────────────────────────────────────────

  async adminList(q: AdminReportsQueryDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 30;
    const where: Prisma.ServiceReportWhereInput = {
      status: q.status ?? 'OPEN',
      ...(q.countryCode ? { countryCode: q.countryCode } : {}),
      ...(q.targetType ? { targetType: q.targetType } : {}),
    };
    const [rows, total, grouped] = await Promise.all([
      this.prisma.serviceReport.findMany({ where, orderBy: { createdAt: q.status && q.status !== 'OPEN' ? 'desc' : 'asc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.serviceReport.count({ where }),
      this.prisma.serviceReport.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);
    const ids = (k: 'jobId' | 'offerId' | 'providerId' | 'reporterUserId' | 'targetUserId') => [...new Set(rows.map((r) => r[k]).filter(Boolean) as string[])];
    const [jobs, offers, providers, users, reviews] = await Promise.all([
      this.prisma.serviceJob.findMany({ where: { id: { in: ids('jobId') } }, select: { id: true, reference: true, title: true, status: true, hiddenAt: true } }),
      this.prisma.serviceJobOffer.findMany({ where: { id: { in: ids('offerId') } }, select: { id: true, visitFee: true, estimateMin: true, currency: true, note: true, status: true, hiddenAt: true } }),
      this.prisma.serviceProviderProfile.findMany({
        where: { id: { in: ids('providerId') } },
        select: { id: true, displayName: true, countryCode: true, rating: true, mutedAt: true, mutedUntil: true, hiddenAt: true },
      }),
      this.prisma.user.findMany({ where: { id: { in: [...ids('reporterUserId'), ...ids('targetUserId')] } }, select: { id: true, name: true, loginPhone: true } }),
      this.prisma.serviceProviderReview.findMany({
        where: { OR: [{ jobId: { in: ids('jobId') } }, { providerId: { in: ids('providerId') }, jobId: null }] },
        select: { id: true, providerId: true, jobId: true, userId: true, rating: true, comment: true, isPublic: true },
      }),
    ]);
    const byId = <T extends { id: string }>(list: T[]) => new Map(list.map((x) => [x.id, x]));
    const J = byId(jobs), O = byId(offers), P = byId(providers), U = byId(users);
    const now = new Date();
    return {
      items: rows.map((r) => {
        const p = r.providerId ? P.get(r.providerId) : null;
        return {
          ...r,
          reporter: U.get(r.reporterUserId) ?? null,
          targetUser: r.targetUserId ? U.get(r.targetUserId) ?? null : null,
          job: r.jobId ? J.get(r.jobId) ?? null : null,
          offer: r.offerId ? O.get(r.offerId) ?? null : null,
          provider: p ? { ...p, mutedNow: !!p.mutedAt && (!p.mutedUntil || p.mutedUntil > now) } : null,
          reviews: reviews.filter((v) => v.providerId === r.providerId && (r.jobId ? v.jobId === r.jobId : true) && v.userId === r.reporterUserId),
        };
      }),
      total,
      page,
      limit,
      counts: Object.fromEntries(['OPEN', 'RESOLVED', 'DISMISSED'].map((s) => [s, grouped.find((g) => g.status === s)?._count._all ?? 0])),
    };
  }

  async resolve(id: string, adminId: string, dto: ResolveServiceReportDto, now = new Date()) {
    const r = await this.prisma.serviceReport.findUnique({ where: { id } });
    if (!r) throw new NotFoundException('Report not found');
    const reason = moderationReason(r.reason, dto.note);
    let action: 'NONE' | 'HIDE_CONTENT' | 'MUTE_PROVIDER' | 'HIDE_PROVIDER' | 'HIDE_REVIEW' | null = null;
    switch (dto.action) {
      case 'DISMISS':
        break;
      case 'NONE':
        action = 'NONE';
        break;
      case 'HIDE_CONTENT':
        if (r.offerId) await this.admin.hideOffer(r.offerId, adminId, reason);
        else if (r.jobId) await this.admin.hideJob(r.jobId, adminId, reason);
        else throw new NotFoundException('Nothing to hide');
        action = 'HIDE_CONTENT';
        break;
      case 'MUTE_PROVIDER':
        if (!r.providerId) throw new NotFoundException('No provider on this report');
        await this.admin.mute(r.providerId, reason, dto.muteUntil);
        action = 'MUTE_PROVIDER';
        break;
      case 'HIDE_PROVIDER':
        if (!r.providerId) throw new NotFoundException('No provider on this report');
        await this.admin.hideProvider(r.providerId, adminId, reason);
        action = 'HIDE_PROVIDER';
        break;
      case 'HIDE_REVIEW':
        if (!dto.reviewId) throw new NotFoundException('reviewId is required');
        await this.admin.setReviewVisibility(dto.reviewId, false);
        action = 'HIDE_REVIEW';
        break;
    }
    return this.prisma.serviceReport.update({
      where: { id },
      data: {
        status: dto.action === 'DISMISS' ? 'DISMISSED' : 'RESOLVED',
        action,
        resolutionNote: dto.note ?? null,
        resolvedById: adminId,
        resolvedAt: now,
      },
    });
  }
}
