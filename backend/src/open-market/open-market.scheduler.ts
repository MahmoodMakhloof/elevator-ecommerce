import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { IntegrationOutboxService } from '../integration/integration-outbox.service';
import { notifyMarket } from './market-notify';
import { groupByBatch } from './market-batch';
import { VISIBLE_REQUEST, notMutedTrader } from './open-market-admin.filters';
import { Interval } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { CronLockService } from '../common/cron-lock.service';
import { NotificationsService } from '../notifications/notifications.service';
import { WhatsAppProvider } from '../whatsapp/providers/whatsapp.provider';
import { WHATSAPP_ENV, WhatsAppEnv } from '../whatsapp/whatsapp.env';
import { PushService } from './push.service';
import { GeoService } from '../geo/geo.service';
import { placeLabel } from './open-market.service';
import { t, whatsappLang } from '../i18n/i18n';
import { batchHeadline, requestHeadline, traderHeadline } from './market-text';
import { readMarketSettings } from './market-settings';
import { rescueDue } from './market-match';
import { OpenMarketDispatcher } from './open-market.dispatcher';
import { nextWidenStep, widenDue, widenLimit } from './market-widen';
import { daysLeft, expiryNoticeWindow } from './market-founding';
import { notificationI18n } from '../notifications/notification-i18n';
import { chatIdFor } from './open-market.util';
import { marketTimings } from './market-phase';
import { getQuietWindow, isQuietHours } from '../common/quiet-hours';
import { templateName } from '../whatsapp/business-templates';
import { issueTraderLink } from './trader-link';

const PLACE = {
  city: true,
  region: { select: { nameAr: true, nameEn: true } },
  country: { select: { nameAr: true, nameEn: true, timezone: true } },
} as const;

/** Approved utility templates (see backend/.env.example). */
export const TEMPLATES = {
  partRequest: 'montra_part_request',
  offersReceived: 'montra_offers_received',
  rateTrader: 'montra_rate_trader',
  /** «اشتريت؟» for app-less customers, every ended request ({{1}} request title; button: request id). */
  dealCheck: 'montra_deal_check',
} as const;

const TICK_MS = 60_000;
const BATCH = 50;

/**
 * Background work of the open market, once a minute:
 *  1. WhatsApp fallback for traders who did not open a pushed request (or have no app);
 *  2. one push reminder for traders who opened a request but did nothing;
 *  3. batched WhatsApp "you got N offers" for customers without the app;
 *  4. expiry of requests and offers, and "expired without offers — repost?" to the customer;
 *  5. "rate the trader" a few days after a contact was revealed;
 *  6. auto-widening of requests that stay without enough offers (same country);
 *  7. an admin alert for requests still without offers.
 * Each step is idempotent (timestamps on the rows), so a crash only delays it.
 */
@Injectable()
export class OpenMarketScheduler {
  private readonly logger = new Logger(OpenMarketScheduler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cronLock: CronLockService,
    private readonly notifications: NotificationsService,
    private readonly push: PushService,
    private readonly whatsapp: WhatsAppProvider,
    @Inject(WHATSAPP_ENV) private readonly env: WhatsAppEnv,
    private readonly geo: GeoService,
    private readonly dispatcher: OpenMarketDispatcher,
    // Optional: unit tests build the scheduler by hand.
    @Optional() private readonly outbox?: IntegrationOutboxService,
  ) {}

  /**
   * Countries where it is night now. Rows of those countries are left out of
   * the WhatsApp queries: skipping them after a `take` let one night-time
   * country fill every batch and starve the others until morning.
   */
  private async quietCountries(now: Date): Promise<string[]> {
    const [all, window] = await Promise.all([this.geo.countries(true), getQuietWindow(this.prisma)]);
    return all.filter((c) => isQuietHours(c.timezone, now, window)).map((c) => c.code);
  }

  @Interval('open-market', TICK_MS)
  async tick(): Promise<void> {
    await this.cronLock.withLock('open-market', 5 * 60_000, () => this.runOnce());
  }

  async runOnce(now = new Date()): Promise<void> {
    const steps: Array<[string, () => Promise<unknown>]> = [
      ['expire', () => this.expire(now)],
      ['expiry-notice', () => this.expiryNotice(now)],
      ['plan-expiry-notice', () => this.planExpiryNotice(now)],
      ['trader-whatsapp', () => this.traderWhatsAppFallback(now)],
      ['trader-reminder', () => this.traderReminder(now)],
      ['customer-whatsapp', () => this.customerWhatsApp(now)],
      ['review-requests', () => this.reviewRequests(now)],
      ['trader-deal-ask', () => this.traderDealAsk(now)],
      ['widen', () => this.widen(now)],
      ['stale-alert', () => this.staleAlert(now)],
    ];
    for (const [name, step] of steps) {
      try {
        await step();
      } catch (err) {
        this.logger.error(`open-market ${name} failed: ${(err as Error).message}`);
      }
    }
  }

  private async template(
    chatId: string | null,
    name: string,
    params: string[],
    buttonParam: string | undefined,
    locale: string | null | undefined,
  ): Promise<boolean> {
    if (!this.env.enabled || !chatId) return false;
    try {
      await this.whatsapp.sendTemplate(chatId, { name, params, buttonParam, lang: whatsappLang(locale) });
      return true;
    } catch (err) {
      this.logger.warn(`WhatsApp template ${name} failed: ${(err as Error).message}`);
      return false;
    }
  }

  async expire(now: Date) {
    await this.expireRequests(now);
    const stale = await this.prisma.partOffer.findMany({
      where: { status: 'ACTIVE', validUntil: { lte: now } },
      select: { id: true, requestId: true },
      take: 500,
    });
    if (!stale.length) return;
    await this.prisma.partOffer.updateMany({
      where: { id: { in: stale.map((o) => o.id) }, status: 'ACTIVE' },
      data: { status: 'EXPIRED' },
    });
    // offersCount tracks active offers.
    for (const requestId of new Set(stale.map((o) => o.requestId))) {
      const active = await this.prisma.partOffer.count({ where: { requestId, status: 'ACTIVE' } });
      const r = await this.prisma.partRequest.findUnique({ where: { id: requestId }, select: { offersNotified: true } });
      await this.prisma.partRequest.update({
        where: { id: requestId },
        // Keep "announced" ≤ active, so the next new offer is announced again.
        data: { offersCount: active, offersNotified: Math.min(r?.offersNotified ?? 0, active) },
      });
    }
  }

  /**
   * Open requests past `expiresAt` become EXPIRED and unpublished drafts CANCELLED. For requests an
   * integration client opened, `rfq.closed` is queued in the same transaction as the status change.
   */
  private async expireRequests(now: Date) {
    const ending = await this.prisma.partRequest.findMany({
      where: { status: { in: ['OPEN', 'DRAFT'] }, expiresAt: { lte: now } },
      select: { id: true, status: true, integrationOrigin: { select: { id: true } } },
      take: 500,
    });
    for (const group of [
      { from: 'OPEN' as const, to: 'EXPIRED' as const, reason: 'EXPIRED' },
      { from: 'DRAFT' as const, to: 'CANCELLED' as const, reason: 'DRAFT_EXPIRED' },
    ]) {
      const rows = ending.filter((r) => r.status === group.from);
      if (!rows.length) continue;
      await this.prisma.$transaction(async (tx) => {
        const res = await tx.partRequest.updateMany({
          where: { id: { in: rows.map((r) => r.id) }, status: group.from, expiresAt: { lte: now } },
          data: { status: group.to, closedAt: now },
        });
        if (res.count === 0) return;
        for (const r of rows.filter((x) => x.integrationOrigin)) {
          const offersCount = await tx.partOffer.count({ where: { requestId: r.id, status: 'ACTIVE' } });
          await this.outbox?.enqueueForRequest(tx, r.id, 'rfq.closed', { requestId: r.id, status: group.to, reason: group.reason, offersCount }, now);
        }
      });
    }
  }

  /**
   * A request that expired without a single offer: tell the customer (in-app +
   * push) and offer a one-tap repost. No WhatsApp: there is no approved
   * template for it yet (see docs/OPEN_MARKET.md).
   */
  async expiryNotice(now: Date) {
    const due = await this.prisma.partRequest.findMany({
      where: { status: 'EXPIRED', expiryNoticeAt: null, offers: { none: {} } },
      take: BATCH,
      orderBy: { expiresAt: 'asc' },
      select: { id: true, reference: true, title: true, lineCount: true, userId: true, batchId: true, user: { select: { locale: true } } },
    });
    // Quote cart: the items of one batch that expired together get ONE notice (their batch page).
    const groups = groupByBatch(due, (r) => r.batchId);
    for (const group of groups) {
      if (group.length < 2) continue;
      const r = group[0];
      const texts = (locale: string) => ({
        title: t(locale, 'market.expired.title'),
        body: t(locale, 'market.expired.body', { title: batchHeadline(r.title, group.length, locale) }),
      });
      const inApp = texts(r.user?.locale ?? 'ar');
      await this.notifications
        .create({
          userId: r.userId,
          type: 'PART_OFFER_RECEIVED',
          title: inApp.title,
          message: inApp.body,
          link: `/market/batches/${r.batchId}`,
          metadata: { partRequestId: r.id, reference: r.reference, batchId: r.batchId, count: group.length, requestIds: group.map((x) => x.id), kind: 'REQUEST_EXPIRED', action: 'repost' },
        })
        .catch(() => undefined);
      await this.push.sendToUsers([r.userId], (locale) => ({
        ...texts(locale),
        data: { screen: 'request', id: r.id, action: 'repost' },
      }));
      await this.prisma.partRequest.updateMany({ where: { id: { in: group.map((x) => x.id) } }, data: { expiryNoticeAt: now } });
    }
    for (const r of groups.filter((g) => g.length === 1).map((g) => g[0])) {
      const texts = (locale: string) => ({
        title: t(locale, 'market.expired.title'),
        body: t(locale, 'market.expired.body', { title: requestHeadline(r.title, r.lineCount, locale) }),
      });
      const inApp = texts(r.user?.locale ?? 'ar');
      await this.notifications
        .create({
          userId: r.userId,
          // No dedicated type (enum change avoided); `metadata.kind` tells them apart.
          type: 'PART_OFFER_RECEIVED',
          title: inApp.title,
          message: inApp.body,
          link: `/market/requests/${r.id}`,
          metadata: { partRequestId: r.id, reference: r.reference, kind: 'REQUEST_EXPIRED', action: 'repost' },
        })
        .catch(() => undefined);
      await this.push.sendToUsers([r.userId], (locale) => ({
        ...texts(locale),
        data: { screen: 'request', id: r.id, action: 'repost' },
      }));
      await this.prisma.partRequest.update({ where: { id: r.id }, data: { expiryNoticeAt: now } });
    }
  }

  async traderWhatsAppFallback(now: Date) {
    const timings = marketTimings(await readMarketSettings(this.prisma));
    const quiet = await this.quietCountries(now);
    const due = await this.prisma.partRequestDispatch.findMany({
      where: {
        seenAt: null,
        whatsappAt: null,
        declinedAt: null,
        // Rows still queued for the dispatcher have not had their push yet.
        notifyPending: false,
        request: { status: 'OPEN', expiresAt: { gt: now }, ...VISIBLE_REQUEST },
        trader: { ...notMutedTrader(now), ...(quiet.length ? { countryCode: { notIn: quiet } } : {}) },
        // No app: right away. App: after the push had its chance.
        OR: [{ pushSentAt: null }, { createdAt: { lte: new Date(now.getTime() - timings.whatsappFallbackMs) } }],
      },
      take: BATCH,
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        request: { select: { id: true, title: true, lineCount: true, ...PLACE } },
        trader: {
          select: {
            whatsappPhone: true,
            phone: true,
            countryRef: { select: { timezone: true } },
            user: { select: { loginPhone: true, phone: true, locale: true } },
          },
        },
      },
    });
    const quietWindow = await getQuietWindow(this.prisma);
    const linkTtlMs = (await readMarketSettings(this.prisma)).traderLinkTtlHours * 3_600_000;
    for (const d of due) {
      const tr = d.trader;
      // Night where the trader is: leave it for the morning (not stamped, retried next tick).
      if (isQuietHours(tr.countryRef?.timezone, now, quietWindow)) continue;
      const locale = tr.user?.locale ?? 'ar';
      // Signed reply link (no login) once the owner has approved the link template; otherwise the
      // original template with the request id (the logged-in page) keeps working.
      const linkTemplate = templateName('partRequestLink');
      await this.template(
        chatIdFor(tr.whatsappPhone, tr.user?.loginPhone, tr.phone, tr.user?.phone),
        linkTemplate ?? TEMPLATES.partRequest,
        [traderHeadline(d.request.title, d.request.lineCount, locale), placeLabel(d.request, locale)],
        linkTemplate ? issueTraderLink(d.id, linkTtlMs, now.getTime()) : d.request.id,
        locale,
      );
      // Stamped even when there is no number: one attempt per dispatch.
      await this.prisma.partRequestDispatch.update({ where: { id: d.id }, data: { whatsappAt: now } });
    }
  }

  async traderReminder(now: Date) {
    const timings = marketTimings(await readMarketSettings(this.prisma));
    const due = await this.prisma.partRequestDispatch.findMany({
      where: {
        seenAt: { lte: new Date(now.getTime() - timings.traderReminderMs) },
        remindedAt: null,
        declinedAt: null,
        request: { status: 'OPEN', expiresAt: { gt: now }, ...VISIBLE_REQUEST },
        trader: notMutedTrader(now),
      },
      take: BATCH,
      select: {
        id: true,
        traderId: true,
        trader: { select: { userId: true } },
        request: { select: { id: true, title: true, lineCount: true, offers: { select: { traderId: true } } } },
      },
    });
    for (const d of due) {
      const offered = d.request.offers.some((o) => o.traderId === d.traderId);
      if (!offered) {
        await this.push.sendToUsers([d.trader.userId], (locale) => ({
          title: t(locale, 'market.traderReminder.title'),
          body: traderHeadline(d.request.title, d.request.lineCount, locale),
          data: { screen: 'trader-request', id: d.request.id },
        }));
      }
      await this.prisma.partRequestDispatch.update({ where: { id: d.id }, data: { remindedAt: now } });
    }
  }

  /** Customers who were not reached by push hear about new offers on WhatsApp, batched. */
  async customerWhatsApp(now: Date) {
    const timings = marketTimings(await readMarketSettings(this.prisma));
    const quiet = await this.quietCountries(now);
    const candidates = await this.prisma.partRequest.findMany({
      where: {
        status: 'OPEN',
        // Only requests with offers not yet announced. Filtering this in code
        // after the `take` let already-announced requests (re-eligible every
        // 30 minutes) fill the batch and starve the ones with new offers.
        offersCount: { gt: this.prisma.partRequest.fields.offersNotified },
        ...(quiet.length ? { countryCode: { notIn: quiet } } : {}),
        OR: [{ lastCustomerNoticeAt: null }, { lastCustomerNoticeAt: { lte: new Date(now.getTime() - timings.customerWhatsappBatchMs) } }],
      },
      take: BATCH * 4,
      orderBy: { updatedAt: 'asc' },
      select: {
        id: true,
        title: true,
        lineCount: true,
        offersCount: true,
        offersNotified: true,
        country: { select: { timezone: true } },
        user: { select: { loginPhone: true, phone: true, locale: true } },
      },
    });
    let sent = 0;
    const quietWindow = await getQuietWindow(this.prisma);
    for (const r of candidates) {
      if (sent >= BATCH) break;
      if (r.offersCount <= r.offersNotified) continue;
      if (isQuietHours(r.country.timezone, now, quietWindow)) continue;
      sent++;
      await this.template(
        chatIdFor(r.user.loginPhone, r.user.phone),
        TEMPLATES.offersReceived,
        [String(r.offersCount), requestHeadline(r.title, r.lineCount, r.user.locale ?? 'ar')],
        r.id,
        r.user.locale,
      );
      await this.prisma.partRequest.update({
        where: { id: r.id },
        data: { offersNotified: r.offersCount, lastCustomerNoticeAt: now },
      });
    }
  }

  /**
   * «هل تمت الصفقة؟» for the trader, once per offer, 48 h after the first
   * contact reveal (in-app + push through the central mirror). The answer
   * (POST /trader/market/offers/:offerId/deal) is stored on the reveal row,
   * beside the customer's own answer.
   */
  async traderDealAsk(now: Date) {
    const timings = marketTimings(await readMarketSettings(this.prisma));
    const due = await this.prisma.partOfferContactReveal.findMany({
      where: { traderAskedAt: null, traderReportedAt: null, createdAt: { lte: new Date(now.getTime() - timings.traderDealAskMs) } },
      orderBy: { createdAt: 'asc' },
      take: BATCH,
      select: { id: true, offerId: true, offer: { select: { traderId: true, requestId: true, request: { select: { title: true, lineCount: true } } } } },
    });
    for (const r of due) {
      const claimed = await this.prisma.partOfferContactReveal.updateMany({ where: { id: r.id, traderAskedAt: null }, data: { traderAskedAt: now } });
      if (claimed.count !== 1) continue;
      // One question per offer even when several reveals exist for it.
      const earlier = await this.prisma.partOfferContactReveal.count({ where: { offerId: r.offerId, id: { not: r.id }, traderAskedAt: { not: null } } });
      if (earlier > 0) continue;
      await notifyMarket(
        this.prisma,
        { traderId: r.offer.traderId },
        'market.traderDeal',
        { title: requestHeadline(r.offer.request.title, r.offer.request.lineCount, 'ar') },
        `/dashboard/market/${r.offer.requestId}`,
        { partRequestId: r.offer.requestId, offerId: r.offerId, action: 'trader-deal', audience: 'work' },
      );
    }
    return due.length;
  }

  async reviewRequests(now: Date) {
    const timings = marketTimings(await readMarketSettings(this.prisma));
    const quiet = await this.quietCountries(now);
    const due = await this.prisma.partOfferContactReveal.findMany({
      where: {
        reviewRequestedAt: null,
        createdAt: { lte: new Date(now.getTime() - timings.reviewRequestDelayMs) },
        ...(quiet.length ? { offer: { request: { countryCode: { notIn: quiet } } } } : {}),
      },
      orderBy: { createdAt: 'asc' },
      take: BATCH,
      select: {
        id: true,
        userId: true,
        offerId: true,
        user: { select: { loginPhone: true, phone: true, locale: true } },
        offer: {
          select: {
            requestId: true,
            reviews: { select: { userId: true } },
            trader: { select: { companyName: true } },
            request: { select: { country: { select: { timezone: true } } } },
          },
        },
      },
    });
    const quietWindow = await getQuietWindow(this.prisma);
    for (const r of due) {
      const alreadyRated = r.offer.reviews.some((v) => v.userId === r.userId);
      // A "rate the trader" message is never urgent: wait for daytime.
      if (!alreadyRated && isQuietHours(r.offer.request.country.timezone, now, quietWindow)) continue;
      if (!alreadyRated) {
        const name = r.offer.trader.companyName;
        const pushed = await this.push.sendToUsers([r.userId], (locale) => ({
          title: t(locale, 'market.rate.title', { name }),
          body: t(locale, 'market.rate.body'),
          data: { screen: 'rate-offer', id: r.offerId, requestId: r.offer.requestId },
        }));
        if (!pushed.has(r.userId)) {
          await this.template(chatIdFor(r.user.loginPhone, r.user.phone), TEMPLATES.rateTrader, [name], r.offerId, r.user.locale);
        }
      }
      await this.prisma.partOfferContactReveal.update({ where: { id: r.id }, data: { reviewRequestedAt: now } });
    }
  }

  /**
   * "Your plan ends in N days" (market.planExpiryNoticeDays; 0 = off): one notice
   * per period to traders whose paid/free period ends soon. EXEMPT plans never
   * end. expiryNoticeFor remembers the period noticed, so a renewal re-arms it.
   */
  async planExpiryNotice(now: Date) {
    const settings = await readMarketSettings(this.prisma);
    if (!(settings.planExpiryNoticeDays > 0)) return;
    const { from, to } = expiryNoticeWindow(now, settings.planExpiryNoticeDays);
    const plans = await this.prisma.marketTraderPlan.findMany({
      where: { tier: 'SUBSCRIBED', subscribedUntil: { gt: from, lte: to }, expiryNoticeFor: null },
      orderBy: { subscribedUntil: 'asc' },
      take: BATCH,
      select: { traderId: true, subscribedUntil: true },
    });
    for (const p of plans) {
      const until = p.subscribedUntil as Date;
      // Claim first (atomic): a second worker finds nothing to notify.
      const { count } = await this.prisma.marketTraderPlan.updateMany({
        where: { traderId: p.traderId, expiryNoticeFor: null, subscribedUntil: until },
        data: { expiryNoticeFor: until },
      });
      if (count !== 1) continue;
      await notifyMarket(
        this.prisma,
        { traderId: p.traderId },
        'market.plan.expiring',
        { days: String(daysLeft(until, now)), date: until.toISOString().slice(0, 10) },
        '/dashboard/market/plan',
        { planEndsAt: until.toISOString() },
      ).catch((err) => this.logger.warn(`Plan expiry notice failed: ${(err as Error).message}`));
    }
  }

  /**
   * Auto-widening (market.widen* settings): an open request that has stayed
   * `widenAfterMinutes` with fewer than `widenMinOffers` active offers goes to
   * more traders of its own country (OpenMarketDispatcher.widenRequest), at
   * most `widenMaxSteps` times, and the admin is told. A step that finds nobody
   * moves straight on to the next one. Skipped for countries at night.
   */
  async widen(now: Date) {
    const settings = await readMarketSettings(this.prisma);
    if (!settings.widenEnabled) return;
    const quiet = await this.quietCountries(now);
    const candidates = await this.prisma.partRequest.findMany({
      where: {
        status: 'OPEN',
        hiddenAt: null,
        expiresAt: { gt: now },
        offersCount: { lt: settings.widenMinOffers },
        // Founding-priority window still open: widening waits for the release.
        priorityReleaseAt: null,
        widenSteps: { lt: settings.widenMaxSteps },
        createdAt: { lte: new Date(now.getTime() - settings.widenAfterMinutes * 60_000) },
        ...(quiet.length ? { countryCode: { notIn: quiet } } : {}),
      },
      orderBy: { createdAt: 'asc' },
      take: BATCH,
      select: {
        id: true, userId: true, categoryId: true, countryCode: true, reference: true, title: true, lineCount: true,
        status: true, hiddenAt: true, expiresAt: true, offersCount: true, widenSteps: true, widenedAt: true, createdAt: true,
      },
    });
    for (const r of candidates) {
      if (!widenDue(r, settings, now)) continue;
      let steps = r.widenSteps;
      let added = 0;
      do {
        steps += 1;
        added = await this.dispatcher.widenRequest(r, nextWidenStep({ widenSteps: steps - 1 }), widenLimit(settings), now);
      } while (added === 0 && steps < settings.widenMaxSteps);
      // Counted only when the row still matches (an offer or a close may have landed meanwhile).
      await this.prisma.partRequest.updateMany({
        where: { id: r.id, status: 'OPEN', widenSteps: r.widenSteps },
        data: { widenSteps: steps, widenedAt: now },
      });
      if (!added) continue;
      await this.notifications
        .create({
          type: 'SYSTEM_ALERT',
          title: t('ar', 'market.widen.title'),
          message: t('ar', 'market.widen.body', { reference: r.reference, title: requestHeadline(r.title, r.lineCount, 'ar'), count: added }),
          link: `/dashboard/part-requests/${r.id}`,
          metadata: { partRequestId: r.id, kind: 'MARKET_WIDEN', step: steps, added },
        })
        .catch(() => undefined);
    }
  }

  /**
   * No-response rescue: an open request still without offers after
   * `market.rescueHours` (default 6) awake hours in its country
   * (market-match.rescueDue) → an admin alert whose link opens the invite
   * dialog («دعوة تجار» in one click), and the customer is told to look at the
   * alternatives on the request page (store items, used listings). Once per
   * request (staleAlertedAt / rescueAt).
   */
  async staleAlert(now: Date) {
    const settings = await readMarketSettings(this.prisma);
    const timings = marketTimings(settings);
    const quiet = await this.quietCountries(now);
    const candidates = await this.prisma.partRequest.findMany({
      where: {
        status: 'OPEN',
        offersCount: 0,
        staleAlertedAt: null,
        hiddenAt: null,
        expiresAt: { gt: now },
        // The customer notice is a push: night-time countries wait for the morning.
        ...(quiet.length ? { countryCode: { notIn: quiet } } : {}),
        createdAt: { lte: new Date(now.getTime() - Math.max(timings.staleAlertMs, settings.rescueHours * 3_600_000)) },
      },
      orderBy: { createdAt: 'asc' },
      take: BATCH,
      select: {
        id: true,
        userId: true,
        reference: true,
        title: true,
        lineCount: true,
        status: true,
        offersCount: true,
        hiddenAt: true,
        expiresAt: true,
        createdAt: true,
        staleAlertedAt: true,
        country: { select: { timezone: true } },
        _count: { select: { dispatches: true } },
      },
    });
    const quietWindow = await getQuietWindow(this.prisma);
    for (const r of candidates) {
      if (!rescueDue(r, r.country.timezone, settings.rescueHours, now, quietWindow)) continue;
      await this.notifications
        .create({
          type: 'SYSTEM_ALERT',
          title: t('ar', 'market.stale.title'),
          message: t('ar', 'market.stale.body', { reference: r.reference, title: requestHeadline(r.title, r.lineCount, 'ar'), count: r._count.dispatches }),
          // ?invite=1 opens the invite dialog on the admin request page.
          link: `/dashboard/part-requests/${r.id}?invite=1`,
          metadata: { partRequestId: r.id, kind: 'MARKET_RESCUE', action: 'invite' },
        })
        .catch(() => undefined);
      // The customer: «لم تصل عروض بعد — شوف البدائل» (in-app, mirrored as a push to the request screen).
      const params = { title: requestHeadline(r.title, r.lineCount, 'ar') };
      await this.notifications
        .create({
          userId: r.userId,
          // SYSTEM_ALERT is mirrored as a push (PART_OFFER_RECEIVED is self-pushed); metadata.partRequestId → "request".
          type: 'SYSTEM_ALERT',
          title: t('ar', 'market.rescue.title'),
          message: t('ar', 'market.rescue.body', params),
          link: `/market/requests/${r.id}#alternatives`,
          metadata: { partRequestId: r.id, reference: r.reference, kind: 'REQUEST_RESCUE', ...notificationI18n('market.rescue.title', 'market.rescue.body', params) } as any,
        })
        .catch(() => undefined);
      await this.prisma.partRequest.update({ where: { id: r.id }, data: { staleAlertedAt: now, rescueAt: now } });
    }
  }
}
