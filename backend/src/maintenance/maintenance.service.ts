import { randomUUID } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { MaintenanceSubscription, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MaintenanceNotifier } from './maintenance-notifier';
import {
  RENEWAL_REMINDER_DAYS,
  addDays,
  cairoToday,
  chargeForPeriod,
  contractEndDate,
  monthlyPrice,
  periodBounds,
  planGeneration,
  visitDatesForPeriod,
} from './maintenance-schedule';
import { UploadedAssetService } from '../upload/uploaded-asset.service';

type Tx = Prisma.TransactionClient;

/** What a customer sees of an invoice — no admin ids. */
export const CUSTOMER_INVOICE_SELECT = {
  id: true,
  periodIndex: true,
  periodStart: true,
  periodEnd: true,
  amount: true,
  creditApplied: true,
  amountDue: true,
  dueDate: true,
  status: true,
  receiptReference: true,
  receiptAt: true,
  receiptRejectedReason: true,
  paidAt: true,
} satisfies Prisma.MaintenanceInvoiceSelect;

export const CUSTOMER_VISIT_SELECT = {
  id: true,
  scheduledFor: true,
  status: true,
  technicianName: true,
  report: true,
  photoUrls: true,
  completedAt: true,
} satisfies Prisma.MaintenanceVisitSelect;

export const CUSTOMER_SUBSCRIPTION_SELECT = {
  id: true,
  referenceCode: true,
  serviceRequestId: true,
  monthlyPrice: true,
  contractTotal: true,
  upfrontPaid: true,
  contractMonths: true,
  visitsPerMonth: true,
  startDate: true,
  endDate: true,
  status: true,
  autoRenew: true,
  governorate: true,
  city: true,
  street: true,
  landmark: true,
  pausedAt: true,
  cancelledAt: true,
  cancelReason: true,
  createdAt: true,
  serviceRequest: { select: { referenceCode: true } },
  invoices: { select: CUSTOMER_INVOICE_SELECT, orderBy: { periodIndex: 'asc' } },
  visits: { select: CUSTOMER_VISIT_SELECT, orderBy: { scheduledFor: 'asc' } },
} satisfies Prisma.MaintenanceSubscriptionSelect;

const fmtDate = (d: Date) =>
  d.toLocaleDateString('ar-EG', { dateStyle: 'long', timeZone: 'UTC' });

/**
 * Maintenance subscriptions: created from a paid MAINTENANCE_CONTRACT service
 * request, then advanced once a day by `MaintenanceCronService`. Every write
 * that the scheduler can repeat is idempotent (unique period index, conditional
 * updates), so a double run or a crash mid-sweep never double-bills.
 */
@Injectable()
export class MaintenanceService {
  private readonly logger = new Logger(MaintenanceService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifier: MaintenanceNotifier,
    private readonly assets: UploadedAssetService,
  ) {}

  // ─── Creation ─────────────────────────────────────────────────────────────

  /**
   * Turns a MAINTENANCE_CONTRACT request whose first payment is confirmed
   * (deposit CONFIRMED — or a zero-deposit quote accepted) into a
   * subscription. Idempotent: returns the existing one if already created.
   *
   * Pricing rule: the quote `total` (inspection credit already deducted) is
   * the whole contract's price, split evenly over `contractMonths`. The
   * confirmed deposit is credited month by month, so a 100% deposit makes the
   * contract fully prepaid and every monthly invoice is born PAID at 0 due.
   */
  async createFromServiceRequest(requestId: string, now: Date = new Date()) {
    const req = await this.prisma.serviceRequest.findUnique({
      where: { id: requestId },
      include: { quote: true, maintenanceSubscription: true },
    });
    if (!req || req.type !== 'MAINTENANCE_CONTRACT') return null;
    if (req.maintenanceSubscription) return req.maintenanceSubscription;
    if (req.depositStatus !== 'CONFIRMED' || !['IN_PROGRESS', 'COMPLETED'].includes(req.status)) return null;
    const quote = req.quote;
    if (!quote?.acceptedAt) return null;
    const months = quote.contractMonths ?? 0;
    if (months < 1) {
      this.logger.warn(`Maintenance request ${req.referenceCode} has no contract months — no subscription created`);
      return null;
    }

    const startDate = cairoToday(now);
    const total = new Prisma.Decimal(quote.total);
    const upfront = new Prisma.Decimal(req.depositAmount ?? 0);
    let created: MaintenanceSubscription;
    try {
      created = await this.prisma.$transaction(async (tx) => {
        const sub = await tx.maintenanceSubscription.create({
          data: {
            referenceCode: `MNT-${randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`,
            customerId: req.customerId,
            serviceRequestId: req.id,
            quoteId: quote.id,
            monthlyPrice: monthlyPrice(total, months),
            contractTotal: total,
            upfrontPaid: upfront,
            contractMonths: months,
            visitsPerMonth: Math.max(1, quote.visitsPerMonth ?? 1),
            startDate,
            endDate: contractEndDate(startDate, months),
            governorate: req.governorate,
            city: req.city,
            street: req.street,
            landmark: req.landmark,
            contactName: req.contactName,
            contactPhone: req.contactPhone,
          },
        });
        await this.advanceInTx(tx, sub, startDate, now);
        return sub;
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return this.prisma.maintenanceSubscription.findUnique({ where: { serviceRequestId: req.id } });
      }
      throw err;
    }

    await this.notifier.toCustomer(
      created,
      'عقد الصيانة بدأ',
      `عقد الصيانة ${created.referenceCode} بدأ من ${fmtDate(startDate)} لمدة ${months} شهر. تقدر تتابع الزيارات والفواتير من صفحة عقود الصيانة.`,
    );
    await this.notifier.toAdmin(created, 'عقد صيانة جديد', `اتعمل عقد الصيانة ${created.referenceCode} من الطلب ${req.referenceCode}.`);
    return created;
  }

  /** Never lets a failed subscription creation fail the payment confirmation that triggered it — the daily job retries. */
  async createFromServiceRequestSafe(requestId: string) {
    try {
      return await this.createFromServiceRequest(requestId);
    } catch (err) {
      this.logger.error(`Maintenance subscription creation failed for request ${requestId}`, err as Error);
      return null;
    }
  }

  // ─── Scheduler ────────────────────────────────────────────────────────────

  /** Creates invoice + visits for every period that is due, under a row lock. Returns the invoices created. */
  private async advanceInTx(tx: Tx, sub: MaintenanceSubscription, today: Date, now: Date) {
    const plan = planGeneration({
      startDate: sub.startDate,
      contractMonths: sub.contractMonths,
      nextPeriodIndex: sub.nextPeriodIndex,
      status: sub.status,
      today,
    });
    if (plan.nextPeriodIndex === sub.nextPeriodIndex) return [];
    const { count } = await tx.maintenanceSubscription.updateMany({
      where: { id: sub.id, nextPeriodIndex: sub.nextPeriodIndex, status: sub.status },
      data: { nextPeriodIndex: plan.nextPeriodIndex },
    });
    if (count !== 1) return []; // another run got here first
    const invoices = [];
    for (const k of plan.generate) {
      const { periodStart, periodEnd } = periodBounds(sub.startDate, k);
      const charge = chargeForPeriod(sub.contractTotal, sub.upfrontPaid, sub.contractMonths, k);
      const prepaid = charge.amountDue.lte(0);
      invoices.push(
        await tx.maintenanceInvoice.create({
          data: {
            subscriptionId: sub.id,
            periodIndex: k,
            periodStart,
            periodEnd,
            amount: charge.amount,
            creditApplied: charge.creditApplied,
            amountDue: charge.amountDue,
            dueDate: periodStart,
            status: prepaid ? 'PAID' : 'UNPAID',
            paidAt: prepaid ? now : null,
          },
        }),
      );
      await tx.maintenanceVisit.createMany({
        data: visitDatesForPeriod(periodStart, periodEnd, sub.visitsPerMonth).map((scheduledFor, i) => ({
          subscriptionId: sub.id,
          periodIndex: k,
          seq: i + 1,
          scheduledFor,
        })),
        skipDuplicates: true,
      });
    }
    return invoices;
  }

  /** Advances one subscription; used by the daily job. */
  async advance(subscriptionId: string, today: Date, now: Date = new Date()) {
    const created = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT id FROM maintenance_subscriptions WHERE id = ${subscriptionId} FOR UPDATE`);
      const sub = await tx.maintenanceSubscription.findUnique({ where: { id: subscriptionId } });
      if (!sub) return { sub: null, invoices: [] };
      return { sub, invoices: await this.advanceInTx(tx, sub, today, now) };
    });
    if (created.sub) {
      for (const inv of created.invoices.filter((i) => i.status === 'UNPAID')) {
        await this.notifier.toCustomer(
          created.sub,
          'فاتورة صيانة جديدة',
          `فاتورة شهر ${inv.periodIndex} من عقد الصيانة ${created.sub.referenceCode} جاهزة بمبلغ ${inv.amountDue.toFixed(2)} ج.م، مستحقة ${fmtDate(inv.dueDate)}.`,
        );
      }
    }
    return created.invoices;
  }

  /** The whole daily sweep. Each step is idempotent and isolated per subscription. */
  async runDaily(now: Date = new Date()) {
    const today = cairoToday(now);
    const stats = { created: 0, invoices: 0, expired: 0, reminders: 0, failed: 0 };

    // 1. Safety net: a contract whose payment was confirmed but whose
    //    subscription creation failed at the time.
    const orphans = await this.prisma.serviceRequest.findMany({
      where: {
        type: 'MAINTENANCE_CONTRACT',
        depositStatus: 'CONFIRMED',
        status: { in: ['IN_PROGRESS', 'COMPLETED'] },
        maintenanceSubscription: { is: null },
        quote: { is: { acceptedAt: { not: null }, contractMonths: { gte: 1 } } },
      },
      select: { id: true },
      take: 50,
    });
    for (const o of orphans) {
      try {
        if (await this.createFromServiceRequest(o.id, now)) stats.created++;
      } catch (err) {
        stats.failed++;
        this.logger.error(`Backfill failed for request ${o.id}: ${(err as Error).message}`);
      }
    }

    // 2. Invoices + visits for the coming periods (paused ones skip periods).
    const running = await this.prisma.maintenanceSubscription.findMany({
      where: { status: { in: ['ACTIVE', 'PAUSED'] } },
      select: { id: true },
    });
    for (const s of running) {
      try {
        stats.invoices += (await this.advance(s.id, today, now)).length;
      } catch (err) {
        stats.failed++;
        this.logger.error(`Advancing maintenance ${s.id} failed: ${(err as Error).message}`);
      }
    }

    // 3. Renewal reminders — before expiry, so a contract ending today still gets one.
    const nearing = await this.prisma.maintenanceSubscription.findMany({
      where: {
        status: { in: ['ACTIVE', 'PAUSED'] },
        renewalReminderSentAt: null,
        endDate: { gte: today, lte: addDays(today, RENEWAL_REMINDER_DAYS) },
      },
      include: { customer: { select: { email: true } } },
    });
    for (const s of nearing) {
      const { count } = await this.prisma.maintenanceSubscription.updateMany({
        where: { id: s.id, renewalReminderSentAt: null },
        data: { renewalReminderSentAt: now },
      });
      if (count !== 1) continue;
      stats.reminders++;
      const msg = `عقد الصيانة ${s.referenceCode} بينتهي يوم ${fmtDate(s.endDate)}. جدّد العقد عشان الأسانسير يفضل تحت صيانة مونترا من غير انقطاع.`;
      await this.notifier.toCustomer(s, 'عقد الصيانة قرب ينتهي', msg);
      await this.notifier.emailCustomer(s.customer?.email, 'تجديد عقد الصيانة — مونترا', msg);
      await this.notifier.toAdmin(s, 'عقد صيانة قرب ينتهي', `عقد ${s.referenceCode} (${s.contactName}) بينتهي ${fmtDate(s.endDate)}.`);
    }

    // 4. Expiry.
    const { count: expired } = await this.prisma.maintenanceSubscription.updateMany({
      where: { status: { in: ['ACTIVE', 'PAUSED'] }, endDate: { lt: today } },
      data: { status: 'EXPIRED' },
    });
    stats.expired = expired;
    return stats;
  }

  // ─── Customer ─────────────────────────────────────────────────────────────

  listMine(userId: string) {
    return this.prisma.maintenanceSubscription.findMany({
      where: { customerId: userId },
      orderBy: { createdAt: 'desc' },
      select: CUSTOMER_SUBSCRIPTION_SELECT,
    });
  }

  async getMine(userId: string, id: string) {
    const sub = await this.prisma.maintenanceSubscription.findFirst({
      where: { id, customerId: userId },
      select: CUSTOMER_SUBSCRIPTION_SELECT,
    });
    // 404, not 403: someone else's contract id must not be confirmable.
    if (!sub) throw new NotFoundException('Maintenance contract not found');
    return sub;
  }

  async submitInvoiceReceipt(userId: string, id: string, invoiceId: string, dto: { receiptUrl: string; reference?: string }) {
    const sub = await this.getMine(userId, id);
    const inv = sub.invoices.find((i) => i.id === invoiceId);
    if (!inv) throw new NotFoundException('Invoice not found');
    if (inv.status !== 'UNPAID' && inv.status !== 'RECEIPT_SUBMITTED') {
      throw new BadRequestException(`No payment is due on a ${inv.status} invoice`);
    }
    const { asset, url } = await this.assets.resolveReceiptForAttach(userId, dto.receiptUrl);
    const { count } = await this.prisma.maintenanceInvoice.updateMany({
      where: { id: invoiceId, subscriptionId: id, status: inv.status },
      data: {
        status: 'RECEIPT_SUBMITTED',
        receiptUrl: url,
        receiptReference: dto.reference ?? null,
        receiptAt: new Date(),
        receiptRejectedReason: null,
      },
    });
    if (count !== 1) throw new ConflictException('The invoice changed meanwhile — reload and try again');
    await this.assets.markAttached(asset.id);
    await this.notifier.toAdmin(sub, 'إيصال فاتورة صيانة للمراجعة', `العميل رفع إيصال فاتورة شهر ${inv.periodIndex} لعقد ${sub.referenceCode}.`);
    return this.getMine(userId, id);
  }

  /** The customer wants to renew. Montra arranges the new contract; this records the intent and alerts an admin. */
  async requestRenewal(userId: string, id: string) {
    const sub = await this.getMine(userId, id);
    if (sub.status === 'CANCELLED') throw new BadRequestException('A cancelled contract cannot be renewed');
    if (!sub.autoRenew) {
      await this.prisma.maintenanceSubscription.update({ where: { id }, data: { autoRenew: true } });
      await this.notifier.toAdmin(sub, 'طلب تجديد عقد صيانة', `العميل طلب تجديد عقد الصيانة ${sub.referenceCode}. تواصل معاه لترتيب العقد الجديد.`);
    }
    return this.getMine(userId, id);
  }
}
