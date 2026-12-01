import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { moderationReason } from '../market-reports/reports.util';
import {
  AdminFraudDto,
  AdminKpisDto,
  AdminListingsDto,
  AdminReportsDto,
  AdminReviewsDto,
  AdminWantedDto,
  CategoryDto,
  UpdateCategoryDto,
  ResolveUsedReportDto,
} from './dto/used-market.dto';
import { DAY_MS, sellerMuted } from './used-policy';
import { UsedMarketService } from './used-market.service';
import { UsedWantedService } from './used-wanted.service';
import { isUniqueViolation, notifyUsed, toNum } from './used-market.util';

const truthy = (v: unknown) => v === true || v === 'true' || v === '1' || v === 1;

/**
 * Admin side of سوق المستعمل: moderation (approve safety listings, hide, mark
 * fraud, feature flag), seller mute, wanted-ad moderation, the reports queue,
 * reviews and KPIs. Endpoints under /admin/used (ADMIN).
 */
@Injectable()
export class UsedAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly market: UsedMarketService,
    private readonly wanted: UsedWantedService,
  ) {}

  // ── listings ──────────────────────────────────────────────────────────────

  async listings(q: AdminListingsDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 30;
    const where: Prisma.UsedListingWhereInput = {
      removedAt: null,
      ...(q.categoryId ? { categoryId: q.categoryId } : {}),
      ...(q.countryCode ? { countryCode: q.countryCode } : {}),
      ...(q.sellerId ? { sellerUserId: q.sellerId } : {}),
      ...(truthy(q.safety) ? { OR: [{ safetyCritical: true }, { safetyFlag: true }] } : {}),
      ...(truthy(q.duplicates) ? { duplicateFlag: true } : {}),
    };
    if (q.q) where.AND = [{ OR: [{ title: { contains: q.q } }, { reference: { contains: q.q } }, { brand: { contains: q.q } }] }];
    if (q.status === 'HIDDEN') where.hiddenAt = { not: null };
    else if (q.status === 'FRAUD') where.fraudAt = { not: null };
    else if (q.status) where.status = q.status;
    const [rows, total, grouped, hidden] = await Promise.all([
      this.prisma.usedListing.findMany({ where, orderBy: { createdAt: q.status === 'PENDING_REVIEW' ? 'asc' : 'desc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.usedListing.count({ where }),
      this.prisma.usedListing.groupBy({ by: ['status'], where: { removedAt: null }, _count: { _all: true } }),
      this.prisma.usedListing.count({ where: { removedAt: null, hiddenAt: { not: null } } }),
    ]);
    const counts: Record<string, number> = { HIDDEN: hidden };
    for (const g of grouped) counts[g.status] = g._count._all;
    const [sellers, cats] = await Promise.all([this.market.sellers(rows.map((r) => r.sellerUserId)), this.categoryMap()]);
    return { items: rows.map((r) => this.market.view(r, 'admin', { seller: sellers.get(r.sellerUserId) ?? null, lookups: cats })), total, page, limit, counts };
  }

  async listing(id: string) {
    const l = await this.prisma.usedListing.findUnique({ where: { id } });
    if (!l) throw new NotFoundException('Listing not found');
    const [sellers, reports, reveals, seller] = await Promise.all([
      this.market.sellers([l.sellerUserId]),
      this.prisma.usedReport.findMany({ where: { OR: [{ listingId: id }, { sellerUserId: l.sellerUserId }] }, orderBy: { createdAt: 'desc' }, take: 50 }),
      this.prisma.usedContactReveal.count({ where: { listingId: id } }),
      this.prisma.user.findUnique({ where: { id: l.sellerUserId }, select: { id: true, name: true, loginPhone: true, phone: true, role: true, email: true } }),
    ]);
    const [mute, cats] = await Promise.all([this.prisma.usedSeller.findUnique({ where: { userId: l.sellerUserId } }), this.categoryMap()]);
    return {
      ...this.market.view(l, 'admin', { seller: sellers.get(l.sellerUserId) ?? null, lookups: cats }),
      sellerAccount: seller,
      sellerMute: mute ? { mutedAt: mute.mutedAt, mutedUntil: mute.mutedUntil, muteReason: mute.muteReason, mutedNow: sellerMuted(mute) } : null,
      reports,
      reveals,
      // Duplicate photos (exact content hash): the other listing, if any.
      duplicateFlag: l.duplicateFlag,
      duplicateOf: l.duplicateOfId
        ? await this.prisma.usedListing.findUnique({ where: { id: l.duplicateOfId }, select: { id: true, reference: true, title: true, sellerUserId: true, status: true } })
        : null,
      deals: await this.prisma.marketDeal.findMany({ where: { listingId: id }, select: { outcome: true, amount: true, currency: true, answeredAt: true } }),
    };
  }

  /** Category names for admin views (lookups shape of UsedMarketService.view). */
  private async categoryMap() {
    const rows = await this.prisma.usedCategory.findMany({ select: { id: true, slug: true, nameAr: true, nameEn: true, icon: true, safetyCritical: true } });
    return { cat: new Map(rows.map((r) => [r.id, r])), reg: new Map(), country: new Map() } as any;
  }

  // ── categories ────────────────────────────────────────────────────────────

  async categoriesAll() {
    const [rows, counts] = await Promise.all([
      this.prisma.usedCategory.findMany({ orderBy: [{ sortOrder: 'asc' }, { nameAr: 'asc' }] }),
      this.prisma.usedListing.groupBy({ by: ['categoryId'], where: { removedAt: null }, _count: { _all: true } }),
    ]);
    const n = new Map(counts.map((c) => [c.categoryId, c._count._all]));
    return rows.map((r) => ({ ...r, listingsCount: n.get(r.id) ?? 0 }));
  }

  async createCategory(dto: CategoryDto) {
    const last = await this.prisma.usedCategory.aggregate({ _max: { sortOrder: true } });
    try {
      return await this.prisma.usedCategory.create({
        data: {
          slug: dto.slug,
          nameAr: dto.nameAr,
          nameEn: dto.nameEn,
          icon: dto.icon ?? null,
          safetyCritical: dto.safetyCritical ?? false,
          isActive: dto.isActive ?? true,
          sortOrder: dto.sortOrder ?? (last._max.sortOrder ?? 0) + 10,
        },
      });
    } catch (err) {
      if (isUniqueViolation(err)) throw new ConflictException('This slug is already used');
      throw err;
    }
  }

  async updateCategory(id: string, dto: UpdateCategoryDto) {
    const c = await this.prisma.usedCategory.findUnique({ where: { id }, select: { id: true } });
    if (!c) throw new NotFoundException('Category not found');
    try {
      return await this.prisma.usedCategory.update({ where: { id }, data: { ...dto } });
    } catch (err) {
      if (isUniqueViolation(err)) throw new ConflictException('This slug is already used');
      throw err;
    }
  }

  /** New order: sortOrder 10, 20, 30… in the given order (unlisted ones keep theirs). */
  async reorderCategories(ids: string[]) {
    await this.prisma.$transaction(ids.map((id, i) => this.prisma.usedCategory.updateMany({ where: { id }, data: { sortOrder: (i + 1) * 10 } })));
    return this.categoriesAll();
  }

  /** Delete only an unused category; used ones are disabled instead (listings keep it). */
  async deleteCategory(id: string) {
    const used = (await this.prisma.usedListing.count({ where: { categoryId: id } })) + (await this.prisma.usedWantedAd.count({ where: { categoryId: id } }));
    if (used) throw new ConflictException('The category has listings: disable it instead');
    await this.prisma.usedCategory.delete({ where: { id } });
    return { ok: true };
  }

  private async getListing(id: string) {
    const l = await this.prisma.usedListing.findUnique({ where: { id } });
    if (!l) throw new NotFoundException('Listing not found');
    return l;
  }

  /** Approve a listing waiting for review (safety): it goes live now, with a fresh expiry. */
  async approve(id: string, adminId: string, now = new Date()) {
    const l = await this.getListing(id);
    if (l.status !== 'PENDING_REVIEW' && l.status !== 'REJECTED') throw new ConflictException('This listing is not waiting for review');
    const settings = await this.market.settings();
    await this.prisma.usedListing.update({
      where: { id },
      data: {
        status: 'ACTIVE',
        reviewedById: adminId,
        reviewedAt: now,
        rejectionReason: null,
        publishedAt: l.publishedAt ?? now,
        expiresAt: new Date(now.getTime() + settings.listingDays * DAY_MS),
      },
    });
    await notifyUsed(this.prisma, l.sellerUserId, 'approved', { title: l.title, reference: l.reference }, { listingId: id });
    return this.listing(id);
  }

  async reject(id: string, adminId: string, reason: string, now = new Date()) {
    const l = await this.getListing(id);
    if (l.status === 'SOLD') throw new ConflictException('A sold listing cannot be rejected');
    await this.prisma.usedListing.update({ where: { id }, data: { status: 'REJECTED', reviewedById: adminId, reviewedAt: now, rejectionReason: reason } });
    await notifyUsed(this.prisma, l.sellerUserId, 'rejected', { title: l.title, reference: l.reference, reason }, { listingId: id });
    return this.listing(id);
  }

  async hide(id: string, adminId: string, reason: string, now = new Date()) {
    const l = await this.getListing(id);
    await this.prisma.usedListing.update({ where: { id }, data: { hiddenAt: now, hiddenById: adminId, hiddenReason: reason } });
    if (!l.hiddenAt) await notifyUsed(this.prisma, l.sellerUserId, 'hidden', { title: l.title, reference: l.reference, reason }, { listingId: id });
    return this.listing(id);
  }

  async unhide(id: string) {
    await this.getListing(id);
    await this.prisma.usedListing.update({ where: { id }, data: { hiddenAt: null, hiddenById: null, hiddenReason: null, fraudAt: null } });
    return this.listing(id);
  }

  /** Mark fraud: hidden from everyone, flagged; optionally the seller is muted too. */
  async fraud(id: string, adminId: string, dto: AdminFraudDto, now = new Date()) {
    const l = await this.getListing(id);
    await this.prisma.usedListing.update({ where: { id }, data: { fraudAt: now, hiddenAt: l.hiddenAt ?? now, hiddenById: adminId, hiddenReason: dto.reason } });
    if (truthy(dto.muteSeller)) await this.mute(l.sellerUserId, adminId, dto.reason, dto.muteUntil, now);
    return this.listing(id);
  }

  /** Featured flag (later monetization phase: no payment yet). days = 0 removes it. */
  async feature(id: string, days: number, now = new Date()) {
    await this.getListing(id);
    await this.prisma.usedListing.update({ where: { id }, data: { featuredUntil: days > 0 ? new Date(now.getTime() + days * DAY_MS) : null } });
    return this.listing(id);
  }

  // ── sellers ───────────────────────────────────────────────────────────────

  async mute(userId: string, adminId: string, reason: string, until?: string, now = new Date()) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) throw new NotFoundException('User not found');
    const mutedUntil = until ? new Date(until) : null;
    if (mutedUntil && mutedUntil <= now) throw new BadRequestException('until must be in the future');
    await this.prisma.usedSeller.upsert({
      where: { userId },
      create: { userId, mutedAt: now, mutedUntil, muteReason: reason, mutedById: adminId },
      update: { mutedAt: now, mutedUntil, muteReason: reason, mutedById: adminId },
    });
    return { userId, mutedAt: now, mutedUntil, muteReason: reason };
  }

  async unmute(userId: string) {
    await this.prisma.usedSeller.updateMany({ where: { userId }, data: { mutedAt: null, mutedUntil: null, muteReason: null, mutedById: null } });
    return { userId, muted: false };
  }

  async muted(now = new Date()) {
    const rows = await this.prisma.usedSeller.findMany({
      where: { mutedAt: { not: null }, OR: [{ mutedUntil: null }, { mutedUntil: { gt: now } }] },
      orderBy: { mutedAt: 'desc' },
      take: 200,
    });
    const sellers = await this.market.sellers(rows.map((r) => r.userId));
    return rows.map((r) => ({ ...r, seller: sellers.get(r.userId) ?? null }));
  }

  // ── wanted ────────────────────────────────────────────────────────────────

  async wantedList(q: AdminWantedDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 30;
    const where: Prisma.UsedWantedAdWhereInput = {
      ...(q.countryCode ? { countryCode: q.countryCode } : {}),
      ...(q.status === 'HIDDEN' ? { hiddenAt: { not: null } } : q.status ? { status: q.status } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.usedWantedAd.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit, include: { _count: { select: { replies: true } } } }),
      this.prisma.usedWantedAd.count({ where }),
    ]);
    return {
      items: rows.map(({ _count, ...w }) => ({ ...w, maxBudget: toNum(w.maxBudget), repliesCount: _count.replies })),
      total,
      page,
      limit,
    };
  }

  wantedDetail(id: string, adminId: string) {
    return this.wanted.detail(adminId, id, true);
  }

  async hideWanted(id: string, adminId: string, reason: string, now = new Date()) {
    const w = await this.prisma.usedWantedAd.findUnique({ where: { id } });
    if (!w) throw new NotFoundException('Wanted ad not found');
    await this.prisma.usedWantedAd.update({ where: { id }, data: { hiddenAt: now, hiddenById: adminId, hiddenReason: reason } });
    return { ok: true };
  }

  async unhideWanted(id: string) {
    await this.prisma.usedWantedAd.updateMany({ where: { id }, data: { hiddenAt: null, hiddenById: null, hiddenReason: null } });
    return { ok: true };
  }

  // ── reviews ───────────────────────────────────────────────────────────────

  async reviews(q: AdminReviewsDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 30;
    const where: Prisma.UsedSellerReviewWhereInput = {
      ...(q.sellerId ? { sellerUserId: q.sellerId } : {}),
      ...(q.hidden === '1' || q.hidden === 'true' ? { isPublic: false } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.usedSellerReview.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.usedSellerReview.count({ where }),
    ]);
    const sellers = await this.market.sellers(rows.map((r) => r.sellerUserId));
    const buyers = await this.prisma.user.findMany({ where: { id: { in: rows.map((r) => r.buyerUserId) } }, select: { id: true, name: true } });
    const nameOf = new Map(buyers.map((b) => [b.id, b.name]));
    return { items: rows.map((r) => ({ ...r, seller: sellers.get(r.sellerUserId) ?? null, buyerName: nameOf.get(r.buyerUserId) ?? null })), total, page, limit };
  }

  async setReviewVisibility(id: string, isPublic: boolean) {
    const r = await this.prisma.usedSellerReview.findUnique({ where: { id }, select: { sellerUserId: true } });
    if (!r) throw new NotFoundException('Review not found');
    await this.prisma.usedSellerReview.update({ where: { id }, data: { isPublic } });
    await this.market.refreshSellerRating(r.sellerUserId);
    return { id, isPublic };
  }

  // ── reports ───────────────────────────────────────────────────────────────

  async reports(q: AdminReportsDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 30;
    const scope: Prisma.UsedReportWhereInput = {
      ...(q.countryCode ? { countryCode: q.countryCode } : {}),
      ...(q.targetType ? { targetType: q.targetType } : {}),
    };
    const where: Prisma.UsedReportWhereInput = { ...scope, ...(q.status ? { status: q.status } : {}) };
    const [rows, total, grouped] = await Promise.all([
      this.prisma.usedReport.findMany({ where, orderBy: { createdAt: q.status === 'OPEN' ? 'asc' : 'desc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.usedReport.count({ where }),
      this.prisma.usedReport.groupBy({ by: ['status'], where: scope, _count: { _all: true } }),
    ]);
    const counts = { OPEN: 0, RESOLVED: 0, DISMISSED: 0 } as Record<string, number>;
    for (const g of grouped) counts[g.status] = g._count._all;
    const ids = (pick: (r: (typeof rows)[number]) => string | null) => [...new Set(rows.map(pick).filter((x): x is string => !!x))];
    const sellerIds = ids((r) => r.sellerUserId);
    const [listings, wanted, sellers, reporters, prior, reviews] = await Promise.all([
      this.prisma.usedListing.findMany({
        where: { id: { in: ids((r) => r.listingId) } },
        select: { id: true, reference: true, title: true, status: true, hiddenAt: true, hiddenReason: true, fraudAt: true, countryCode: true, images: true },
      }),
      this.prisma.usedWantedAd.findMany({ where: { id: { in: ids((r) => r.wantedId) } }, select: { id: true, reference: true, title: true, status: true, hiddenAt: true } }),
      this.market.sellers(sellerIds),
      this.prisma.user.findMany({ where: { id: { in: ids((r) => r.reporterUserId) } }, select: { id: true, name: true, loginPhone: true, role: true } }),
      this.prisma.usedReport.groupBy({ by: ['sellerUserId'], where: { sellerUserId: { in: sellerIds } }, _count: { _all: true } }),
      this.prisma.usedSellerReview.findMany({
        where: { sellerUserId: { in: sellerIds } },
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: { id: true, sellerUserId: true, rating: true, comment: true, isPublic: true, createdAt: true },
      }),
    ]);
    const byId = <T extends { id: string }>(list: T[]) => new Map(list.map((x) => [x.id, x]));
    const L = byId(listings);
    const W = byId(wanted);
    const R = byId(reporters);
    const priorBy = new Map(prior.map((g) => [g.sellerUserId, g._count._all]));
    return {
      items: rows.map((r) => ({
        ...r,
        reporter: R.get(r.reporterUserId) ?? null,
        listing: r.listingId ? L.get(r.listingId) ?? null : null,
        wanted: r.wantedId ? W.get(r.wantedId) ?? null : null,
        seller: r.sellerUserId ? { ...(sellers.get(r.sellerUserId) ?? null), reportsCount: priorBy.get(r.sellerUserId) ?? 0 } : null,
        reviews: r.sellerUserId ? reviews.filter((v) => v.sellerUserId === r.sellerUserId).slice(0, 5) : [],
      })),
      total,
      page,
      limit,
      counts,
    };
  }

  async resolve(id: string, adminId: string, dto: ResolveUsedReportDto, now = new Date()) {
    const report = await this.prisma.usedReport.findUnique({ where: { id } });
    if (!report) throw new NotFoundException('Report not found');
    if (report.status !== 'OPEN') throw new ConflictException('This report is already closed');
    const reason = moderationReason(report.reason, dto.note);
    switch (dto.action) {
      case 'HIDE_CONTENT':
        if (report.listingId) await this.hide(report.listingId, adminId, reason, now);
        else if (report.wantedId) await this.hideWanted(report.wantedId, adminId, reason, now);
        else throw new BadRequestException('Nothing to hide for this report');
        break;
      case 'MARK_FRAUD':
        if (!report.listingId) throw new BadRequestException('This report is not about a listing');
        await this.fraud(report.listingId, adminId, { reason, muteSeller: true, muteUntil: dto.muteUntil }, now);
        break;
      case 'MUTE_SELLER':
        if (!report.sellerUserId) throw new BadRequestException('This report is not about a seller');
        await this.mute(report.sellerUserId, adminId, reason, dto.muteUntil, now);
        break;
      case 'HIDE_REVIEW': {
        if (!dto.reviewId) throw new BadRequestException('reviewId is required');
        const review = await this.prisma.usedSellerReview.findUnique({ where: { id: dto.reviewId }, select: { sellerUserId: true } });
        if (!review || review.sellerUserId !== report.sellerUserId) throw new BadRequestException('The review does not belong to this report');
        await this.setReviewVisibility(dto.reviewId, false);
        break;
      }
      default:
        break;
    }
    return this.prisma.usedReport.update({
      where: { id },
      data: {
        status: dto.action === 'DISMISS' ? 'DISMISSED' : 'RESOLVED',
        action: dto.action === 'DISMISS' ? 'NONE' : dto.action,
        resolutionNote: dto.note ?? null,
        resolvedById: adminId,
        resolvedAt: now,
      },
    });
  }

  // ── KPIs ──────────────────────────────────────────────────────────────────

  async kpis(q: AdminKpisDto, now = new Date()) {
    const to = q.to ? new Date(`${q.to}T23:59:59.999Z`) : now;
    const from = q.from ? new Date(`${q.from}T00:00:00.000Z`) : new Date(to.getTime() - 30 * DAY_MS);
    if (from > to || to.getTime() - from.getTime() > 366 * DAY_MS) throw new BadRequestException('Bad date range (max 366 days)');
    const country = q.countryCode ? { countryCode: q.countryCode } : {};
    const created = { createdAt: { gte: from, lte: to } };
    const [byKind, byCountry, byStatus, createdRows, revealRows, sold, pending, openReports, wantedCreated, wantedReplies, mutedSellers, reviews] = await Promise.all([
      this.prisma.usedListing.groupBy({ by: ['categoryId'], where: { ...country, ...created, removedAt: null }, _count: { _all: true } }),
      this.prisma.usedListing.groupBy({ by: ['countryCode'], where: { ...created, removedAt: null }, _count: { _all: true } }),
      this.prisma.usedListing.groupBy({ by: ['status'], where: { ...country, removedAt: null }, _count: { _all: true } }),
      this.prisma.usedListing.findMany({ where: { ...country, ...created }, select: { createdAt: true }, take: 50_000 }),
      this.prisma.usedContactReveal.findMany({
        where: { ...created, ...(q.countryCode ? { OR: [{ listingId: null }, { listingId: { in: (await this.prisma.usedListing.findMany({ where: country, select: { id: true }, take: 50_000 })).map((l) => l.id) } }] } : {}) },
        select: { createdAt: true, listingId: true },
        take: 100_000,
      }),
      this.prisma.usedListing.count({ where: { ...country, ...created, status: 'SOLD' } }),
      this.prisma.usedListing.count({ where: { ...country, status: 'PENDING_REVIEW', removedAt: null } }),
      this.prisma.usedReport.count({ where: { ...country, status: 'OPEN' } }),
      this.prisma.usedWantedAd.count({ where: { ...country, ...created } }),
      this.prisma.usedWantedReply.count({ where: { ...created, wanted: country } }),
      this.prisma.usedSeller.count({ where: { mutedAt: { not: null }, OR: [{ mutedUntil: null }, { mutedUntil: { gt: now } }] } }),
      this.prisma.usedSellerReview.aggregate({ where: { ...created, isPublic: true, excludedReason: null }, _avg: { rating: true }, _count: { _all: true } }),
    ]);
    const catNames = new Map((await this.prisma.usedCategory.findMany({ select: { id: true, nameAr: true } })).map((c) => [c.id, c.nameAr]));
    const day = (d: Date) => d.toISOString().slice(0, 10);
    const perDay = new Map<string, { listings: number; reveals: number }>();
    for (let t = new Date(from); t <= to; t = new Date(t.getTime() + DAY_MS)) perDay.set(day(t), { listings: 0, reveals: 0 });
    for (const r of createdRows) {
      const b = perDay.get(day(r.createdAt));
      if (b) b.listings++;
    }
    for (const r of revealRows) {
      const b = perDay.get(day(r.createdAt));
      if (b) b.reveals++;
    }
    const newListings = createdRows.length;
    const listingsWithReveal = new Set(revealRows.map((r) => r.listingId).filter(Boolean)).size;
    return {
      from: from.toISOString(),
      to: to.toISOString(),
      countryCode: q.countryCode ?? null,
      newListings,
      reveals: revealRows.length,
      listingsWithReveal,
      sold,
      soldRate: newListings ? Math.round((sold / newListings) * 100) : null,
      pendingReview: pending,
      openReports,
      wantedAds: wantedCreated,
      wantedReplies,
      mutedSellers,
      ratings: { count: reviews._count._all, average: reviews._avg.rating ? Math.round(reviews._avg.rating * 100) / 100 : null },
      byCategory: byKind
        .map((g) => ({ categoryId: g.categoryId, name: catNames.get(g.categoryId) ?? g.categoryId, count: g._count._all }))
        .sort((a, b) => b.count - a.count),
      byCountry: byCountry.map((g) => ({ countryCode: g.countryCode, count: g._count._all })).sort((a, b) => b.count - a.count),
      byStatus: Object.fromEntries(byStatus.map((g) => [g.status, g._count._all])),
      perDay: [...perDay.entries()].map(([date, v]) => ({ date, ...v })),
    };
  }
}
