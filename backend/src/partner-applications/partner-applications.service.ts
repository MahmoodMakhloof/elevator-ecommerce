import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma, PartnerApplication } from '@prisma/client';
import { randomInt } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { TraderAccountsService } from '../traders/trader-accounts.service';
import { GeoService } from '../geo/geo.service';
import { verifyPhoneProof } from '../auth/otp/phone-proof';
import { MailService } from '../common/mail/mail.service';
import { readSmsConfig, sendSms } from '../auth/otp/sms-provider';
import { rejectionReason, shouldAutoApprove, storedPhoneForms, temporaryPassword } from './partner-application.util';
import { readRegistryNumber } from '../settings/settings-reader';
import {
  APPROVED_NOTICE_LINK,
  ApplicantCredentials,
  ApplicantNotice,
  approvedNotice,
  credentialsText,
  noticeHtml,
  rejectedNotice,
} from './partner-application.notices';
import {
  ApprovePartnerApplicationDto,
  CreatePartnerApplicationDto,
  PartnerApplicationListQueryDto,
  PartnerApplicationStatusQueryDto,
  UpdatePartnerApplicationDto,
} from './dto/partner-application.dto';

/** No 0/O or 1/I: the reference is read out over the phone. */
const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** A repeat of a still-unreviewed application within this window returns it instead of a duplicate. */
const REPEAT_WINDOW_MS = 24 * 3_600_000;

const KIND_LABEL = { SUPPLIER: 'مورد قطع غيار', CABIN_FACTORY: 'مصنع كبائن' } as const;

export function newReference(): string {
  let code = '';
  for (let i = 0; i < 6; i++) code += REF_ALPHABET[randomInt(REF_ALPHABET.length)];
  return `PA-${code}`;
}

const isUniqueViolation = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

@Injectable()
export class PartnerApplicationsService {
  private readonly logger = new Logger(PartnerApplicationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly traderAccounts: TraderAccountsService,
    private readonly geo: GeoService,
    private readonly mail: MailService,
  ) {}

  /** Public: records an application and tells the admins. Never creates an account. */
  async submit(dto: CreatePartnerApplicationDto, now = new Date()): Promise<{ ok: true; reference: string; autoApproved?: boolean }> {
    if (dto.website && dto.website.trim()) {
      // A bot filled the hidden field: answer like a success, store nothing.
      this.logger.warn('Partner application honeypot filled; dropped');
      return { ok: true, reference: newReference() };
    }

    // Phone ownership (business app): a bad proof is refused, none is allowed (web form).
    const phoneVerified = dto.phoneProof ? verifyPhoneProof(dto.phoneProof, dto.phone) : false;
    if (dto.phoneProof && !phoneVerified) {
      throw new BadRequestException('Phone verification expired or does not match; request a new code');
    }
    const countryCode = dto.countryCode ?? 'EG';
    const region = dto.regionId ? await this.geo.assertRegion(countryCode, dto.regionId) : null;
    const governorate = dto.governorate ?? region?.nameAr;
    if (!governorate) throw new BadRequestException('governorate or regionId is required');

    const repeat = await this.prisma.partnerApplication.findFirst({
      where: {
        phone: dto.phone,
        kind: dto.kind,
        status: 'NEW',
        createdAt: { gte: new Date(now.getTime() - REPEAT_WINDOW_MS) },
      },
      orderBy: { createdAt: 'desc' },
      select: { reference: true },
    });
    if (repeat) return { ok: true, reference: repeat.reference };

    // Unknown or retired categories are dropped rather than refusing the application.
    const categoryIds = dto.categoryIds?.length
      ? (
          await this.prisma.category.findMany({
            where: { id: { in: [...new Set(dto.categoryIds)] }, isActive: true },
            select: { id: true },
          })
        ).map((c) => c.id)
      : [];
    const served = [...new Set(dto.servedCountries ?? [])].filter((c) => c !== countryCode);
    const data = {
      kind: dto.kind,
      companyName: dto.companyName,
      contactName: dto.contactName,
      phone: dto.phone,
      email: dto.email ?? null,
      countryCode,
      regionId: region?.id ?? null,
      phoneVerifiedAt: phoneVerified ? now : null,
      categoryIds: categoryIds.length ? categoryIds : undefined,
      servedCountries: served.length ? served : undefined,
      governorate,
      city: dto.city ?? null,
      commercialRecord: dto.commercialRecord ?? null,
      specialties: dto.specialties ?? null,
      message: dto.message ?? null,
    };
    let created: PartnerApplication | null = null;
    for (let attempt = 0; attempt < 5 && !created; attempt++) {
      try {
        created = await this.prisma.partnerApplication.create({ data: { ...data, reference: newReference() } });
      } catch (err) {
        if (!isUniqueViolation(err)) throw err; // reference collision: draw again
      }
    }
    if (!created) throw new Error('could not allocate a partner application reference');

    // partners.autoApproveSuppliers: a supplier who proved the phone gets an UNVERIFIED
    // account at once; an admin verifies the business later. Factories stay manual.
    let autoApproved = false;
    if (shouldAutoApprove({ kind: created.kind, phoneVerified, settingOn: await this.autoApproveOn() })) {
      try {
        await this.approveCore(created, {}, null, now);
        autoApproved = true;
      } catch (err) {
        // Phone or email already used, bad country…: it simply waits for an admin.
        this.logger.warn(`Auto-approve of ${created.reference} skipped: ${(err as Error).message}`);
      }
    }

    await this.notifications
      .create({
        type: 'PARTNER_APPLICATION_SUBMITTED',
        title: autoApproved ? 'مورد جديد فُتح حسابه تلقائيًا' : 'طلب انضمام جديد',
        message: autoApproved
          ? `${KIND_LABEL[created.kind]}: ${created.companyName} (${created.governorate}، ${created.countryCode}) — ${created.reference}. الرقم موثّق وفُتح الحساب «غير موثّق»؛ راجع بياناته ثم وثّقه من صفحة التجار.`
          : `${KIND_LABEL[created.kind]}: ${created.companyName} (${created.governorate}، ${created.countryCode}) — ${created.reference}`,
        link: '/dashboard/partner-applications',
        metadata: { partnerApplicationId: created.id, kind: created.kind, autoApproved },
      })
      .catch((err) => this.logger.error(`Partner application notification failed: ${(err as Error).message}`));

    return { ok: true, reference: created.reference, ...(autoApproved ? { autoApproved: true } : {}) };
  }

  /** partners.autoApproveSuppliers (default on); a failed read counts as the default. */
  private async autoApproveOn(): Promise<boolean> {
    try {
      return (await readRegistryNumber(this.prisma as any, 'partners.autoApproveSuppliers')) !== 0;
    } catch {
      return true;
    }
  }

  /**
   * Public: where an application stands, for the applicant (reference + the
   * phone it was sent with). Only the status, dates and the rejection reason.
   */
  async status(q: PartnerApplicationStatusQueryDto) {
    const app = await this.prisma.partnerApplication.findFirst({
      where: { reference: q.ref, phone: { in: storedPhoneForms(q.phone) } },
      select: {
        reference: true,
        kind: true,
        status: true,
        countryCode: true,
        createdAt: true,
        reviewedAt: true,
        phoneVerifiedAt: true,
        adminNotes: true,
        traderId: true,
      },
    });
    if (!app) throw new NotFoundException('Partner application not found');
    return {
      reference: app.reference,
      kind: app.kind,
      status: app.status,
      countryCode: app.countryCode,
      submittedAt: app.createdAt,
      reviewedAt: app.reviewedAt,
      phoneVerified: !!app.phoneVerifiedAt,
      /** Approved with an account: sign in to the business app with this phone. */
      accountReady: app.status === 'APPROVED' && !!app.traderId,
      rejectionReason: app.status === 'REJECTED' ? rejectionReason(app.adminNotes) : null,
    };
  }

  async list(query: PartnerApplicationListQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.PartnerApplicationWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.kind ? { kind: query.kind } : {}),
      ...(query.countryCode ? { countryCode: query.countryCode } : {}),
    };
    const [rows, total, grouped] = await Promise.all([
      this.prisma.partnerApplication.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.partnerApplication.count({ where }),
      this.prisma.partnerApplication.groupBy({
        by: ['status'],
        where: {
          ...(query.kind ? { kind: query.kind } : {}),
          ...(query.countryCode ? { countryCode: query.countryCode } : {}),
        },
        _count: { _all: true },
      }),
    ]);
    const counts = { NEW: 0, CONTACTED: 0, APPROVED: 0, REJECTED: 0 };
    for (const g of grouped) counts[g.status] = g._count._all;
    return { items: await this.withReviewers(rows), total, counts };
  }

  async update(id: string, dto: UpdatePartnerApplicationDto, adminId: string, now = new Date()) {
    const existing = await this.prisma.partnerApplication.findUnique({ where: { id }, select: { id: true, status: true } });
    if (!existing) throw new NotFoundException('Partner application not found');
    const row = await this.prisma.partnerApplication.update({
      where: { id },
      data: {
        ...(dto.status ? { status: dto.status } : {}),
        ...(dto.adminNotes !== undefined ? { adminNotes: dto.adminNotes.trim() || null } : {}),
        reviewedById: adminId,
        reviewedAt: now,
      },
    });
    // Tell the applicant once: only the move INTO «rejected» notifies, so saving notes on an
    // already-rejected application (or re-sending the same status) stays silent.
    if (row.status === 'REJECTED' && existing.status !== 'REJECTED') {
      await this.tellApplicant(row, rejectedNotice({ reference: row.reference, reason: rejectionReason(row.adminNotes) }));
    }
    return (await this.withReviewers([row]))[0];
  }

  /**
   * Approves a supplier application by creating its trader account: the
   * applicant's phone becomes the sign-in phone (business app, WhatsApp code),
   * with the application's country, categories and export countries unless
   * the admin overrides them. Cabin factories still go through their own page.
   *
   * Email fallback (OTP channels may be down): when the admin gives an email
   * (or the application has one) the account gets that email and a random
   * temporary password, emailed to the applicant only (never returned, never
   * in-app/SMS). There is no forced-change flag on User yet: the email asks
   * them to change it at once (docs/BUSINESS_ACCOUNT.md).
   */
  async approve(id: string, dto: ApprovePartnerApplicationDto, adminId: string, now = new Date()) {
    const app = await this.prisma.partnerApplication.findUnique({ where: { id } });
    if (!app) throw new NotFoundException('Partner application not found');
    if (app.kind !== 'SUPPLIER') throw new BadRequestException('Create cabin factories from the cabin manufacturers page');
    if (app.traderId || app.status === 'APPROVED') throw new ConflictException('This application was already approved');
    return this.approveCore(app, dto, adminId, now);
  }

  /** Shared by the admin approval and the automatic one (reviewerId null). */
  private async approveCore(app: PartnerApplication, dto: ApprovePartnerApplicationDto, reviewerId: string | null, now: Date) {
    const asList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
    const email = dto.email ?? app.email ?? undefined;
    const password = email ? temporaryPassword((n) => randomInt(n)) : undefined;
    const result = await this.traderAccounts.createTrader({
      name: dto.name ?? app.contactName,
      companyName: dto.companyName ?? app.companyName,
      phone: app.phone,
      email,
      password,
      countryCode: dto.countryCode ?? app.countryCode,
      interestCategoryIds: dto.interestCategoryIds ?? asList(app.categoryIds),
      servedCountries: dto.servedCountries ?? asList(app.servedCountries),
      commercialRecord: app.commercialRecord ?? undefined,
      governorate: app.governorate || undefined,
      city: app.city ?? undefined,
      description: app.specialties ?? undefined,
    });
    const auto = reviewerId === null;
    const row = await this.prisma.partnerApplication.update({
      where: { id: app.id },
      data: {
        status: 'APPROVED',
        traderId: result.traderProfile?.id ?? null,
        reviewedById: reviewerId,
        reviewedAt: now,
        ...(email && email !== app.email ? { email } : {}),
        ...(dto.adminNotes !== undefined
          ? { adminNotes: dto.adminNotes || null }
          : auto
            ? { adminNotes: 'تمت الموافقة تلقائيًا: رقم الموبايل موثّق، والحساب غير موثّق حتى تراجعه الإدارة.' }
            : {}),
      },
    });
    const credentials = email && password ? { email, temporaryPassword: password } : undefined;
    const emailed = await this.tellApplicant(row, approvedNotice({ reference: row.reference, auto }), result.traderProfile?.id ?? null, credentials);
    return {
      application: (await this.withReviewers([row]))[0],
      trader: result.traderProfile,
      loginPhone: result.user.loginPhone,
      loginEmail: email ?? null,
      /** A temporary password was set and the email carrying it was accepted by the mail service. */
      temporaryPasswordEmailed: !!credentials && emailed,
      warnings: result.warnings,
    };
  }

  /**
   * Post-decision notice to the applicant, on every channel we have for them:
   * the in-app inbox of the new trader account (approval only), email when they
   * gave one, and an SMS to the phone they proved. Each channel is best-effort:
   * a failed notice never fails the admin's decision.
   */
  private async tellApplicant(
    app: PartnerApplication,
    notice: ApplicantNotice,
    traderId: string | null = null,
    credentials?: ApplicantCredentials,
  ): Promise<boolean> {
    const warn = (channel: string) => (err: unknown) => {
      this.logger.warn(`Partner application ${app.reference}: ${channel} notice failed: ${(err as Error).message}`);
      return false as const;
    };

    if (traderId) {
      await this.notifications
        .create({
          traderId,
          type: 'SYSTEM_ALERT',
          title: notice.title,
          message: notice.body,
          link: APPROVED_NOTICE_LINK,
          metadata: { partnerApplicationId: app.id, partnerApplicationReference: app.reference },
        })
        .catch(warn('in-app'));
    }
    let emailed = false;
    const to = credentials?.email ?? app.email;
    if (to) {
      const text = credentials ? `${notice.body}\n\n${credentialsText(credentials)}` : notice.body;
      emailed = await this.mail
        .send({ to, subject: notice.title, html: noticeHtml(notice, true, credentials), text })
        .then((r) => r?.sent !== false)
        .catch(warn('email'));
    }
    const sms = readSmsConfig();
    if (sms) {
      const to = app.phone.startsWith('+') ? app.phone : /^0\d{10}$/.test(app.phone) ? `+20${app.phone.slice(1)}` : null;
      if (to) await sendSms(sms, to, `${notice.title}: ${notice.body}`, '').catch(warn('sms'));
    }
    return emailed;
  }

  private async withReviewers(rows: PartnerApplication[]) {
    const ids = [...new Set(rows.map((r) => r.reviewedById).filter((x): x is string => !!x))];
    const users = ids.length
      ? await this.prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })
      : [];
    const byId = new Map(users.map((u) => [u.id, u]));
    return rows.map(({ reviewedById, ...r }) => ({
      ...r,
      reviewedBy: reviewedById ? (byId.get(reviewedById) ?? { id: reviewedById, name: null }) : null,
    }));
  }
}
