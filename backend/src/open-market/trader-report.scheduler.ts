import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { CronLockService } from '../common/cron-lock.service';
import { GeoService } from '../geo/geo.service';
import { MailService } from '../common/mail/mail.service';
import { WHATSAPP_ENV, WhatsAppEnv } from '../whatsapp/whatsapp.env';
import { templateName } from '../whatsapp/business-templates';
import { getQuietWindow, isQuietHours } from '../common/quiet-hours';
import { t } from '../i18n/i18n';
import { notifyMarket } from './market-notify';
import { TraderReportService } from './trader-report.service';
import { monthWindow, monthlySummaryDue, worthSending } from './trader-report';

const TICK_MS = 10 * 60_000;
/** Traders handled per country per tick; the rest follow on the next ticks. */
const BATCH = 100;

/** Plain-text-safe for the email body. */
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);

/**
 * Growth item 6: at the start of each month every active trader gets last
 * month's performance summary (growth.traderReport* settings): in-app + push,
 * plus the approved WhatsApp template (WA_TPL_TRADER_MONTHLY) when WhatsApp is
 * on, otherwise an email when the trader's account has one and SMTP is set.
 * Per country: from the configured local day/hour, never in quiet hours.
 * One TraderMonthlyReport row per trader and month is claimed BEFORE sending,
 * so a restart or a second worker never sends twice; low activity and opt-out
 * are recorded too, so they are not re-checked every tick.
 */
@Injectable()
export class TraderMonthlyReportScheduler {
  private readonly logger = new Logger(TraderMonthlyReportScheduler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cronLock: CronLockService,
    private readonly geo: GeoService,
    private readonly reports: TraderReportService,
    @Inject(WHATSAPP_ENV) private readonly env: WhatsAppEnv,
    @Optional() private readonly mail?: MailService,
  ) {}

  @Interval('trader-monthly-report', TICK_MS)
  async tick(): Promise<void> {
    await this.cronLock.withLock('trader-monthly-report', 9 * 60_000, () => this.runOnce());
  }

  async runOnce(now = new Date()): Promise<number> {
    const s = await this.reports.settings();
    const send = { enabled: s['growth.traderReportEnabled'] === 1, day: s['growth.traderReportDay'], hour: s['growth.traderReportHour'] };
    if (!send.enabled) return 0;
    const [countries, quiet] = await Promise.all([this.geo.countries(true), getQuietWindow(this.prisma)]);
    let handled = 0;
    for (const c of countries) {
      try {
        if (isQuietHours(c.timezone, now, quiet) || !monthlySummaryDue(c.timezone, now, send)) continue;
        handled += await this.country(c.code, c.timezone, now, s['growth.traderReportMinReceived']);
      } catch (err) {
        this.logger.error(`Monthly report for ${c.code} failed: ${(err as Error).message}`);
      }
    }
    return handled;
  }

  /** Last month's summary for the traders of one country that have none yet. */
  async country(countryCode: string, timezone: string, now: Date, minReceived: number): Promise<number> {
    const month = monthWindow(timezone, now, -1).key;
    const traders = await this.prisma.traderProfile.findMany({
      where: { countryCode, isActive: true, monthlyReports: { none: { month } } },
      orderBy: { id: 'asc' },
      take: BATCH,
      select: { id: true, monthlyReportOptOut: true, user: { select: { email: true, locale: true } } },
    });
    let handled = 0;
    for (const tr of traders) {
      try {
        if (await this.one(tr, month, now, minReceived)) handled += 1;
      } catch (err) {
        this.logger.warn(`Monthly report for trader ${tr.id} failed: ${(err as Error).message}`);
      }
    }
    return handled;
  }

  private async claim(traderId: string, month: string, status: string, received: number, replied: number, channels = ''): Promise<boolean> {
    try {
      await this.prisma.traderMonthlyReport.create({ data: { traderId, month, status, channels, received, replied } });
      return true;
    } catch (err: any) {
      if (err?.code === 'P2002') return false; // another worker has it
      throw err;
    }
  }

  private async one(
    tr: { id: string; monthlyReportOptOut: boolean; user: { email: string | null; locale: string | null } | null },
    month: string,
    now: Date,
    minReceived: number,
  ): Promise<boolean> {
    if (tr.monthlyReportOptOut) return this.claim(tr.id, month, 'SKIPPED_OPT_OUT', 0, 0);
    const r = await this.reports.report(tr.id, -1, now);
    if (!r) return false;
    if (r.month !== month) return false; // the clock crossed a month while running
    if (!worthSending(r, minReceived)) return this.claim(tr.id, month, 'SKIPPED_LOW', r.received, r.replied);

    const whatsapp = this.env.enabled && !!templateName('traderMonthly');
    const email = !whatsapp && !!tr.user?.email && !!this.mail?.isConfigured;
    const channels = whatsapp ? 'whatsapp' : email ? 'email' : '';
    if (!(await this.claim(tr.id, month, 'SENT', r.received, r.replied, channels))) return false;

    const minutes = r.responseMinutes == null ? '—' : String(r.responseMinutes);
    const rank = r.rank ? `${r.rank.rank}/${r.rank.of}` : '—';
    const params = {
      month,
      received: r.received,
      seen: r.seen,
      replied: r.replied,
      chosen: r.chosen,
      minutes,
      rank,
      missed: r.missedCount,
    };
    // In-app + push; the WhatsApp template follows from metadata.kind (business-templates.ts).
    await notifyMarket(this.prisma, { traderId: tr.id }, 'market.monthly.report', params, '/dashboard/market/report?period=previous', {
      monthlyReport: true,
      month,
    });
    if (email && tr.user?.email) {
      const lang = tr.user.locale === 'en' ? 'en' : 'ar';
      const subject = t(lang, 'market.monthly.report.title', params);
      const body = t(lang, 'market.monthly.report.body', params);
      await this.mail!.send({
        to: tr.user.email,
        subject,
        html: `<div dir="${lang === 'ar' ? 'rtl' : 'ltr'}" style="font-family:Tajawal,Arial,sans-serif;font-size:15px;line-height:1.7">${esc(body)}</div>`,
        text: body,
      });
    }
    return true;
  }
}
