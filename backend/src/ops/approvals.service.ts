import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { CronLockService } from '../common/cron-lock.service';
import { OPS_INBOX_SOURCES, OpsInboxService } from '../admin/ops-inbox.service';
import { t } from '../i18n/i18n';
import { PrismaService } from '../prisma/prisma.service';
import { readRegistryNumbers } from '../settings/settings-reader';
import { APPROVALS_KEYS, QUEUE_ITEM, cairoClock, digestDue, digestLines, isOverdue } from './approvals-rules';

const DIGEST_TICK_MS = 15 * 60_000;
const NUM_KEYS = [APPROVALS_KEYS.slaHours, APPROVALS_KEYS.digestHour, APPROVALS_KEYS.digestEnabled] as const;

/** Arabic queue names for the digest text (the admin page has its own labels, frontend-admin/lib/dashboard/needs-action.ts). */
const DIGEST_LABELS: Record<string, string> = {
  orderDeposits: 'إيصالات عربون الطلبات',
  cabinDeposits: 'إيصالات عربون الكبائن',
  commissionPayments: 'إيصالات مستحقات التجار',
  tenderPayments: 'إيصالات رسوم المناقصات',
  providerSubscriptions: 'إيصالات اشتراك الفنيين',
  serviceRequests: 'طلبات خدمة',
  walletTopups: 'إيصالات شحن المحفظة',
  marketSubscriptions: 'إيصالات اشتراك التجار',
  marketFeatured: 'إيصالات الظهور المميز للتجار',
  platformCharges: 'إيصالات فواتير مونترا',
  marketPayments: 'إيصالات مدفوعات السوق المُدار',
  jobPayments: 'إيصالات دفع الفنيين الفوريين',
  walletWithdrawals: 'طلبات سحب رصيد',
  walletAdjustments: 'قيود محفظة بانتظار موافقة',
  financialDispositions: 'قرارات مالية',
  referralReview: 'دعوات بانتظار المراجعة',
  dealRewards: 'مكافآت صفقات محجوزة',
  dealRewardDisputes: 'مكافآت صفقات اعترض عليها التاجر',
  supplierTasks: 'مهام «دوّر على مورّد»',
  pilotWaitlist: 'قائمة انتظار المناطق',
  customerVerifications: 'طلبات توثيق',
  partnerApplications: 'طلبات انضمام',
  marketReports: 'بلاغات السوق المفتوح',
  serviceReports: 'بلاغات الفنيين',
  usedReports: 'بلاغات المستعمل',
  usedListings: 'إعلانات مستعمل (قطع أمان)',
  pendingReview: 'مراجعة أسعار',
  itemRequests: 'طلبات إضافة أصناف',
  cabinEscalated: 'كبائن بإسناد يدوي',
  subOrdersNeedSourcing: 'طلبات فرعية بلا مورّد',
  subOrdersDeliveryFailed: 'توصيل متعثّر',
  cabinDisputes: 'نزاعات كبائن',
  contractVisitDisputes: 'نزاعات زيارات صيانة',
  returns: 'مرتجعات',
  supportTickets: 'تذاكر دعم',
};

/**
 * «طابور الموافقات» (docs/APPROVALS.md): the ops inbox counts plus a review
 * deadline, one owner per queue and a daily digest to admins. Money queues
 * stay manual; the only auto-rule (used listings hidden after reports) lives
 * in the used market and is off by default.
 */
@Injectable()
export class ApprovalsService {
  private readonly logger = new Logger(ApprovalsService.name);
  private readonly inbox: OpsInboxService;

  constructor(
    private readonly prisma: PrismaService,
    private readonly cronLock: CronLockService,
  ) {
    this.inbox = new OpsInboxService(prisma);
  }

  private async cfg() {
    const n = await readRegistryNumbers(this.prisma as any, NUM_KEYS);
    return { slaHours: n[APPROVALS_KEYS.slaHours], digestHour: n[APPROVALS_KEYS.digestHour], digestEnabled: n[APPROVALS_KEYS.digestEnabled] === 1 };
  }

  async overview(now = new Date()) {
    const [{ items, generatedAt }, cfg, owners, admins] = await Promise.all([
      this.inbox.getInbox(now),
      this.cfg(),
      this.prisma.approvalAssignment.findMany({ where: { itemId: QUEUE_ITEM }, select: { source: true, adminId: true } }),
      this.prisma.user.findMany({ where: { role: { in: ['ADMIN', 'FINANCE'] }, isActive: true }, select: { id: true, name: true, role: true }, orderBy: { name: 'asc' } }),
    ]);
    const ownerOf = new Map(owners.map((o) => [o.source, o.adminId]));
    return {
      generatedAt,
      slaHours: cfg.slaHours,
      admins,
      items: items.map((i) => ({ ...i, overdue: isOverdue(i.oldestAgeHours, cfg.slaHours), ownerId: ownerOf.get(i.key) ?? null })),
    };
  }

  /** One admin owns a queue (null = nobody). */
  async setOwner(source: string, adminId: string | null) {
    if (!OPS_INBOX_SOURCES.some((s) => s.key === source)) throw new BadRequestException('Unknown queue');
    if (!adminId) {
      await this.prisma.approvalAssignment.deleteMany({ where: { source, itemId: QUEUE_ITEM } });
      return { source, ownerId: null };
    }
    const admin = await this.prisma.user.findFirst({ where: { id: adminId, role: { in: ['ADMIN', 'FINANCE'] } }, select: { id: true } });
    if (!admin) throw new BadRequestException('Not an admin');
    await this.prisma.approvalAssignment.upsert({
      where: { source_itemId: { source, itemId: QUEUE_ITEM } },
      create: { source, itemId: QUEUE_ITEM, adminId },
      update: { adminId, assignedAt: new Date() },
    });
    return { source, ownerId: adminId };
  }

  @Interval('approvals-digest', DIGEST_TICK_MS)
  async digestTick(): Promise<void> {
    await this.cronLock
      .withLock('approvals-digest', DIGEST_TICK_MS, () => this.digest())
      .catch((err) => this.logger.warn(`Approvals digest failed: ${(err as Error).message}`));
  }

  /** One admin-inbox notification a day (link carries the Cairo date, so a second one is never created). */
  async digest(now = new Date()): Promise<boolean> {
    const cfg = await this.cfg();
    if (!cfg.digestEnabled) return false;
    const { day } = cairoClock(now);
    const link = `/dashboard/approvals?digest=${day}`;
    const already = await this.prisma.notification.findFirst({ where: { userId: null, link }, select: { id: true } });
    const { items } = await this.inbox.getInbox(now);
    const total = items.reduce((s, i) => s + i.count, 0);
    if (!digestDue(now, cfg.digestHour, !!already, total)) return false;
    const lines = digestLines(items.map((i) => ({ label: DIGEST_LABELS[i.key] ?? i.key, count: i.count, overdue: isOverdue(i.oldestAgeHours, cfg.slaHours) })));
    await this.prisma.notification.create({
      data: {
        type: 'SYSTEM_ALERT',
        title: t('ar', 'approvals.digest.title', { count: total }),
        message: t('ar', 'approvals.digest.body', { lines }),
        link,
        metadata: { kind: 'APPROVALS_DIGEST', day } as any,
      },
    });
    return true;
  }
}
