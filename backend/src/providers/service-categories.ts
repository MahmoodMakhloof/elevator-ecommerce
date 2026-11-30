import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Admin-managed service categories (elevator work and related trades).
 * Providers offer several; a job asks for one; the directory filters by them,
 * grouped (ELEVATOR | SITE_WORKS | ENGINEERING | LOGISTICS).
 *
 * `countries`: ISO2 codes where the category is offered; null or [] = everywhere.
 */

export const SERVICE_CATEGORY_GROUPS = ['ELEVATOR', 'SITE_WORKS', 'ENGINEERING', 'LOGISTICS'] as const;
export type ServiceCategoryGroupValue = (typeof SERVICE_CATEGORY_GROUPS)[number];

export const SERVICE_CATEGORY_SELECT = {
  id: true,
  slug: true,
  nameAr: true,
  nameEn: true,
  translations: true,
  icon: true,
  group: true,
  sortOrder: true,
} satisfies Prisma.ServiceCategorySelect;

/** Pure: whether a category is offered in a country (null/[] list = everywhere). */
export function categoryAvailableIn(countries: unknown, countryCode: string | null | undefined): boolean {
  if (!countryCode) return true;
  if (!Array.isArray(countries) || !countries.length) return true;
  return countries.some((c) => typeof c === 'string' && c.toUpperCase() === countryCode.toUpperCase());
}

/** Pure: ISO2 list cleaned (upper-cased, unique); [] means every country. */
export function cleanCountryList(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.filter((c): c is string => typeof c === 'string').map((c) => c.trim().toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c)))];
}

/** Minimal Prisma surface (PrismaService or a transaction client). */
export interface CategoriesPrisma {
  serviceCategory: { findMany(args: any): PromiseLike<any[]> };
}

/**
 * Active categories, ordered by group then sortOrder; with `countryCode`,
 * only those offered there. Exported for other modules (tenders, web).
 */
export async function listActiveServiceCategories(prisma: CategoriesPrisma, countryCode?: string | null) {
  const rows: Array<Prisma.ServiceCategoryGetPayload<{ select: typeof SERVICE_CATEGORY_SELECT & { countries: true } }>> = await prisma.serviceCategory.findMany({
    where: { isActive: true },
    orderBy: [{ group: 'asc' }, { sortOrder: 'asc' }, { nameEn: 'asc' }],
    select: { ...SERVICE_CATEGORY_SELECT, countries: true },
  });
  return rows.filter((r) => categoryAvailableIn(r.countries, countryCode)).map(({ countries: _c, ...r }) => r);
}

/**
 * For other modules (TENDERS «services wanted»): keeps the slugs that name an
 * active category offered in the country, in the given order, unique,
 * lower-cased. Unknown/inactive slugs are dropped (the caller decides whether
 * an empty result is an error).
 */
export async function filterServiceCategorySlugs(prisma: CategoriesPrisma, slugs: unknown, countryCode?: string | null): Promise<string[]> {
  if (!Array.isArray(slugs)) return [];
  const wanted = [...new Set(slugs.filter((x): x is string => typeof x === 'string').map((x) => x.trim().toLowerCase()).filter(Boolean))];
  if (!wanted.length) return [];
  const active = new Set((await listActiveServiceCategories(prisma, countryCode)).map((c) => c.slug));
  return wanted.filter((s) => active.has(s));
}

export interface CategoryInput {
  slug?: string;
  nameAr?: string;
  nameEn?: string;
  translations?: Record<string, string> | null;
  icon?: string | null;
  group?: ServiceCategoryGroupValue;
  sortOrder?: number;
  isActive?: boolean;
  countries?: string[] | null;
}

@Injectable()
export class ServiceCategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  publicList(countryCode?: string) {
    return listActiveServiceCategories(this.prisma, countryCode);
  }

  /** Validates the ids a provider/job picked: active and offered in the country. Returns them unique. */
  async assertUsable(ids: string[], countryCode: string): Promise<string[]> {
    const unique = [...new Set(ids)];
    if (!unique.length) throw new BadRequestException('Choose at least one service category');
    const rows = await this.prisma.serviceCategory.findMany({ where: { id: { in: unique }, isActive: true }, select: { id: true, countries: true } });
    const ok = rows.filter((r) => categoryAvailableIn(r.countries, countryCode));
    if (ok.length !== unique.length) throw new BadRequestException({ statusCode: 400, code: 'SERVICE_CATEGORY_INVALID', message: 'Unknown or unavailable service category' });
    return unique;
  }

  // ── admin ─────────────────────────────────────────────────────────────────

  async adminList() {
    const rows = await this.prisma.serviceCategory.findMany({
      orderBy: [{ group: 'asc' }, { sortOrder: 'asc' }],
      include: { _count: { select: { providers: true, jobs: true } } },
    });
    return rows.map(({ _count, ...r }) => ({ ...r, providersCount: _count.providers, jobsCount: _count.jobs }));
  }

  private data(dto: CategoryInput) {
    return {
      ...(dto.slug !== undefined ? { slug: dto.slug } : {}),
      ...(dto.nameAr !== undefined ? { nameAr: dto.nameAr } : {}),
      ...(dto.nameEn !== undefined ? { nameEn: dto.nameEn } : {}),
      ...(dto.translations !== undefined ? { translations: dto.translations === null ? Prisma.DbNull : dto.translations } : {}),
      ...(dto.icon !== undefined ? { icon: dto.icon } : {}),
      ...(dto.group !== undefined ? { group: dto.group } : {}),
      ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
      ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      ...(dto.countries !== undefined ? { countries: dto.countries && dto.countries.length ? cleanCountryList(dto.countries) : Prisma.DbNull } : {}),
    };
  }

  async create(dto: CategoryInput) {
    if (!dto.slug || !dto.nameAr || !dto.nameEn) throw new BadRequestException('slug, nameAr and nameEn are required');
    try {
      return await this.prisma.serviceCategory.create({ data: this.data(dto) as Prisma.ServiceCategoryCreateInput });
    } catch (err) {
      if ((err as { code?: string })?.code === 'P2002') throw new ConflictException('This slug is already used');
      throw err;
    }
  }

  async update(id: string, dto: CategoryInput) {
    try {
      return await this.prisma.serviceCategory.update({ where: { id }, data: this.data(dto) });
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'P2002') throw new ConflictException('This slug is already used');
      if (code === 'P2025') throw new NotFoundException('Category not found');
      throw err;
    }
  }

  /** Only unused categories can be deleted; deactivate the others (jobs keep their history). */
  async remove(id: string) {
    const used = await this.prisma.serviceJob.count({ where: { categoryId: id } });
    if (used) throw new ConflictException({ statusCode: 409, code: 'CATEGORY_IN_USE', message: 'Jobs use this category: deactivate it instead' });
    await this.prisma.serviceCategory.delete({ where: { id } }).catch(() => {
      throw new NotFoundException('Category not found');
    });
    return { deleted: true };
  }
}
