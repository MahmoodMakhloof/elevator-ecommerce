import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, ServiceRequestStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsFacadeService } from '../settings/settings-facade.service';
import { nextStatus } from './service-request.state';
import { computeServiceQuote } from './service-quote.util';
import { readServicesConfig } from './service-settings';
import { ServiceNotifier } from './service-notifier';
import { WITH_QUOTE } from './service-requests.service';
import { MaintenanceService } from '../maintenance/maintenance.service';
import { AdminListQueryDto, RecordReportDto, ScheduleVisitDto, UpsertQuoteDto } from './dto/service-request.dto';
import { FinancialDispositionsService } from '../financial-dispositions/financial-dispositions.service';
import { serviceMoneyAtCancel } from './service-request.state';

const ADMIN_INCLUDE = {
  quote: true,
  customer: { select: { id: true, name: true, email: true, phone: true } },
} as const;

/**
 * "Needs a human": a receipt (inspection fee or execution deposit) is sitting
 * unreviewed. Shared by the sidebar badge (`actionCount`) and the admin
 * queue's `needsAction=true` filter so the two definitions of "needs review"
 * can never drift apart — an ACCEPTED request with a deposit receipt waiting
 * has no status of its own that a plain `status` filter could match.
 */
export const NEEDS_ACTION_WHERE: Prisma.ServiceRequestWhereInput = {
  OR: [{ status: 'RECEIPT_SUBMITTED' }, { status: 'ACCEPTED', depositStatus: 'RECEIPT_SUBMITTED' }],
};

@Injectable()
export class ServiceRequestsAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsFacadeService,
    private readonly notifier: ServiceNotifier,
    private readonly dispositions: FinancialDispositionsService,
    private readonly maintenance?: MaintenanceService,
  ) {}

  async list(q: AdminListQueryDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const term = q.q?.trim();
    // AND'd together (not spread into one object) so `needsAction`'s OR and
    // the search term's OR never collide under the same `OR` key.
    const filters: Prisma.ServiceRequestWhereInput[] = [
      ...(q.status ? [{ status: q.status }] : []),
      ...(q.type ? [{ type: q.type }] : []),
      ...(q.needsAction ? [NEEDS_ACTION_WHERE] : []),
      ...(term
        ? [{ OR: [{ referenceCode: { contains: term } }, { contactName: { contains: term } }, { contactPhone: { contains: term } }] }]
        : []),
    ];
    const where: Prisma.ServiceRequestWhereInput = filters.length ? { AND: filters } : {};
    const [data, total] = await Promise.all([
      this.prisma.serviceRequest.findMany({
        where,
        include: ADMIN_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.serviceRequest.count({ where }),
    ]);
    return { data, total, page, limit };
  }

  async getOne(id: string) {
    const req = await this.prisma.serviceRequest.findUnique({ where: { id }, include: ADMIN_INCLUDE });
    if (!req) throw new NotFoundException('Service request not found');
    return req;
  }

  /** What the sidebar badge counts: receipts waiting for a human. */
  actionCount() {
    return this.prisma.serviceRequest.count({ where: NEEDS_ACTION_WHERE });
  }

  async confirmPayment(id: string, adminId: string) {
    const req = await this.getOne(id);
    const to = nextStatus('CONFIRM_PAYMENT', req.status);
    if (!req.receiptUrl) throw new BadRequestException('No receipt on file to confirm');
    const updated = await this.guardedUpdate(id, { status: req.status }, { status: to, paidAt: new Date(), paidConfirmedById: adminId });
    await this.notifier.toCustomer(req, 'تم تأكيد دفع رسوم المعاينة', `استلمنا رسوم معاينة الطلب ${req.referenceCode}. هنتواصل معاك لتحديد ميعاد الزيارة.`);
    return updated;
  }

  async rejectReceipt(id: string, reason: string) {
    const req = await this.getOne(id);
    const to = nextStatus('REJECT_RECEIPT', req.status);
    const updated = await this.guardedUpdate(id, { status: req.status }, { status: to, receiptRejectedReason: reason });
    await this.notifier.toCustomer(req, 'محتاجين إيصال تاني', `إيصال رسوم معاينة الطلب ${req.referenceCode} ما اتقبلش: ${reason}. ارفع إيصال صحيح من صفحة الطلب.`);
    return updated;
  }

  async schedule(id: string, dto: ScheduleVisitDto) {
    const req = await this.getOne(id);
    const to = nextStatus('SCHEDULE', req.status);
    const when = new Date(dto.scheduledAt);
    const updated = await this.guardedUpdate(id, { status: req.status }, {
      status: to,
      scheduledAt: when,
      engineerName: dto.engineerName,
      engineerPhone: dto.engineerPhone ?? null,
    });
    await this.notifier.toCustomer(
      req,
      'تم تحديد ميعاد المعاينة',
      `المهندس ${dto.engineerName} هيزورك يوم ${when.toLocaleString('ar-EG', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Africa/Cairo' })} لمعاينة الطلب ${req.referenceCode}.`,
    );
    return updated;
  }

  async recordReport(id: string, dto: RecordReportDto) {
    const req = await this.getOne(id);
    const to = nextStatus('RECORD_REPORT', req.status);
    const updated = await this.guardedUpdate(id, { status: req.status }, {
      status: to,
      reportFindings: dto.findings,
      reportAttachmentUrls: dto.attachmentUrls ?? [],
      inspectedAt: new Date(),
    });
    await this.notifier.toCustomer(req, 'تقرير المعاينة جاهز', `تقرير معاينة الطلب ${req.referenceCode} متاح دلوقتي. عرض السعر هيوصلك قريب.`);
    return updated;
  }

  async upsertQuote(id: string, dto: UpsertQuoteDto) {
    const req = await this.getOne(id);
    const to = nextStatus('PUBLISH_QUOTE', req.status);
    const validUntil = new Date(dto.validUntil);
    if (!(validUntil.getTime() > Date.now())) throw new BadRequestException('Quote validity must be in the future');
    const pct = dto.depositPercent ?? (await readServicesConfig(this.settings)).depositPercent;
    const q = computeServiceQuote(dto.lines, req.inspectionFee, pct);
    const isContract = req.type === 'MAINTENANCE_CONTRACT';
    const fields = {
      lines: q.lines as unknown as Prisma.InputJsonValue,
      subtotal: q.subtotal,
      inspectionCredit: q.inspectionCredit,
      total: q.total,
      depositPercent: q.depositPercent,
      depositAmount: q.depositAmount,
      validUntil,
      notes: dto.notes ?? null,
      contractMonths: isContract ? dto.contractMonths ?? null : null,
      visitsPerMonth: isContract ? dto.visitsPerMonth ?? null : null,
    };
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT id FROM service_requests WHERE id = ${id} FOR UPDATE`);
      const { count } = await tx.serviceRequest.updateMany({ where: { id, status: req.status }, data: { status: to } });
      if (count !== 1) throw new ConflictException('The request changed meanwhile — reload and try again');
      await tx.serviceQuote.upsert({
        where: { requestId: id },
        create: { requestId: id, ...fields },
        update: { ...fields, revision: { increment: 1 }, acceptedAt: null, declinedAt: null, declineReason: null },
      });
      return tx.serviceRequest.findUnique({ where: { id }, include: ADMIN_INCLUDE });
    });
    await this.notifier.toCustomer(
      req,
      req.quote ? 'تم تحديث عرض السعر' : 'عرض السعر جاهز',
      `عرض سعر الطلب ${req.referenceCode} جاهز للمراجعة والموافقة، ورسوم المعاينة مخصومة منه.`,
    );
    return updated;
  }

  async confirmDeposit(id: string, adminId: string) {
    const req = await this.getOne(id);
    const to = nextStatus('START_WORK', req.status);
    if (req.depositStatus !== 'RECEIPT_SUBMITTED') throw new BadRequestException('No deposit receipt waiting for confirmation');
    const updated = await this.guardedUpdate(
      id,
      { status: req.status, depositStatus: 'RECEIPT_SUBMITTED' },
      { status: to, depositStatus: 'CONFIRMED', depositConfirmedAt: new Date(), depositConfirmedById: adminId },
    );
    await this.notifier.toCustomer(req, 'تم تأكيد المقدم — بدأنا التنفيذ', `استلمنا مقدم الطلب ${req.referenceCode} وفريقنا بدأ التنفيذ.`);
    // A maintenance contract's first payment is in: start the subscription
    // (monthly invoices + visits). Never fails this confirmation; the daily
    // job retries a failed creation.
    if (req.type === 'MAINTENANCE_CONTRACT') await this.maintenance?.createFromServiceRequestSafe(id);
    return updated;
  }

  async rejectDeposit(id: string, reason: string) {
    const req = await this.getOne(id);
    if (req.status !== ServiceRequestStatus.ACCEPTED || req.depositStatus !== 'RECEIPT_SUBMITTED') {
      throw new BadRequestException('No deposit receipt waiting for review');
    }
    const updated = await this.guardedUpdate(
      id,
      { status: req.status, depositStatus: 'RECEIPT_SUBMITTED' },
      { depositStatus: 'PENDING', depositRejectedReason: reason },
    );
    await this.notifier.toCustomer(req, 'محتاجين إيصال مقدم تاني', `إيصال مقدم الطلب ${req.referenceCode} ما اتقبلش: ${reason}.`);
    return updated;
  }

  async complete(id: string) {
    const req = await this.getOne(id);
    const to = nextStatus('COMPLETE', req.status);
    const updated = await this.guardedUpdate(id, { status: req.status }, { status: to, completedAt: new Date() });
    await this.notifier.toCustomer(req, 'تم تنفيذ الطلب', `الطلب ${req.referenceCode} اتنفذ بالكامل. شكراً لثقتك في مونترا.`);
    return updated;
  }

  async cancel(id: string, reason: string, adminId: string) {
    const req = await this.getOne(id);
    const to = nextStatus('ADMIN_CANCEL', req.status);
    // Cancelling after the inspection fee was confirmed, or with a receipt
    // still unreviewed, leaves money to account for: the same transaction opens
    // the finance review (see FinancialDispositionsService) so it cannot be lost.
    const disposition = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.serviceRequest.updateMany({
        where: { id, status: req.status, depositStatus: req.depositStatus },
        data: { status: to, cancelReason: reason, cancelledAt: new Date() },
      });
      if (count !== 1) throw new ConflictException('The request changed meanwhile — reload and try again');
      return this.dispositions.openIfNeeded(tx, {
        entityType: 'ServiceRequest',
        entityId: id,
        customerId: req.customerId,
        ...serviceMoneyAtCancel(req),
        reason: `Cancelled by admin: ${reason}`,
        openedById: adminId,
      });
    });
    await this.notifier.toCustomer(
      req,
      'تم إلغاء الطلب',
      `الطلب ${req.referenceCode} اتلغى: ${reason}.` +
        (disposition ? ' فريق الحسابات هيراجع المبلغ المدفوع ويتواصل معاك بخصوصه.' : ''),
    );
    return this.prisma.serviceRequest.findUnique({ where: { id }, include: ADMIN_INCLUDE });
  }

  private async guardedUpdate(
    id: string,
    where: Prisma.ServiceRequestWhereInput,
    data: Prisma.ServiceRequestUpdateManyMutationInput,
  ) {
    const { count } = await this.prisma.serviceRequest.updateMany({ where: { id, ...where }, data });
    if (count !== 1) throw new ConflictException('The request changed meanwhile — reload and try again');
    return this.prisma.serviceRequest.findUnique({ where: { id }, include: ADMIN_INCLUDE });
  }
}
