import { Injectable, Logger } from '@nestjs/common';
import { teamMemberUserIds } from '../business/team-recipients';
import { Interval } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CronLockService } from '../common/cron-lock.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PushService } from './push.service';
import { t, localizedName } from '../i18n/i18n';
import { notMutedTrader } from './open-market-admin.filters';
import { marketLimits } from './market-policy';
import { traderHeadline } from './market-text';
import { groupByBatch } from './market-batch';
import { widenCategoryFilter } from './market-widen';
import { MatchedTrader, planPriority, shouldReleaseNow } from './market-founding';
import { readMarketSettings } from './market-settings';
import { issueTraderLink, traderLinkUrl } from './trader-link';
import { clientBaseUrl } from './trader-link-url';

/** What the dispatcher needs of a request to pick its traders. */
export interface DispatchTarget {
  id: string;
  userId: string;
  categoryId: string | null;
  /** Request category ∪ line categories (multi-line requests). Read from the database when omitted. */
  categoryIds?: string[];
  countryCode: string;
}

type Place = { city: string | null; region: { nameAr: string; nameEn: string } | null; country: { nameAr: string; nameEn: string } };

function placeOf(p: Place, locale: string): string {
  const parts = [p.city, p.region ? localizedName(p.region, locale) : null, localizedName(p.country, locale)].filter(Boolean);
  return [...new Set(parts)].join(locale === 'ar' ? '، ' : ', ');
}

const TICK_MS = 15_000;
const BATCH = 500;
const BACKFILL_TRADERS = 20;

/**
 * Fan-out of new requests, off the request path.
 *
 * POST /market/requests only picks the traders and inserts their dispatch rows
 * in one createMany (notifyPending = true), then returns. This worker (every
 * 15 s, and kicked right after each post) sends the in-app notices and pushes,
 * stamps pushSentAt / notifiedAt and clears notifyPending. The WhatsApp
 * fallback and reminders in OpenMarketScheduler only look at rows that are no
 * longer pending, so the semantics are unchanged: push first, WhatsApp after
 * 20 min (or right away for traders without the app), never in quiet hours.
 *
 * It also runs the backfill: a trader whose categories/countries changed
 * (TraderProfile.marketBackfillDueAt) gets the matching requests that are still
 * open, as dispatch rows with backfill = true, announced in one summary notice.
 * Only the newest backfilled row may trigger a WhatsApp fallback.
 */
@Injectable()
export class OpenMarketDispatcher {
  private readonly logger = new Logger(OpenMarketDispatcher.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cronLock: CronLockService,
    private readonly notifications: NotificationsService,
    private readonly push: PushService,
  ) {}

  /**
   * The traders a new request goes to: active, not muted, in the request's
   * country or exporting to it, interested in its category (or the parent).
   * A request without a category goes to at most `uncategorizedFanout` traders
   * (verified first, then best rated) instead of everyone.
   */
  async matchTraders(request: DispatchTarget, now = new Date()): Promise<string[]> {
    return (await this.matchTradersDetailed(request, now)).map((m) => m.id);
  }

  /** matchTraders with the founding flag (priority dispatch needs it). */
  async matchTradersDetailed(request: DispatchTarget, now = new Date()): Promise<MatchedTrader[]> {
    // Multi-line requests match on the union of their categories.
    let wanted = request.categoryIds;
    if (!wanted) {
      const rows = await this.prisma.partRequestCategory.findMany({ where: { requestId: request.id }, select: { categoryId: true } });
      wanted = rows.map((r) => r.categoryId);
    }
    const own = [...new Set([...(request.categoryId ? [request.categoryId] : []), ...wanted])];
    let categoryIds: string[] | null = null;
    if (own.length) {
      const cats = await this.prisma.category.findMany({
        where: { id: { in: own } },
        select: { id: true, parentId: true },
      });
      // A trader interested in the parent category gets its sub-categories too.
      categoryIds = [...new Set([...own, ...cats.map((c) => c.parentId).filter((p): p is string => !!p)])];
    }
    const traders = await this.prisma.traderProfile.findMany({
      where: {
        isActive: true,
        userId: { not: request.userId },
        user: { isActive: true },
        AND: [
          { OR: [{ countryCode: request.countryCode }, { servedCountries: { some: { countryCode: request.countryCode } } }] },
          notMutedTrader(now),
        ],
        interestCategories: categoryIds ? { some: { categoryId: { in: categoryIds } } } : { some: {} },
      },
      ...(categoryIds
        ? {}
        : { orderBy: [{ isVerified: 'desc' as const }, { rating: 'desc' as const }], take: marketLimits().uncategorizedFanout }),
      select: { id: true, isFoundingTrader: true },
    });
    return traders.map((tr) => ({ id: tr.id, isFounding: tr.isFoundingTrader }));
  }

  /**
   * Who is told now and who after the founding-priority window
   * (market.priority* settings; rules in market-founding.ts).
   */
  private async priorityPlan(matches: MatchedTrader[], now: Date) {
    const settings = await readMarketSettings(this.prisma);
    return planPriority(matches, settings, now);
  }

  /**
   * Founding-priority release: for requests whose window is over (or whose
   * founding traders all declined) dispatch everyone else who matches and
   * clear the hold. The hold is cleared first, atomically, so a concurrent
   * worker cannot release twice. Returns the number of requests released.
   */
  async releasePriority(now: Date): Promise<number> {
    const held = await this.prisma.partRequest.findMany({
      where: { priorityReleaseAt: { not: null } },
      orderBy: { priorityReleaseAt: 'asc' },
      take: 100,
      select: { id: true, userId: true, categoryId: true, countryCode: true, status: true, expiresAt: true, hiddenAt: true, priorityReleaseAt: true },
    });
    let released = 0;
    for (const r of held) {
      const releaseAt = r.priorityReleaseAt as Date;
      const founding = await this.prisma.partRequestDispatch.findMany({
        where: { requestId: r.id, trader: { isFoundingTrader: true } },
        select: { declinedAt: true },
      });
      if (!shouldReleaseNow({ releaseAt, now, foundingDispatches: founding })) continue;
      const { count } = await this.prisma.partRequest.updateMany({ where: { id: r.id, priorityReleaseAt: { not: null } }, data: { priorityReleaseAt: null } });
      if (count !== 1) continue;
      const open = r.status === 'OPEN' && r.expiresAt > now && !r.hiddenAt;
      if (!open) continue;
      const matches = await this.matchTraders({ id: r.id, userId: r.userId, categoryId: r.categoryId, countryCode: r.countryCode }, now);
      const already = new Set((await this.prisma.partRequestDispatch.findMany({ where: { requestId: r.id }, select: { traderId: true } })).map((d) => d.traderId));
      const rest = matches.filter((id) => !already.has(id));
      if (rest.length) {
        await this.prisma.partRequestDispatch.createMany({
          data: rest.map((traderId) => ({ requestId: r.id, traderId, notifyPending: true })),
          skipDuplicates: true,
        });
      }
      released += 1;
    }
    if (released) this.kick();
    return released;
  }

  /**
   * One auto-widening step (market.widen* settings; rules in market-widen.ts):
   * dispatch rows for up to `limit` MORE traders of the request's own country
   * who were not dispatched yet. Step 1 prefers adjacent categories, later
   * steps any trader of the country (verified first, then best rated). The
   * regular worker announces them (push, WhatsApp fallback, reminders) exactly
   * like the first dispatch. Never crosses countries. Returns how many were added.
   */
  async widenRequest(request: Pick<DispatchTarget, 'id' | 'userId' | 'categoryId' | 'countryCode'>, step: number, limit: number, now = new Date()): Promise<number> {
    if (limit < 1) return 0;
    const rows = await this.prisma.partRequestCategory.findMany({ where: { requestId: request.id }, select: { categoryId: true } });
    const own = [...new Set([...(request.categoryId ? [request.categoryId] : []), ...rows.map((r) => r.categoryId)])];
    let categoryIds: string[] | null = null;
    if (step <= 1 && own.length) {
      const first = await this.prisma.category.findMany({ where: { id: { in: own } }, select: { id: true, parentId: true } });
      const parentIds = first.map((c) => c.parentId).filter((p): p is string => !!p);
      const family = await this.prisma.category.findMany({
        where: { OR: [{ id: { in: own } }, { id: { in: parentIds } }, { parentId: { in: [...own, ...parentIds] } }] },
        select: { id: true, parentId: true },
      });
      categoryIds = widenCategoryFilter(step, own, family);
    }
    const already = await this.prisma.partRequestDispatch.findMany({ where: { requestId: request.id }, select: { traderId: true } });
    const traders = await this.prisma.traderProfile.findMany({
      where: {
        id: { notIn: already.map((d) => d.traderId) },
        isActive: true,
        userId: { not: request.userId },
        user: { isActive: true },
        AND: [
          // The request's own country only: home country or an exporter to it.
          { OR: [{ countryCode: request.countryCode }, { servedCountries: { some: { countryCode: request.countryCode } } }] },
          notMutedTrader(now),
        ],
        interestCategories: categoryIds ? { some: { categoryId: { in: categoryIds } } } : { some: {} },
      },
      orderBy: [{ isVerified: 'desc' }, { rating: 'desc' }],
      take: limit,
      select: { id: true },
    });
    if (!traders.length) return 0;
    await this.prisma.partRequestDispatch.createMany({
      data: traders.map((tr) => ({ requestId: request.id, traderId: tr.id, notifyPending: true })),
      skipDuplicates: true,
    });
    this.kick();
    return traders.length;
  }

  /** Inserts the dispatch rows (one statement) and wakes the worker. Returns how many traders will be told. */
  async enqueue(request: DispatchTarget, now = new Date()): Promise<number> {
    const matches = await this.matchTradersDetailed(request, now);
    if (!matches.length) return 0;
    const plan = await this.priorityPlan(matches, now);
    await this.prisma.partRequestDispatch.createMany({
      data: plan.immediate.map((traderId) => ({ requestId: request.id, traderId, notifyPending: true })),
      skipDuplicates: true,
    });
    // The others follow at releaseAt (releasePriority); the poster still sees one dispatch count.
    if (plan.releaseAt) await this.prisma.partRequest.update({ where: { id: request.id }, data: { priorityReleaseAt: plan.releaseAt } });
    this.kick();
    return matches.length;
  }

  /**
   * Quote cart (POST /market/requests/batch): the dispatch rows of every item
   * in ONE createMany, then one kick, so the worker sees the whole batch at
   * once and a trader matched by several items gets one grouped notice.
   * Returns the number of traders per request id.
   */
  async enqueueMany(requests: DispatchTarget[], now = new Date()): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    const memo = new Map<string, { total: number; plan: ReturnType<typeof planPriority> }>();
    const data: Array<{ requestId: string; traderId: string; notifyPending: true }> = [];
    const held: Array<{ ids: string[]; releaseAt: Date }> = [];
    for (const r of requests) {
      // Items of one batch share the customer and country: same categories → same traders.
      const key = `${r.categoryId ?? ''}|${[...(r.categoryIds ?? [])].sort().join(',')}`;
      let m = memo.get(key);
      if (!m) {
        const matches = await this.matchTradersDetailed(r, now);
        m = { total: matches.length, plan: await this.priorityPlan(matches, now) };
        memo.set(key, m);
      }
      counts.set(r.id, m.total);
      for (const traderId of m.plan.immediate) data.push({ requestId: r.id, traderId, notifyPending: true });
      if (m.plan.releaseAt) {
        const slot = held.find((h) => h.releaseAt === m!.plan.releaseAt);
        if (slot) slot.ids.push(r.id);
        else held.push({ ids: [r.id], releaseAt: m.plan.releaseAt });
      }
    }
    if (data.length) {
      await this.prisma.partRequestDispatch.createMany({ data, skipDuplicates: true });
      this.kick();
    }
    for (const h of held) await this.prisma.partRequest.updateMany({ where: { id: { in: h.ids } }, data: { priorityReleaseAt: h.releaseAt } });
    return counts;
  }

  /** Runs the worker soon, outside the caller's request. */
  kick(): void {
    setImmediate(() => {
      this.runLocked().catch((err) => this.logger.warn(`Dispatch kick failed: ${(err as Error).message}`));
    });
  }

  @Interval('open-market-dispatch', TICK_MS)
  async tick(): Promise<void> {
    await this.runLocked();
  }

  runLocked(): Promise<unknown> {
    return this.cronLock.withLock('open-market-dispatch', 2 * 60_000, () => this.runOnce());
  }

  async runOnce(now = new Date()): Promise<void> {
    for (const [name, step] of [
      ['priority-release', () => this.releasePriority(now)],
      ['backfill', () => this.backfill(now)],
      ['notify', () => this.notifyPending(now)],
    ] as Array<[string, () => Promise<unknown>]>) {
      try {
        await step();
      } catch (err) {
        this.logger.error(`open-market dispatch ${name} failed: ${(err as Error).message}`);
      }
    }
  }

  /** Marks a trader for backfill (categories/countries changed, created or re-activated). */
  async queueBackfill(traderId: string, now = new Date()): Promise<void> {
    await this.prisma.traderProfile.update({ where: { id: traderId }, data: { marketBackfillDueAt: now } });
    this.kick();
  }

  async backfill(now: Date): Promise<number> {
    const max = marketLimits().backfillMax;
    const traders = await this.prisma.traderProfile.findMany({
      where: { marketBackfillDueAt: { not: null, lte: now } },
      take: BACKFILL_TRADERS,
      orderBy: { marketBackfillDueAt: 'asc' },
      select: {
        id: true,
        userId: true,
        isActive: true,
        countryCode: true,
        marketBackfillDueAt: true,
        marketMutedAt: true,
        marketMutedUntil: true,
        user: { select: { isActive: true } },
        servedCountries: { select: { countryCode: true } },
        interestCategories: { select: { categoryId: true } },
      },
    });
    let created = 0;
    for (const tr of traders) {
      const muted = !!tr.marketMutedAt && (!tr.marketMutedUntil || tr.marketMutedUntil > now);
      const catIds = tr.interestCategories.map((c) => c.categoryId);
      if (tr.isActive && tr.user?.isActive !== false && !muted && catIds.length) {
        // Requests in one of my categories or in a sub-category of one.
        const children = await this.prisma.category.findMany({ where: { parentId: { in: catIds } }, select: { id: true } });
        const ids = [...new Set([...catIds, ...children.map((c) => c.id)])];
        const countries = [...new Set([tr.countryCode, ...tr.servedCountries.map((c) => c.countryCode)])];
        const open = await this.prisma.partRequest.findMany({
          where: {
            status: 'OPEN',
            expiresAt: { gt: now },
            hiddenAt: null,
            // Still inside the founding-priority window: the release will include this trader.
            priorityReleaseAt: null,
            userId: { not: tr.userId },
            countryCode: { in: countries },
            OR: [{ categoryId: { in: ids } }, { categories: { some: { categoryId: { in: ids } } } }],
            dispatches: { none: { traderId: tr.id } },
          },
          orderBy: { createdAt: 'desc' },
          take: max,
          select: { id: true },
        });
        if (open.length) {
          await this.prisma.partRequestDispatch.createMany({
            data: open.map((r) => ({ requestId: r.id, traderId: tr.id, notifyPending: true, backfill: true })),
            skipDuplicates: true,
          });
          created += open.length;
        }
      }
      // Cleared only if nothing changed meanwhile (a newer change runs again).
      await this.prisma.traderProfile.updateMany({
        where: { id: tr.id, marketBackfillDueAt: tr.marketBackfillDueAt },
        data: { marketBackfillDueAt: null },
      });
    }
    return created;
  }

  async notifyPending(now: Date): Promise<number> {
    // Rows whose request closed before we got to them: nothing to announce.
    await this.prisma.partRequestDispatch.updateMany({
      where: {
        notifyPending: true,
        OR: [{ request: { status: { not: 'OPEN' } } }, { request: { expiresAt: { lte: now } } }, { request: { hiddenAt: { not: null } } }],
      },
      data: { notifyPending: false, notifiedAt: now },
    });
    const rows = await this.prisma.partRequestDispatch.findMany({
      where: { notifyPending: true },
      orderBy: { createdAt: 'asc' },
      take: BATCH,
      select: {
        id: true,
        traderId: true,
        backfill: true,
        createdAt: true,
        trader: { select: { userId: true, user: { select: { locale: true } } } },
        request: {
          select: {
            id: true,
            reference: true,
            title: true,
            lineCount: true,
            batchId: true,
            createdAt: true,
            city: true,
            region: { select: { nameAr: true, nameEn: true } },
            country: { select: { nameAr: true, nameEn: true } },
          },
        },
      },
    });
    if (!rows.length) return 0;

    type Row = (typeof rows)[number];
    const byTrader = new Map<string, Row[]>();
    for (const r of rows) byTrader.set(r.traderId, [...(byTrader.get(r.traderId) ?? []), r]);

    // Live requests: one notice per (request, trader), except several items of
    // one quote-cart batch reaching the same trader: one grouped notice.
    // Backfill: one summary per trader.
    const single = new Map<string, Row[]>(); // requestId → rows
    const batches: Row[][] = []; // one trader, ≥ 2 items of the same batch
    const summaries: Row[][] = [];
    for (const list of byTrader.values()) {
      const backfilled = list.filter((r) => r.backfill);
      const live = list.filter((r) => !r.backfill);
      if (backfilled.length === 1) live.push(backfilled[0]);
      else if (backfilled.length > 1) summaries.push(backfilled);
      for (const g of groupByBatch(live, (r) => r.request.batchId)) {
        if (g.length > 1) batches.push(g);
        else single.set(g[0].request.id, [...(single.get(g[0].request.id) ?? []), g[0]]);
      }
    }

    const pushed: string[] = [];
    const quietBackfill: string[] = [];
    // Every notice also carries the trader's signed reply link (no login needed, /r/<token>).
    const linkTtlMs = (await readMarketSettings(this.prisma)).traderLinkTtlHours * 3_600_000;
    const replyUrl = (dispatchId: string): string | undefined => {
      try {
        return traderLinkUrl(clientBaseUrl(), issueTraderLink(dispatchId, linkTtlMs, now.getTime()));
      } catch {
        // A notice never fails because of the extra link.
        return undefined;
      }
    };

    for (const list of single.values()) {
      const req = list[0].request;
      const texts = (locale: string) => ({
        title: t(locale, 'market.newRequest.title'),
        body: t(locale, 'market.newRequest.body', {
          title: traderHeadline(req.title, req.lineCount, locale),
          place: placeOf(req, locale),
        }),
      });
      await this.inApp(
        list.map((r) => ({ traderId: r.traderId, locale: r.trader.user?.locale ?? 'ar', dispatchId: r.id })),
        (locale, dispatchId) => ({
          ...texts(locale),
          link: `/dashboard/market/${req.id}`,
          metadata: { partRequestId: req.id, reference: req.reference, ...(dispatchId && replyUrl(dispatchId) ? { replyUrl: replyUrl(dispatchId) } : {}) },
        }),
      );
      const reached = await this.push.sendToUsers(
        list.map((r) => r.trader.userId),
        (locale) => ({ ...texts(locale), data: { screen: 'trader-request', id: req.id } }),
      );
      for (const r of list) if (reached.has(r.trader.userId)) pushed.push(r.id);
      // SALES team members of these traders get the same push (best-effort, no bookkeeping).
      const team = await teamMemberUserIds(this.prisma as any, list.map((r) => r.traderId), ['SALES']);
      const members = [...team.values()].flat();
      if (members.length) {
        await this.push
          .sendToUsers(members, (locale) => ({ ...texts(locale), data: { screen: 'trader-request', id: req.id } }))
          .catch(() => undefined);
      }
    }

    for (const list of batches) {
      const first = list[0];
      const req = first.request;
      const texts = (locale: string) => ({
        title: t(locale, 'market.newBatch.title'),
        body: t(locale, 'market.newBatch.body', {
          count: list.length,
          title: traderHeadline(req.title, req.lineCount, locale),
          place: placeOf(req, locale),
        }),
      });
      await this.inApp([{ traderId: first.traderId, locale: first.trader.user?.locale ?? 'ar', dispatchId: first.id }], (locale, dispatchId) => ({
        ...texts(locale),
        link: `/dashboard/market/${req.id}`,
        metadata: {
          partRequestId: req.id,
          reference: req.reference,
          batchId: req.batchId,
          count: list.length,
          ...(dispatchId && replyUrl(dispatchId) ? { replyUrl: replyUrl(dispatchId) } : {}),
        },
      }));
      const reached = await this.push.sendToUsers([first.trader.userId], (locale) => ({
        ...texts(locale),
        data: { screen: 'trader-request', id: req.id },
      }));
      if (reached.has(first.trader.userId)) pushed.push(...list.map((r) => r.id));
      const team = await teamMemberUserIds(this.prisma as any, [first.traderId], ['SALES']);
      const members = [...team.values()].flat();
      if (members.length) {
        await this.push
          .sendToUsers(members, (locale) => ({ ...texts(locale), data: { screen: 'trader-request', id: req.id } }))
          .catch(() => undefined);
      }
      // One WhatsApp fallback for the group (the first item; its page lists the others).
      quietBackfill.push(...list.slice(1).map((r) => r.id));
    }

    for (const list of summaries) {
      const sorted = [...list].sort((a, b) => b.request.createdAt.getTime() - a.request.createdAt.getTime());
      const newest = sorted[0];
      const texts = (locale: string) => ({
        title: t(locale, 'market.backfill.title'),
        body: t(locale, 'market.backfill.body', {
          count: list.length,
          title: traderHeadline(newest.request.title, newest.request.lineCount, locale),
        }),
      });
      await this.inApp([{ traderId: newest.traderId, locale: newest.trader.user?.locale ?? 'ar' }], (locale) => ({
        ...texts(locale),
        link: '/dashboard/market',
        metadata: { backfill: true, count: list.length, partRequestId: newest.request.id },
      }));
      const reached = await this.push.sendToUsers([newest.trader.userId], (locale) => ({
        ...texts(locale),
        data: { screen: 'trader-request' },
      }));
      if (reached.has(newest.trader.userId)) pushed.push(...list.map((r) => r.id));
      // At most one WhatsApp fallback for a backfill batch: the newest request.
      quietBackfill.push(...sorted.slice(1).map((r) => r.id));
    }

    const ids = rows.map((r) => r.id);
    if (pushed.length) {
      await this.prisma.partRequestDispatch.updateMany({ where: { id: { in: pushed } }, data: { pushSentAt: now } });
    }
    if (quietBackfill.length) {
      await this.prisma.partRequestDispatch.updateMany({ where: { id: { in: quietBackfill } }, data: { whatsappAt: now } });
    }
    await this.prisma.partRequestDispatch.updateMany({
      where: { id: { in: ids } },
      data: { notifyPending: false, notifiedAt: now },
    });
    return ids.length;
  }

  /** In-app notices, a few at a time (each create also fires the notification hooks). */
  private async inApp(
    to: Array<{ traderId: string; locale: string; dispatchId?: string }>,
    build: (locale: string, dispatchId?: string) => { title: string; body: string; link: string; metadata: Prisma.InputJsonValue },
  ): Promise<void> {
    const CHUNK = 20;
    for (let i = 0; i < to.length; i += CHUNK) {
      await Promise.all(
        to.slice(i, i + CHUNK).map(({ traderId, locale, dispatchId }) => {
          const n = build(locale, dispatchId);
          return this.notifications
            .create({ traderId, type: 'PART_REQUEST_NEW', title: n.title, message: n.body, link: n.link, metadata: n.metadata })
            .catch((err) => this.logger.warn(`In-app notice failed for trader ${traderId}: ${(err as Error).message}`));
        }),
      );
    }
  }
}
