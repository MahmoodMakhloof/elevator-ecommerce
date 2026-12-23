import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MaintenanceNotifier } from './maintenance-notifier';
import {
  AddVisitDto,
  AdminMaintenanceListQueryDto,
  CompleteVisitDto,
  UpdateVisitDto,
} from './dto/maintenance.dto';
import { FinancialDispositionsService } from '../financial-dispositions/financial-dispositions.service';

const ADMIN_INCLUDE = {
  customer: { select: { id: true, name: true, email: true, phone: true } },
  serviceRequest: { select: { id: true, referenceCode: true } },
  invoices: { orderBy: { periodIndex: 'asc' } },
  visits: { orderBy: { scheduledFor: 'asc' } },
} satisfies Prisma.MaintenanceSubscriptionInclude;

const fmtDate = (d: Date) => d.toLocaleDateString('ar-EG', { dateStyle: 'long', timeZone: 'Africa/Cairo' });

@Injectable()
export class MaintenanceAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifier: MaintenanceNotifier,
    private readonly dispositions: FinancialDispositionsService,
  ) {}

  async list(q: AdminMaintenanceListQueryDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const term = q.q?.trim();
    const filters: Prisma.MaintenanceSubscriptionWhereInput[] = [
      ...(q.status ? [{ status: q.status }] : []),
      ...(q.needsAction ? [{ invoices: { some: { status: 'RECEIPT_SUBMITTED' as const } } }] : []),
      ...(term
        ? [{ OR: [{ referenceCode: { contains: term } }, { contactName: { contains: term } }, { contactPhone: { contains: term } }] }]
        : []),
    ];
    const where: Prisma.MaintenanceSubscriptionWhereInput = filters.length ? { AND: filters } : {};
    const [data, total] = await Promise.all([
      this.prisma.maintenanceSubscription.findMany({
        where,
        include: {
          customer: { select: { id: true, name: true, phone: true } },
          _count: { select: { invoices: { where: { status: 'RECEIPT_SUBMITTED' } } } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.maintenanceSubscription.count({ where }),
    ]);
    return { data, total, page, limit };
  }

  async getOne(id: string) {
    const sub = await this.prisma.maintenanceSubscription.findUnique({ where: { id }, include: ADMIN_INCLUDE });
    if (!sub) throw new NotFoundException('Maintenance contract not found');
    return sub;
  }

  /** Invoice receipts waiting for a human — drives the sidebar badge. */
  actionCount() {
    return this.prisma.maintenanceInvoice.count({ where: { status: 'RECEIPT_SUBMITTED' } });
  }

  // ─── Invoices ─────────────────────────────────────────────────────────────

  private async invoiceOf(id: string, invoiceId: string) {
    const sub = await this.getOne(id);
    const inv = sub.invoices.find((i) => i.id === invoiceId);
    if (!inv) throw new NotFoundException('Invoice not found');
    return { sub, inv };
  }

  async confirmInvoice(id: string, invoiceId: string, adminId: string) {
    const { sub, inv } = await this.invoiceOf(id, invoiceId);
    if (inv.status !== 'RECEIPT_SUBMITTED') throw new BadRequestException('No receipt waiting for confirmation');
    const { count } = await this.prisma.maintenanceInvoice.updateMany({
      where: { id: invoiceId, status: 'RECEIPT_SUBMITTED' },
      data: { status: 'PAID', paidAt: new Date(), paidConfirmedById: adminId },
    });
    if (count !== 1) throw new ConflictException('The invoice changed meanwhile — reload and try again');
    await this.notifier.toCustomer(sub, 'تم تأكيد دفع فاتورة الصيانة', `استلمنا دفع فاتورة شهر ${inv.periodIndex} لعقد الصيانة ${sub.referenceCode}. شكراً ليك.`);
    return this.getOne(id);
  }

  async rejectInvoice(id: string, invoiceId: string, reason: string) {
    const { sub, inv } = await this.invoiceOf(id, invoiceId);
    if (inv.status !== 'RECEIPT_SUBMITTED') throw new BadRequestException('No receipt waiting for review');
    const { count } = await this.prisma.maintenanceInvoice.updateMany({
      where: { id: invoiceId, status: 'RECEIPT_SUBMITTED' },
      data: { status: 'UNPAID', receiptRejectedReason: reason },
    });
    if (count !== 1) throw new ConflictException('The invoice changed meanwhile — reload and try again');
    await this.notifier.toCustomer(sub, 'نحتاج إيصالًا آخر', `لم يُقبل إيصال فاتورة شهر ${inv.periodIndex} لعقد ${sub.referenceCode}: ${reason}. ارفع إيصالًا صحيحًا من صفحة عقود الصيانة.`);
    return this.getOne(id);
  }

  // ─── Visits ───────────────────────────────────────────────────────────────

  private async visitOf(id: string, visitId: string) {
    const sub = await this.getOne(id);
    const visit = sub.visits.find((v) => v.id === visitId);
    if (!visit) throw new NotFoundException('Visit not found');
    return { sub, visit };
  }

  async updateVisit(id: string, visitId: string, dto: UpdateVisitDto) {
    const { sub, visit } = await this.visitOf(id, visitId);
    if (visit.status !== 'SCHEDULED') throw new BadRequestException(`A ${visit.status} visit cannot be rescheduled`);
    const when = dto.scheduledFor ? new Date(dto.scheduledFor) : undefined;
    await this.prisma.maintenanceVisit.update({
      where: { id: visitId },
      data: {
        ...(when ? { scheduledFor: when } : {}),
        ...(dto.technicianName !== undefined ? { technicianName: dto.technicianName || null } : {}),
      },
    });
    if (when) {
      await this.notifier.toCustomer(sub, 'ميعاد زيارة الصيانة', `زيارة الصيانة لعقد ${sub.referenceCode} اتحددت يوم ${fmtDate(when)}.`);
    }
    return this.getOne(id);
  }

  async completeVisit(id: string, visitId: string, dto: CompleteVisitDto) {
    const { sub, visit } = await this.visitOf(id, visitId);
    if (visit.status !== 'SCHEDULED' && visit.status !== 'MISSED') {
      throw new BadRequestException(`A ${visit.status} visit cannot be completed`);
    }
    const { count } = await this.prisma.maintenanceVisit.updateMany({
      where: { id: visitId, status: visit.status },
      data: {
        status: 'DONE',
        report: dto.report,
        photoUrls: dto.photoUrls ?? [],
        technicianName: dto.technicianName ?? visit.technicianName,
        completedAt: new Date(),
      },
    });
    if (count !== 1) throw new ConflictException('The visit changed meanwhile — reload and try again');
    await this.notifier.toCustomer(sub, 'تقرير زيارة الصيانة جاهز', `فريق مونترا خلّص زيارة الصيانة لعقد ${sub.referenceCode}، والتقرير متاح في صفحة عقود الصيانة.`);
    return this.getOne(id);
  }

  async markVisitMissed(id: string, visitId: string) {
    const { visit } = await this.visitOf(id, visitId);
    if (visit.status !== 'SCHEDULED') throw new BadRequestException(`A ${visit.status} visit cannot be marked missed`);
    await this.prisma.maintenanceVisit.updateMany({ where: { id: visitId, status: 'SCHEDULED' }, data: { status: 'MISSED' } });
    return this.getOne(id);
  }

  async addVisit(id: string, dto: AddVisitDto) {
    const sub = await this.getOne(id);
    if (sub.status !== 'ACTIVE') throw new BadRequestException('Visits can only be added to an active contract');
    const when = new Date(dto.scheduledFor);
    await this.prisma.maintenanceVisit.create({
      data: { subscriptionId: id, scheduledFor: when, technicianName: dto.technicianName ?? null },
    });
    await this.notifier.toCustomer(sub, 'زيارة صيانة إضافية', `حددنا زيارة صيانة لعقد ${sub.referenceCode} يوم ${fmtDate(when)}.`);
    return this.getOne(id);
  }

  // ─── Lifecycle ────────────────────────────────────────────────────────────

  private async transition(id: string, from: 'ACTIVE' | 'PAUSED', data: Prisma.MaintenanceSubscriptionUpdateManyMutationInput) {
    const { count } = await this.prisma.maintenanceSubscription.updateMany({ where: { id, status: from }, data });
    if (count !== 1) {
      await this.getOne(id); // 404 when it doesn't exist
      throw new BadRequestException(`Only a ${from} contract can do that`);
    }
  }

  /** Paused months are not billed and get no visits; the end date does not move. */
  async pause(id: string) {
    await this.transition(id, 'ACTIVE', { status: 'PAUSED', pausedAt: new Date() });
    const sub = await this.getOne(id);
    await this.notifier.toCustomer(sub, 'تم إيقاف عقد الصيانة مؤقتاً', `عقد الصيانة ${sub.referenceCode} متوقف مؤقتاً. هنبلغك أول ما يرجع يشتغل.`);
    return sub;
  }

  async resume(id: string) {
    await this.transition(id, 'PAUSED', { status: 'ACTIVE', pausedAt: null });
    const sub = await this.getOne(id);
    await this.notifier.toCustomer(sub, 'عقد الصيانة رجع يشتغل', `عقد الصيانة ${sub.referenceCode} رجع نشط.`);
    return sub;
  }

  /** Voids what is still unpaid and cancels future visits, in one transaction. */
  async cancel(id: string, reason: string, adminId: string) {
    const sub = await this.getOne(id);
    if (sub.status !== 'ACTIVE' && sub.status !== 'PAUSED') {
      throw new BadRequestException(`A ${sub.status} contract cannot be cancelled`);
    }
    const now = new Date();
    const disposition = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.maintenanceSubscription.updateMany({
        where: { id, status: sub.status },
        data: { status: 'CANCELLED', cancelledAt: now, cancelReason: reason },
      });
      if (count !== 1) throw new ConflictException('The contract changed meanwhile — reload and try again');
      // Only invoices nobody paid are voided. A submitted receipt stays
      // RECEIPT_SUBMITTED so finance can still confirm or reject it (the
      // customer may well have transferred the money); voiding it used to
      // drop that review on the floor.
      await tx.maintenanceInvoice.updateMany({
        where: { subscriptionId: id, status: 'UNPAID' },
        data: { status: 'VOID' },
      });
      await tx.maintenanceVisit.updateMany({ where: { subscriptionId: id, status: 'SCHEDULED' }, data: { status: 'CANCELLED' } });

      // Money paid for months that will now not be served: invoices paid for
      // periods starting after today, and upfront credit applied to them.
      const invoices = await tx.maintenanceInvoice.findMany({ where: { subscriptionId: id } });
      let held = new Prisma.Decimal(0);
      for (const inv of invoices) {
        if (inv.periodStart <= now) continue;
        if (inv.status === 'PAID') held = held.plus(inv.amountDue);
        held = held.plus(inv.creditApplied);
      }
      return this.dispositions.openIfNeeded(tx, {
        entityType: 'MaintenanceSubscription',
        entityId: id,
        customerId: sub.customerId,
        heldAmount: held,
        pendingReceipts: invoices.filter((i) => i.status === 'RECEIPT_SUBMITTED').length,
        reason: `Contract cancelled by admin: ${reason}`,
        openedById: adminId,
      });
    });
    await this.notifier.toCustomer(
      sub,
      'تم إلغاء عقد الصيانة',
      `عقد الصيانة ${sub.referenceCode} اتلغى: ${reason}.` +
        (disposition ? ' فريق الحسابات هيراجع المبالغ المدفوعة ويتواصل معاك بخصوصها.' : ''),
    );
    return this.getOne(id);
  }

}
