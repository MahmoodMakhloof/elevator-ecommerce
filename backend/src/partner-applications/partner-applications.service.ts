import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma, PartnerApplication } from '@prisma/client';
import { randomInt } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  CreatePartnerApplicationDto,
  PartnerApplicationListQueryDto,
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
  ) {}

  /** Public: records an application and tells the admins. Never creates an account. */
  async submit(dto: CreatePartnerApplicationDto, now = new Date()): Promise<{ ok: true; reference: string }> {
    if (dto.website && dto.website.trim()) {
      // A bot filled the hidden field: answer like a success, store nothing.
      this.logger.warn('Partner application honeypot filled; dropped');
      return { ok: true, reference: newReference() };
    }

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

    const data = {
      kind: dto.kind,
      companyName: dto.companyName,
      contactName: dto.contactName,
      phone: dto.phone,
      email: dto.email ?? null,
      governorate: dto.governorate,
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

    await this.notifications
      .create({
        type: 'PARTNER_APPLICATION_SUBMITTED',
        title: 'طلب انضمام جديد',
        message: `${KIND_LABEL[created.kind]}: ${created.companyName} (${created.governorate}) — ${created.reference}`,
        link: '/dashboard/partner-applications',
        metadata: { partnerApplicationId: created.id, kind: created.kind },
      })
      .catch((err) => this.logger.error(`Partner application notification failed: ${(err as Error).message}`));

    return { ok: true, reference: created.reference };
  }

  async list(query: PartnerApplicationListQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.PartnerApplicationWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.kind ? { kind: query.kind } : {}),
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
        where: query.kind ? { kind: query.kind } : {},
        _count: { _all: true },
      }),
    ]);
    const counts = { NEW: 0, CONTACTED: 0, APPROVED: 0, REJECTED: 0 };
    for (const g of grouped) counts[g.status] = g._count._all;
    return { items: await this.withReviewers(rows), total, counts };
  }

  async update(id: string, dto: UpdatePartnerApplicationDto, adminId: string, now = new Date()) {
    const existing = await this.prisma.partnerApplication.findUnique({ where: { id }, select: { id: true } });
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
    return (await this.withReviewers([row]))[0];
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
