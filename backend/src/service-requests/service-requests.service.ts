import { randomUUID } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ServiceRequestStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsFacadeService } from '../settings/settings-facade.service';
import { POLICY_KEYS, getJsonSetting } from '../common/platform-settings.util';
import { nextStatus } from './service-request.state';
import { readServicesConfig } from './service-settings';
import { ServiceCoverageService } from './service-coverage.service';
import { ServiceNotifier } from './service-notifier';
import { MaintenanceService } from '../maintenance/maintenance.service';
import { CreateServiceRequestDto, ServiceReceiptDto } from './dto/service-request.dto';
import { UploadedAssetService } from '../upload/uploaded-asset.service';
import { FinancialDispositionsService } from '../financial-dispositions/financial-dispositions.service';
import { serviceMoneyAtCancel } from './service-request.state';
import { isManagedServicesEnabled, managedServicePaused, managedServicesEnabled } from './managed-services';

export const WITH_QUOTE = { quote: true } as const;

@Injectable()
export class ServiceRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsFacadeService,
    private readonly coverage: ServiceCoverageService,
    private readonly notifier: ServiceNotifier,
    private readonly assets: UploadedAssetService,
    private readonly dispositions: FinancialDispositionsService,
    private readonly maintenance?: MaintenanceService,
  ) {}

  async getPublicConfig() {
    const [config, minFees] = await Promise.all([
      readServicesConfig(this.settings),
      this.coverage.minFees(),
    ]);
    return { ...config, minFees };
  }

  /** Bank/InstaPay details for paying the inspection fee or deposit. Logged-in customers only — see cabin/payment-details precedent: anonymous exposure lets phishing clones scrape real payment details. */
  getPaymentDetails() {
    return getJsonSetting(this.prisma, POLICY_KEYS.PLATFORM_BANK_DETAILS);
  }

  /**
   * New managed booking. Paused for customers unless the `services.managedEnabled` setting
   * (env MANAGED_SERVICES_ENABLED is the fallback; managed-services.ts): 410 MANAGED_SERVICE_PAUSED points to POST /service-jobs.
   * `createdByAdmin` bypasses the pause for a future admin-created request
   * (no admin create route exists today).
   */
  async create(userId: string, dto: CreateServiceRequestDto, opts: { createdByAdmin?: boolean; env?: NodeJS.ProcessEnv } = {}) {
    const enabled = opts.env ? managedServicesEnabled(opts.env) : await isManagedServicesEnabled(this.prisma as never);
    if (!opts.createdByAdmin && !enabled) {
      const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { locale: true } }).catch(() => null);
      throw managedServicePaused(user?.locale);
    }
    // The governorate must be served for this service type, and the fee is
    // ALWAYS resolved server-side from coverage/settings — the client never
    // sends it, and a client-sent `governorate` string is ignored in favour
    // of the section's own Arabic name.
    const { section, fee } = await this.coverage.resolveFee(dto.sectionId, dto.type);
    const created = await this.prisma.serviceRequest.create({
      data: {
        referenceCode: `SRV-${randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`,
        customerId: userId,
        type: dto.type,
        status: ServiceRequestStatus.PENDING_PAYMENT,
        buildingType: dto.buildingType,
        floors: dto.floors,
        stops: dto.stops ?? null,
        capacityKg: dto.capacityKg ?? null,
        doorType: dto.doorType ?? null,
        existingBrand: dto.existingBrand ?? null,
        problemDescription: dto.problemDescription ?? null,
        photoUrls: dto.photoUrls ?? [],
        sectionId: section.id,
        governorate: section.nameAr ?? section.name,
        city: dto.city,
        street: dto.street,
        landmark: dto.landmark ?? null,
        mapUrl: dto.mapUrl ?? null,
        contactName: dto.contactName,
        contactPhone: dto.contactPhone,
        altPhone: dto.altPhone ?? null,
        whatsapp: dto.whatsapp ?? null,
        preferredDate: dto.preferredDate ? new Date(dto.preferredDate) : null,
        preferredSlot: dto.preferredSlot ?? null,
        inspectionFee: fee,
      },
      include: WITH_QUOTE,
    });
    await this.notifier.toAdmin(
      created,
      'طلب معاينة جديد',
      `طلب ${created.referenceCode} من ${created.contactName} (${created.city}). في انتظار إيصال رسوم المعاينة.`,
      true,
    );
    return created;
  }

  listMine(userId: string) {
    return this.prisma.serviceRequest.findMany({
      where: { customerId: userId },
      orderBy: { createdAt: 'desc' },
      include: WITH_QUOTE,
    });
  }

  async getMine(userId: string, id: string) {
    const req = await this.prisma.serviceRequest.findUnique({ where: { id }, include: WITH_QUOTE });
    // 404, not 403: another customer's request id must not be confirmable.
    if (!req || req.customerId !== userId) throw new NotFoundException('Service request not found');
    return req;
  }

  async submitReceipt(userId: string, id: string, dto: ServiceReceiptDto) {
    const req = await this.getMine(userId, id);
    const to = nextStatus('SUBMIT_RECEIPT', req.status);
    const { asset, url } = await this.assets.resolveReceiptForAttach(userId, dto.receiptUrl);
    const updated = await this.guardedUpdate(id, { status: req.status }, {
      status: to,
      receiptUrl: url,
      receiptReference: dto.reference ?? null,
      receiptAt: new Date(),
      receiptRejectedReason: null,
    });
    await this.assets.markAttached(asset.id);
    await this.notifier.toAdmin(req, 'إيصال رسوم معاينة للمراجعة', `العميل رفع إيصال رسوم المعاينة للطلب ${req.referenceCode}.`);
    return updated;
  }

  async acceptQuote(userId: string, id: string, revision: number) {
    const req = await this.getMine(userId, id);
    nextStatus('ACCEPT_QUOTE', req.status);
    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      // Lock the request row to serialize against admin revise
      await tx.$queryRaw(Prisma.sql`SELECT id FROM service_requests WHERE id = ${id} FOR UPDATE`);

      // Re-read the quote inside the transaction
      const freshQuote = await tx.serviceQuote.findUnique({ where: { requestId: id } });
      if (!freshQuote) throw new BadRequestException('No quote to accept');
      if (freshQuote.revision !== revision) {
        throw new ConflictException({
          statusCode: 409,
          code: 'QUOTE_CHANGED',
          message: 'عرض السعر اتعدّل. راجع العرض الجديد قبل الموافقة.',
          revision: freshQuote.revision,
        });
      }
      if (freshQuote.validUntil.getTime() < Date.now()) {
        throw new BadRequestException('This quote has expired — ask us for an updated one');
      }
      const noDeposit = new Prisma.Decimal(freshQuote.depositAmount).lte(0);

      const { count } = await tx.serviceRequest.updateMany({
        where: { id, status: ServiceRequestStatus.QUOTED },
        data: noDeposit
          ? { status: 'IN_PROGRESS', depositStatus: 'CONFIRMED', depositAmount: 0, depositConfirmedAt: now }
          : { status: 'ACCEPTED', depositStatus: 'PENDING', depositAmount: freshQuote.depositAmount },
      });
      if (count !== 1) throw new ConflictException('The request changed meanwhile — reload and try again');
      await tx.serviceQuote.update({ where: { id: freshQuote.id }, data: { acceptedAt: now } });
      return tx.serviceRequest.findUnique({ where: { id }, include: WITH_QUOTE });
    });
    await this.notifier.toAdmin(req, 'تمت الموافقة على عرض سعر', `العميل وافق على عرض السعر للطلب ${req.referenceCode}.`);
    // Zero-deposit quote: accepting it is the confirmed first payment, so a
    // maintenance contract starts right away.
    if (req.type === 'MAINTENANCE_CONTRACT' && updated?.status === 'IN_PROGRESS') {
      await this.maintenance?.createFromServiceRequestSafe(id);
    }
    return updated;
  }

  async declineQuote(userId: string, id: string, reason?: string) {
    const req = await this.getMine(userId, id);
    const to = nextStatus('DECLINE_QUOTE', req.status);
    const updated = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.serviceRequest.updateMany({
        where: { id, status: req.status },
        data: { status: to },
      });
      if (count !== 1) throw new ConflictException('The request changed meanwhile — reload and try again');
      if (req.quote) {
        await tx.serviceQuote.update({
          where: { id: req.quote.id },
          data: { declinedAt: new Date(), declineReason: reason ?? null },
        });
      }
      return tx.serviceRequest.findUnique({ where: { id }, include: WITH_QUOTE });
    });
    await this.notifier.toAdmin(req, 'تم رفض عرض سعر', `العميل رفض عرض السعر للطلب ${req.referenceCode}${reason ? `: ${reason}` : ''}.`);
    return updated;
  }

  async submitDepositReceipt(userId: string, id: string, dto: ServiceReceiptDto) {
    const req = await this.getMine(userId, id);
    if (
      req.status !== ServiceRequestStatus.ACCEPTED ||
      (req.depositStatus !== 'PENDING' && req.depositStatus !== 'RECEIPT_SUBMITTED')
    ) {
      throw new BadRequestException(`No deposit is due on a ${req.status} request`);
    }
    const { asset, url } = await this.assets.resolveReceiptForAttach(userId, dto.receiptUrl);
    const updated = await this.guardedUpdate(
      id,
      { status: ServiceRequestStatus.ACCEPTED, depositStatus: req.depositStatus },
      {
        depositStatus: 'RECEIPT_SUBMITTED',
        depositReceiptUrl: url,
        depositReference: dto.reference ?? null,
        depositReceiptAt: new Date(),
        depositRejectedReason: null,
      },
    );
    await this.assets.markAttached(asset.id);
    await this.notifier.toAdmin(req, 'إيصال مقدم تنفيذ للمراجعة', `العميل رفع إيصال مقدم التنفيذ للطلب ${req.referenceCode}.`);
    return updated;
  }

  async cancel(userId: string, id: string) {
    const req = await this.getMine(userId, id);
    const to = nextStatus('CUSTOMER_CANCEL', req.status);
    // A customer can cancel with a fee receipt still unreviewed: the transfer
    // may have been made, so finance gets a review instead of a silent cancel.
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.serviceRequest.updateMany({
        where: { id, status: req.status },
        data: { status: to, cancelledAt: new Date(), cancelReason: 'ألغاه العميل' },
      });
      if (count !== 1) throw new ConflictException('The request changed meanwhile — reload and try again');
      await this.dispositions.openIfNeeded(tx, {
        entityType: 'ServiceRequest',
        entityId: id,
        customerId: userId,
        ...serviceMoneyAtCancel(req),
        reason: 'Cancelled by the customer',
        openedById: userId,
      });
    });
    const updated = await this.prisma.serviceRequest.findUnique({ where: { id }, include: WITH_QUOTE });
    await this.notifier.toAdmin(req, 'تم إلغاء طلب معاينة', `العميل ألغى الطلب ${req.referenceCode}.`);
    return updated;
  }

  /** Conditional write: fails with 409 if another request moved the row first. */
  private async guardedUpdate(
    id: string,
    where: Prisma.ServiceRequestWhereInput,
    data: Prisma.ServiceRequestUpdateManyMutationInput,
  ) {
    const { count } = await this.prisma.serviceRequest.updateMany({ where: { id, ...where }, data });
    if (count !== 1) throw new ConflictException('The request changed meanwhile — reload and try again');
    return this.prisma.serviceRequest.findUnique({ where: { id }, include: WITH_QUOTE });
  }
}
