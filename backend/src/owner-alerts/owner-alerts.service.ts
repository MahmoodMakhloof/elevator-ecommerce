import { Controller, Injectable, Logger, Module, Post, UseGuards } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CronLockService } from '../common/cron-lock.service';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';
import { absoluteLink, packMessages, readTelegramConfig, rememberSent, type OwnerEvent, type TelegramConfig } from './owner-alerts';

const STATE_KEY = 'ops.ownerTelegram';
/** Each poll re-reads this much before the cursor: rows committed late are still caught (keys dedupe). */
const LOOKBACK_MS = 3 * 60_000;
const PER_KIND = 40;

interface State { cursor: string; sent: string[] }

/**
 * Sends the business's important events to the owner on Telegram, once a minute:
 * every admin notice (receipts to confirm, disputes, delivery failures, reports…), new sign-ups,
 * part quote requests, store orders, technician/company requests, published tenders and cabin
 * requests for quotes, cabin orders, support tickets, partner applications and verification requests.
 *
 * Read-only on the business tables (polled by createdAt), so no feature has to change to be reported.
 * Off until TELEGRAM_BOT_TOKEN + TELEGRAM_OWNER_CHAT_ID are in the server env. The first run only says
 * «connected» and starts from now (no flood of history). Never logs the token.
 */
@Injectable()
export class OwnerAlertsService {
  private readonly logger = new Logger(OwnerAlertsService.name);
  private readonly adminBase = (process.env.ADMIN_PUBLIC_URL || 'https://admin.montralift.com').trim();

  constructor(private readonly prisma: PrismaService, private readonly cronLock: CronLockService) {}

  /** Test seam. */
  protected fetchImpl: typeof fetch = (input, init) => fetch(input, init);

  @Cron('*/1 * * * *', { name: 'owner-telegram' })
  async tick() {
    const cfg = readTelegramConfig();
    if (!cfg) return;
    await this.cronLock.withLock('owner-telegram', 55_000, () => this.run(cfg));
  }

  async run(cfg: TelegramConfig, now = new Date()) {
    const state = await this.readState();
    if (!state) {
      await this.send(cfg, '✅ <b>مونترا متصلة بتليجرام</b>\nهتوصلك هنا الأحداث المهمة أول بأول.');
      await this.writeState({ cursor: now.toISOString(), sent: [] });
      return { sent: 0, first: true };
    }
    const since = new Date(new Date(state.cursor).getTime() - LOOKBACK_MS);
    const events = (await this.collect(since, now)).filter((e) => !state.sent.includes(e.key));
    if (events.length) {
      for (const text of packMessages(events)) await this.send(cfg, text);
    }
    await this.writeState({ cursor: now.toISOString(), sent: rememberSent(state.sent, events.map((e) => e.key)) });
    return { sent: events.length, first: false };
  }

  /** «جرّب الإشعار» from the admin: one message now. */
  async test() {
    const cfg = readTelegramConfig();
    if (!cfg) return { ok: false, reason: 'NOT_CONFIGURED' as const };
    await this.send(cfg, '🔔 <b>تجربة إشعار من مونترا</b>\nلو وصلتك الرسالة دي يبقى الربط شغال.');
    return { ok: true };
  }

  private async send(cfg: TelegramConfig, text: string) {
    for (const chatId of cfg.chatIds) {
      const res = await this.fetchImpl(`https://api.telegram.org/bot${cfg.token}/sendMessage`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true }),
      }).catch(() => null);
      // The URL holds the token: log only the status.
      if (!res || !res.ok) this.logger.warn(`Telegram send failed (${res ? `HTTP ${res.status}` : 'network'})`);
    }
  }

  private async readState(): Promise<State | null> {
    const row = await this.prisma.systemSetting.findUnique({ where: { key: STATE_KEY } });
    if (!row) return null;
    try {
      const v = JSON.parse(row.value);
      return typeof v?.cursor === 'string' ? { cursor: v.cursor, sent: Array.isArray(v.sent) ? v.sent.map(String) : [] } : null;
    } catch {
      return null;
    }
  }

  private async writeState(s: State) {
    const value = JSON.stringify(s);
    await this.prisma.systemSetting.upsert({
      where: { key: STATE_KEY },
      create: { key: STATE_KEY, value, category: 'ops', label: 'Owner Telegram alerts (internal cursor)' },
      update: { value },
    });
  }

  private async collect(since: Date, until: Date): Promise<OwnerEvent[]> {
    const win = { gt: since, lte: until };
    const take = PER_KIND;
    const p = this.prisma as any;
    const money = (v: unknown, cur: string) => `${Number(v ?? 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${cur}`;
    const [notices, users, parts, orders, jobs, tenders, cabins, tickets, partners, verifs] = await Promise.all([
      p.notification.findMany({ where: { userId: null, traderId: null, createdAt: win }, select: { id: true, title: true, message: true, link: true, createdAt: true }, orderBy: { createdAt: 'asc' }, take }),
      p.user.findMany({ where: { createdAt: win, role: { not: 'ADMIN' } }, select: { id: true, name: true, role: true, countryCode: true, createdAt: true }, orderBy: { createdAt: 'asc' }, take }),
      p.partRequest.findMany({ where: { createdAt: win }, select: { id: true, title: true, countryCode: true, createdAt: true }, orderBy: { createdAt: 'asc' }, take }),
      p.order.findMany({ where: { createdAt: win }, select: { id: true, orderNumber: true, total: true, currency: true, createdAt: true }, orderBy: { createdAt: 'asc' }, take }),
      p.serviceJob.findMany({ where: { createdAt: win }, select: { id: true, title: true, countryCode: true, createdAt: true }, orderBy: { createdAt: 'asc' }, take }),
      p.tender.findMany({ where: { publishedAt: win }, select: { id: true, title: true, countryCode: true, publishedAt: true }, orderBy: { publishedAt: 'asc' }, take }),
      p.cabinOrder.findMany({ where: { createdAt: win }, select: { id: true, orderNumber: true, total: true, currency: true, createdAt: true }, orderBy: { createdAt: 'asc' }, take }),
      p.supportTicket.findMany({ where: { createdAt: win }, select: { id: true, title: true, createdAt: true }, orderBy: { createdAt: 'asc' }, take }),
      p.partnerApplication.findMany({ where: { createdAt: win }, select: { id: true, kind: true, companyName: true, countryCode: true, createdAt: true }, orderBy: { createdAt: 'asc' }, take }),
      p.customerVerification.findMany({ where: { createdAt: win }, select: { id: true, companyName: true, countryCode: true, createdAt: true }, orderBy: { createdAt: 'asc' }, take }),
    ]);
    const roleAr: Record<string, string> = { CUSTOMER: 'عميل', TRADER: 'تاجر', CABIN_MANUFACTURER: 'مصنع كبائن', FINANCE: 'مالية' };
    const A = (path: string) => absoluteLink(path, this.adminBase);
    return [
      ...notices.map((r: any) => ({ key: `N:${r.id}`, kind: 'ADMIN_NOTICE' as const, at: r.createdAt, title: r.title, detail: r.message, link: absoluteLink(r.link, this.adminBase) })),
      ...users.map((r: any) => ({ key: `U:${r.id}`, kind: 'SIGNUP' as const, at: r.createdAt, title: `تسجيل جديد: ${roleAr[r.role] ?? r.role}`, detail: [r.name, r.countryCode].filter(Boolean).join(' · '), link: A(`/dashboard/users/${r.id}`) })),
      ...parts.map((r: any) => ({ key: `P:${r.id}`, kind: 'PART_REQUEST' as const, at: r.createdAt, title: 'طلب عرض سعر قطعة', detail: `${r.title} · ${r.countryCode}`, link: A(`/dashboard/part-requests/${r.id}`) })),
      ...orders.map((r: any) => ({ key: `O:${r.id}`, kind: 'ORDER' as const, at: r.createdAt, title: `طلب شراء جديد ${r.orderNumber}`, detail: money(r.total, r.currency), link: A(`/dashboard/orders/${r.id}`) })),
      ...jobs.map((r: any) => ({ key: `J:${r.id}`, kind: 'SERVICE_JOB' as const, at: r.createdAt, title: 'طلب فني أو شركة', detail: `${r.title} · ${r.countryCode}`, link: A('/dashboard/providers/jobs') })),
      ...tenders.map((r: any) => ({ key: `T:${r.id}`, kind: 'TENDER' as const, at: r.publishedAt, title: 'مناقصة اتنشرت', detail: `${r.title} · ${r.countryCode}`, link: A(`/dashboard/tenders/${r.id}`) })),
      ...cabins.map((r: any) => ({ key: `C:${r.id}`, kind: 'CABIN_ORDER' as const, at: r.createdAt, title: `طلب كابينة ${r.orderNumber}`, detail: money(r.total, r.currency), link: A(`/dashboard/cabin-orders/${r.id}`) })),
      ...tickets.map((r: any) => ({ key: `S:${r.id}`, kind: 'SUPPORT' as const, at: r.createdAt, title: 'تذكرة دعم جديدة', detail: r.title, link: A(`/dashboard/support/${r.id}`) })),
      ...partners.map((r: any) => ({ key: `A:${r.id}`, kind: 'PARTNER_APPLICATION' as const, at: r.createdAt, title: r.kind === 'CABIN_FACTORY' ? 'طلب انضمام مصنع كبائن' : 'طلب انضمام تاجر', detail: [r.companyName, r.countryCode].filter(Boolean).join(' · '), link: A('/dashboard/partner-applications') })),
      ...verifs.map((r: any) => ({ key: `V:${r.id}`, kind: 'VERIFICATION' as const, at: r.createdAt, title: 'طلب توثيق جديد', detail: [r.companyName, r.countryCode].filter(Boolean).join(' · '), link: A('/dashboard/verifications') })),
    ];
  }
}

@ApiTags('admin/ops')
@Controller('admin/ops/telegram')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class AdminOwnerAlertsController {
  constructor(private readonly alerts: OwnerAlertsService) {}

  @Post('test')
  @ApiOperation({ summary: 'Send one test message to the owner on Telegram' })
  test() {
    return this.alerts.test();
  }
}

@Module({
  imports: [PrismaModule],
  controllers: [AdminOwnerAlertsController],
  providers: [OwnerAlertsService],
})
export class OwnerAlertsModule {}
