import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { t } from '../i18n/i18n';
import { maskText } from '../open-market/contact-mask';
import { foreignMedia, mediaBases } from '../open-market/media-url';
import { ServiceCategoriesService } from './service-categories';

/**
 * «أعمال سابقة» (v11 roles): per service a technician or company offers, a short
 * caption and up to MAX_WORK_PHOTOS photos of past work, as proof. Stored per
 * user (ProviderWork + ProviderWorkPhoto) so an applicant can add them before the
 * verification is approved; admins see them on the verification and the provider
 * pages and can hide an inappropriate photo. Public: only for services the
 * listed profile offers, hidden photos never.
 *
 * Year-1 truth: Montra does not do the work; providers set their own prices; no
 * service fees. These photos are what the provider says it did, nothing more.
 */

export const MAX_WORK_PHOTOS = 8;
export const MAX_WORK_CAPTION = 300;

export interface WorkCategory {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  icon: string | null;
  group: string;
}

export interface WorkRow {
  id: string;
  categoryId: string;
  caption: string | null;
  updatedAt: Date;
  category: WorkCategory;
  photos: Array<{ id: string; url: string; sortOrder: number; hiddenAt: Date | null; hiddenReason: string | null }>;
}

/** A photo as the public (profile, offers) sees it. */
export interface PublicWorkPhoto {
  id: string;
  url: string;
}

export interface PublicWorkGroup {
  category: WorkCategory;
  caption: string | null;
  photos: PublicWorkPhoto[];
}

/** Pure: the photo list a provider sent, cleaned (trimmed, unique, order kept); throws past the cap. */
export function cleanWorkPhotos(urls: unknown): string[] {
  if (!Array.isArray(urls)) return [];
  const out = [...new Set(urls.filter((u): u is string => typeof u === 'string').map((u) => u.trim()).filter(Boolean))];
  if (out.length > MAX_WORK_PHOTOS) {
    throw new BadRequestException({ statusCode: 400, code: 'WORK_PHOTOS_MAX', message: `At most ${MAX_WORK_PHOTOS} photos per service`, limit: MAX_WORK_PHOTOS });
  }
  return out;
}

/** Pure: caption trimmed, single-spaced, capped; empty → null. */
export function cleanWorkCaption(caption: unknown): string | null {
  if (typeof caption !== 'string') return null;
  const v = caption.replace(/\s+/g, ' ').trim().slice(0, MAX_WORK_CAPTION);
  return v || null;
}

/**
 * Pure: who may keep «أعمال سابقة». A verified pro, someone whose verification
 * is waiting or approved, or someone who says they are a technician/company
 * (they will apply next). An owner who never applied may not.
 */
export function canKeepWorks(u: { proType: string | null; declaredRole: string | null; hasApplication: boolean } | null | undefined): boolean {
  if (!u) return false;
  return !!u.proType || u.hasApplication || u.declaredRole === 'TECHNICIAN' || u.declaredRole === 'COMPANY';
}

/**
 * Pure: the diff between the stored photos and the list sent. Kept photos keep
 * their id and moderation (a hidden photo sent again stays hidden); new urls are
 * created; the rest is removed. `order` is the new sortOrder of every url.
 */
export function diffWorkPhotos(existing: Array<{ id: string; url: string }>, urls: string[]) {
  const byUrl = new Map(existing.map((p) => [p.url, p.id]));
  const keep = urls.filter((u) => byUrl.has(u)).map((u) => ({ id: byUrl.get(u)!, sortOrder: urls.indexOf(u) }));
  const create = urls.filter((u) => !byUrl.has(u)).map((u) => ({ url: u, sortOrder: urls.indexOf(u) }));
  const wanted = new Set(urls);
  const remove = existing.filter((p) => !wanted.has(p.url)).map((p) => p.id);
  return { keep, create, remove };
}

/**
 * Pure: the public «أعمال سابقة» of a profile — only services it offers (and
 * active), hidden photos dropped, a service without a visible photo dropped,
 * ordered like the offered list. Captions are contact-masked.
 */
export function publicWorkGroups(works: WorkRow[], offeredCategoryIds: string[], placeholder: string): PublicWorkGroup[] {
  const order = new Map(offeredCategoryIds.map((id, i) => [id, i]));
  return works
    .filter((w) => order.has(w.categoryId))
    .map((w) => ({
      category: w.category,
      caption: maskText(w.caption, placeholder),
      photos: [...w.photos]
        .filter((p) => !p.hiddenAt)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((p) => ({ id: p.id, url: p.url })),
    }))
    .filter((g) => g.photos.length > 0)
    .sort((a, b) => order.get(a.category.id)! - order.get(b.category.id)!);
}

/** The owner's / admin's view: every photo with its moderation state. */
export function fullWorkView(w: WorkRow) {
  return {
    id: w.id,
    category: w.category,
    caption: w.caption,
    updatedAt: w.updatedAt,
    photos: [...w.photos]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((p) => ({ id: p.id, url: p.url, hidden: !!p.hiddenAt, hiddenReason: p.hiddenReason })),
  };
}

export const WORK_SELECT = {
  id: true,
  categoryId: true,
  caption: true,
  updatedAt: true,
  category: { select: { id: true, slug: true, nameAr: true, nameEn: true, icon: true, group: true } },
  photos: { select: { id: true, url: true, sortOrder: true, hiddenAt: true, hiddenReason: true }, orderBy: { sortOrder: 'asc' as const } },
} as const;

@Injectable()
export class ProviderWorksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly categories: ServiceCategoriesService,
  ) {}

  private async gate(userId: string) {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { locale: true, proType: true, declaredRole: true, countryCode: true, _count: { select: { verifications: { where: { status: { in: ['PENDING', 'APPROVED'] } } } } } },
    });
    const locale = u?.locale ?? 'ar';
    if (!u || !canKeepWorks({ proType: u.proType, declaredRole: u.declaredRole, hasApplication: u._count.verifications > 0 })) {
      throw new ForbiddenException({ statusCode: 403, code: 'NOT_A_PROVIDER', message: t(locale, 'services.notProvider') });
    }
    const profile = await this.prisma.serviceProviderProfile.findUnique({ where: { userId }, select: { countryCode: true } });
    return { locale, countryCode: profile?.countryCode ?? u.countryCode ?? null };
  }

  private rows(userId: string): Promise<WorkRow[]> {
    return this.prisma.providerWork.findMany({ where: { userId }, select: WORK_SELECT, orderBy: { createdAt: 'asc' } }) as unknown as Promise<WorkRow[]>;
  }

  /** GET /provider/works: mine, every photo with its moderation state. */
  async mine(userId: string) {
    await this.gate(userId);
    const [rows, offered] = await Promise.all([
      this.rows(userId),
      this.prisma.serviceProviderService.findMany({ where: { provider: { userId } }, select: { categoryId: true } }),
    ]);
    return { max: MAX_WORK_PHOTOS, maxCaption: MAX_WORK_CAPTION, offeredCategoryIds: offered.map((o) => o.categoryId), items: rows.map(fullWorkView) };
  }

  /** PUT /provider/works/:categoryId: replaces the caption and photo list of one service. */
  async save(userId: string, categoryId: string, input: { caption?: string | null; photos?: string[] }) {
    const g = await this.gate(userId);
    const urls = cleanWorkPhotos(input.photos);
    const bad = foreignMedia(urls, null, mediaBases());
    if (bad.length) throw new BadRequestException({ statusCode: 400, code: 'MEDIA_NOT_ALLOWED', message: t(g.locale, 'market.media.invalid'), urls: bad });
    const [id] = await this.categories.assertUsable([categoryId], g.countryCode ?? '');
    const caption = cleanWorkCaption(input.caption);
    if (!urls.length && !caption) {
      await this.prisma.providerWork.deleteMany({ where: { userId, categoryId: id } });
      return { deleted: true, categoryId: id };
    }
    await this.prisma.$transaction(async (tx) => {
      const work = await tx.providerWork.upsert({
        where: { userId_categoryId: { userId, categoryId: id } },
        create: { userId, categoryId: id, caption },
        update: { caption },
        select: { id: true, photos: { select: { id: true, url: true } } },
      });
      const d = diffWorkPhotos(work.photos, urls);
      if (d.remove.length) await tx.providerWorkPhoto.deleteMany({ where: { id: { in: d.remove }, workId: work.id } });
      for (const k of d.keep) await tx.providerWorkPhoto.update({ where: { id: k.id }, data: { sortOrder: k.sortOrder } });
      if (d.create.length) await tx.providerWorkPhoto.createMany({ data: d.create.map((c) => ({ workId: work.id, url: c.url, sortOrder: c.sortOrder })) });
    });
    const row = (await this.rows(userId)).find((w) => w.categoryId === id);
    return row ? fullWorkView(row) : { deleted: true, categoryId: id };
  }

  async remove(userId: string, categoryId: string) {
    await this.gate(userId);
    await this.prisma.providerWork.deleteMany({ where: { userId, categoryId } });
    return { deleted: true, categoryId };
  }

  // ── read by other services ───────────────────────────────────────────────

  /** The public groups of a listed profile (its offered services). */
  async publicFor(userId: string, offeredCategoryIds: string[], placeholder: string): Promise<PublicWorkGroup[]> {
    if (!offeredCategoryIds.length) return [];
    const rows = (await this.prisma.providerWork.findMany({
      where: { userId, categoryId: { in: offeredCategoryIds } },
      select: WORK_SELECT,
    })) as unknown as WorkRow[];
    return publicWorkGroups(rows, offeredCategoryIds, placeholder);
  }

  /** Offers on a job: each provider user's work for that one service (visible photos only). */
  async forOffers(userIds: string[], categoryId: string, placeholder: string): Promise<Map<string, PublicWorkGroup>> {
    const out = new Map<string, PublicWorkGroup>();
    if (!userIds.length) return out;
    const rows = (await this.prisma.providerWork.findMany({
      where: { userId: { in: [...new Set(userIds)] }, categoryId },
      select: { ...WORK_SELECT, userId: true },
    })) as unknown as Array<WorkRow & { userId: string }>;
    for (const r of rows) {
      const [g] = publicWorkGroups([r], [categoryId], placeholder);
      if (g) out.set(r.userId, g);
    }
    return out;
  }

  // ── admin ────────────────────────────────────────────────────────────────

  /** Every work of a user, hidden photos included (verification review, provider page). */
  async adminFor(userId: string) {
    return (await this.rows(userId)).map(fullWorkView);
  }

  async adminHidePhoto(photoId: string, adminId: string, reason: string | null | undefined, now = new Date()) {
    const r = await this.prisma.providerWorkPhoto.updateMany({
      where: { id: photoId },
      data: { hiddenAt: now, hiddenById: adminId, hiddenReason: (reason ?? '').trim().slice(0, 300) || null },
    });
    if (!r.count) throw new NotFoundException('Photo not found');
    return { id: photoId, hidden: true };
  }

  async adminUnhidePhoto(photoId: string) {
    const r = await this.prisma.providerWorkPhoto.updateMany({ where: { id: photoId }, data: { hiddenAt: null, hiddenById: null, hiddenReason: null } });
    if (!r.count) throw new NotFoundException('Photo not found');
    return { id: photoId, hidden: false };
  }
}
