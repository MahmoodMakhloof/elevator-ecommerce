import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { GeoService } from '../geo/geo.service';
import { PushService } from '../open-market/push.service';
import { verificationDocFilename } from '../upload/files-receipt-url';
import { t } from '../i18n/i18n';
import { AdminVerificationQueryDto, SubmitVerificationDto } from './dto/verification.dto';
import { track } from '../analytics/track';

/**
 * Verified technicians and companies.
 *
 * A customer applies with photos of their documents (uploaded privately); an
 * admin approves or rejects. Only an approval changes what traders see
 * (User.proType), so an applicant is shown as an individual until then and a
 * revoked customer goes back to individual at once.
 */
@Injectable()
export class VerificationService {
  private readonly logger = new Logger(VerificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly geo: GeoService,
    private readonly push: PushService,
  ) {}

  /** My status, latest application and the documents my country asks for. */
  async mine(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { proType: true, proCompanyName: true, proVerifiedAt: true, countryCode: true },
    });
    if (!user) throw new NotFoundException('User not found');
    const latest = await this.prisma.customerVerification.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        type: true,
        companyName: true,
        countryCode: true,
        documents: true,
        status: true,
        rejectionReason: true,
        createdAt: true,
        reviewedAt: true,
      },
    });
    const country = await this.geo.country(latest?.countryCode ?? user.countryCode ?? 'EG');
    return {
      proType: user.proType,
      companyName: user.proCompanyName,
      verifiedAt: user.proVerifiedAt,
      latest,
      requiredDocuments: country?.proDocs ?? null,
    };
  }

  async submit(userId: string, dto: SubmitVerificationDto) {
    const country = await this.geo.country(dto.countryCode);
    if (!country) throw new BadRequestException('Unknown country');
    if (dto.type === 'COMPANY' && !dto.companyName) throw new BadRequestException('Company name is required');

    const pending = await this.prisma.customerVerification.findFirst({
      where: { userId, status: 'PENDING' },
      select: { id: true },
    });
    if (pending) throw new ConflictException('Your previous request is still under review');

    // Every document must be a private verification upload of this user.
    const files = dto.documents.map((d) => ({ kind: d.kind, filename: verificationDocFilename(d.url), url: d.url }));
    if (files.some((f) => !f.filename)) throw new BadRequestException('Upload documents through /upload/verification-doc');
    const assets = await this.prisma.uploadedAsset.findMany({
      where: {
        filename: { in: files.map((f) => f.filename!) },
        kind: 'VERIFICATION_DOC',
        uploaderId: userId,
        deletedAt: null,
      },
      select: { filename: true },
    });
    if (assets.length !== new Set(files.map((f) => f.filename)).size) {
      throw new BadRequestException('A document was not found; upload it again');
    }
    const required = country.proDocs[dto.type] ?? [];
    const missing = required.filter((k) => !files.some((f) => f.kind === k));
    if (missing.length) throw new BadRequestException(`Missing documents: ${missing.join(', ')}`);

    const application = await this.prisma.$transaction(async (tx) => {
      const created = await tx.customerVerification.create({
        data: {
          userId,
          type: dto.type,
          companyName: dto.type === 'COMPANY' ? dto.companyName : null,
          countryCode: country.code,
          documents: files.map((f) => ({ kind: f.kind, url: f.url })) as Prisma.InputJsonValue,
          note: dto.note ?? null,
        },
      });
      // Evidence is never swept as an orphan.
      await tx.uploadedAsset.updateMany({
        where: { filename: { in: files.map((f) => f.filename!) }, attachedAt: null },
        data: { attachedAt: new Date() },
      });
      // Applying says what the person is, later than the answer at sign-up: the account becomes a
      // technician or a company under review on every surface. Somebody verified as one keeps it
      // until the new application is approved.
      await tx.user.updateMany({ where: { id: userId, proType: null }, data: { declaredRole: dto.type } });
      return created;
    });

    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
    await this.notifications
      .create({
        type: 'PRO_VERIFICATION_SUBMITTED',
        title: t('ar', 'verification.submitted.title'),
        message: t('ar', 'verification.submitted.body', {
          name: dto.companyName || user?.name || '',
          type: t('ar', `pro.${dto.type}`),
        }),
        link: `/dashboard/verifications/${application.id}`,
        metadata: { verificationId: application.id },
      })
      .catch((err) => this.logger.warn(`Admin notice failed: ${(err as Error).message}`));

    return { id: application.id, status: application.status };
  }

  // ── admin ─────────────────────────────────────────────────────────────────

  async adminList(q: AdminVerificationQueryDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 30;
    const where: Prisma.CustomerVerificationWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.countryCode ? { countryCode: q.countryCode } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.customerVerification.findMany({
        where,
        orderBy: { createdAt: q.status === 'PENDING' ? 'asc' : 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { user: { select: { id: true, name: true, loginPhone: true, phone: true, proType: true } } },
      }),
      this.prisma.customerVerification.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  async adminGet(id: string) {
    const v = await this.prisma.customerVerification.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true, email: true, loginPhone: true, phone: true, proType: true, createdAt: true } },
        reviewedBy: { select: { id: true, name: true } },
      },
    });
    if (!v) throw new NotFoundException('Verification not found');
    return v;
  }

  async approve(id: string, adminId: string, now = new Date()) {
    const v = await this.prisma.customerVerification.findUnique({ where: { id } });
    if (!v) throw new NotFoundException('Verification not found');
    if (v.status !== 'PENDING') throw new ConflictException('Already reviewed');
    await this.prisma.$transaction(async (tx) => {
      // Conditional: a concurrent reject (or second approve) must not be overwritten.
      const r = await tx.customerVerification.updateMany({
        where: { id, status: 'PENDING' },
        data: { status: 'APPROVED', reviewedById: adminId, reviewedAt: now },
      });
      if (r.count !== 1) throw new ConflictException('Already reviewed');
      await tx.user.update({
        where: { id: v.userId },
        data: { proType: v.type, proCompanyName: v.companyName, proVerifiedAt: now },
      });
      // The role home follows declaredRole (v11): it becomes the approved type, so a technician
      // approved as a company is not shown as «not verified». Only an explicit OWNER (chosen
      // after applying) is never overwritten.
      await tx.user.updateMany({
        where: { id: v.userId, OR: [{ declaredRole: null }, { declaredRole: { in: ['TECHNICIAN', 'COMPANY'] } }] },
        data: { declaredRole: v.type },
      });
    });
    track('provider.verified', { userId: v.userId, props: { kind: v.type } });
    await this.tellUser(v.userId, 'approved', { type: v.type });
    return { id, status: 'APPROVED' };
  }

  async reject(id: string, adminId: string, reason: string, now = new Date()) {
    const r = await this.prisma.customerVerification.updateMany({
      where: { id, status: 'PENDING' },
      data: { status: 'REJECTED', rejectionReason: reason, reviewedById: adminId, reviewedAt: now },
    });
    if (r.count !== 1) {
      const exists = await this.prisma.customerVerification.findUnique({ where: { id }, select: { id: true } });
      throw exists ? new ConflictException('Already reviewed') : new NotFoundException('Verification not found');
    }
    const v = await this.prisma.customerVerification.findUnique({ where: { id }, select: { userId: true, type: true } });
    if (v) await this.tellUser(v.userId, 'rejected', { type: v.type, reason });
    return { id, status: 'REJECTED' };
  }

  /** Takes the badge away (e.g. a closed company); the history stays. */
  async revoke(userId: string) {
    const r = await this.prisma.user.updateMany({
      where: { id: userId, proType: { not: null } },
      data: { proType: null, proCompanyName: null, proVerifiedAt: null },
    });
    if (r.count !== 1) throw new NotFoundException('No verified badge on this user');
    return { revoked: true };
  }

  private async tellUser(userId: string, outcome: 'approved' | 'rejected', p: { type: 'TECHNICIAN' | 'COMPANY'; reason?: string }) {
    const texts = (locale: string, step: 'setup' | 'ready') =>
      outcome === 'approved'
        ? {
            title: t(locale, 'verification.approved.title'),
            body: t(locale, `verification.approved.${step}.${p.type}`),
          }
        : {
            title: t(locale, 'verification.rejected.title'),
            body: t(locale, 'verification.rejected.body', { reason: p.reason ?? '' }),
          };
    try {
      const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { locale: true, serviceProviderProfile: { select: { id: true } } } });
      const step = user?.serviceProviderProfile ? 'ready' : 'setup';
      const inApp = texts(user?.locale ?? 'ar', step);
      await this.notifications.create({
        userId,
        type: 'PRO_VERIFICATION_REVIEWED',
        title: inApp.title,
        message: inApp.body,
        link: '/profile/verification',
      });
      await this.push.sendToUsers([userId], (locale) => ({ ...texts(locale, step), data: { screen: 'verification' } }));
    } catch (err) {
      this.logger.warn(`Could not tell user ${userId} about verification: ${(err as Error).message}`);
    }
  }
}
