import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBrandDto } from './dto/create-brand.dto';
import { UpdateBrandDto } from './dto/update-brand.dto';

@Injectable()
export class BrandsService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateBrandDto) {
    await this.assertNameFree(dto.name);
    const slug = await this.ensureUniqueSlug(dto.slug || this.generateSlug(dto.name));
    const { faq, ...rest } = dto;
    return this.prisma.brand.create({
      data: { ...rest, slug, ...(faq !== undefined && { faq: faq.map(({ q, a }) => ({ q, a })) }) },
    });
  }

  async findAll(includeInactive = false) {
    return this.prisma.brand.findMany({
      where: includeInactive ? {} : { isActive: true },
      include: { _count: { select: { items: true } } },
      orderBy: [{ order: 'asc' }, { name: 'asc' }],
    });
  }

  /**
   * Public brand list for the storefront: active brands that still have at
   * least one product a customer can see, each with that visible count. The
   * admin list above counts hidden products too, which would advertise brand
   * pages with nothing on them.
   */
  async findPublic() {
    const brands = await this.prisma.brand.findMany({
      where: { isActive: true, items: { some: { isActive: true } } },
      include: { _count: { select: { items: { where: { isActive: true } } } } },
      orderBy: [{ order: 'asc' }, { name: 'asc' }],
    });
    return brands.map(({ _count, ...brand }) => ({ ...brand, productCount: _count.items }));
  }

  /** Brand landing page lookup. Inactive or empty brands 404 like a missing one. */
  async findPublicBySlug(slug: string) {
    const brand = await this.prisma.brand.findFirst({
      where: { slug, isActive: true },
      include: { _count: { select: { items: { where: { isActive: true } } } } },
    });
    if (!brand || brand._count.items === 0) throw new NotFoundException('Brand not found');
    const { _count, ...rest } = brand;
    return { ...rest, productCount: _count.items };
  }

  async findOne(id: string) {
    const brand = await this.prisma.brand.findUnique({
      where: { id },
      include: { _count: { select: { items: true } } },
    });
    if (!brand) throw new NotFoundException('Brand not found');
    return brand;
  }

  async update(id: string, dto: UpdateBrandDto) {
    const brand = await this.prisma.brand.findUnique({ where: { id } });
    if (!brand) throw new NotFoundException('Brand not found');

    if (dto.name && dto.name !== brand.name) await this.assertNameFree(dto.name, id);

    const { faq, ...rest } = dto;
    const data: Record<string, unknown> = {
      ...rest,
      ...(faq !== undefined && { faq: faq.map(({ q, a }) => ({ q, a })) }),
    };
    if (dto.slug && dto.slug !== brand.slug) {
      data.slug = await this.ensureUniqueSlug(dto.slug, id);
    } else if (!dto.slug && dto.name && dto.name !== brand.name) {
      data.slug = await this.ensureUniqueSlug(this.generateSlug(dto.name), id);
    }

    return this.prisma.brand.update({ where: { id }, data });
  }

  async remove(id: string) {
    const brand = await this.prisma.brand.findUnique({ where: { id } });
    if (!brand) throw new NotFoundException('Brand not found');

    // The FK is ON DELETE SET NULL, so the database would silently unlink every
    // product instead of refusing. Losing that data must be a deliberate act:
    // unassign the items first, then delete.
    const items = await this.prisma.item.count({ where: { brandId: id } });
    if (items > 0) {
      throw new ConflictException(
        `Cannot delete "${brand.name}": ${items} item(s) still use this brand. ` +
        'Reassign or clear them first.',
      );
    }

    await this.prisma.brand.delete({ where: { id } });
    return { id, deleted: true };
  }

  /** Names are the join key used by the item backfill, so they must stay unique. */
  private async assertNameFree(name: string, exceptId?: string): Promise<void> {
    const existing = await this.prisma.brand.findFirst({
      where: { name: { equals: name.trim() } },
    });
    if (existing && existing.id !== exceptId) {
      throw new ConflictException(`A brand named "${existing.name}" already exists`);
    }
  }

  private generateSlug(name: string): string {
    const slug = name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '');
    // An Arabic-only name slugifies to nothing; every such brand would collide on ''.
    return slug || `brand-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
  }

  private async ensureUniqueSlug(baseSlug: string, exceptId?: string): Promise<string> {
    let slug = baseSlug;
    let counter = 1;
    for (;;) {
      const existing = await this.prisma.brand.findUnique({ where: { slug } });
      if (!existing || existing.id === exceptId) return slug;
      slug = `${baseSlug}-${counter}`;
      counter++;
    }
  }
}
