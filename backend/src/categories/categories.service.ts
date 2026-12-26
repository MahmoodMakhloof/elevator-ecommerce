import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CreateCategoryDto } from "./dto/create-category.dto";
import { UpdateCategoryDto } from "./dto/update-category.dto";
import { ActivityLogsService } from "../activity-logs/activity-logs.service";

@Injectable()
export class CategoriesService {
  constructor(
    private prisma: PrismaService,
    private activityLogsService: ActivityLogsService
  ) {}

  async create(dto: CreateCategoryDto, userId?: string) {
    // Generate slug if not provided
    let slug = dto.slug || this.generateSlug(dto.name);

    // Ensure slug is unique
    slug = await this.ensureUniqueSlug(slug);

    const category = await this.prisma.category.create({
      data: {
        ...dto,
        slug,
      },
    });

    // Log activity
    if (userId) {
      try {
        await this.activityLogsService.logCategoryCreated(
          category.id,
          userId,
          category.name
        );
      } catch (error) {
        console.error("Failed to log activity:", error);
      }
    }

    return category;
  }

  private generateSlug(name: string): string {
    // Handle Arabic text by using timestamp for Arabic
    const isArabic = /[\u0600-\u06FF]/.test(name);
    
    if (isArabic) {
      // For Arabic text, use timestamp + random to ensure uniqueness
      return `category-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    }

    return name
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, "") // Remove special characters
      .replace(/\s+/g, "-") // Replace spaces with hyphens
      .replace(/-+/g, "-") // Replace multiple hyphens with single hyphen
      .replace(/^-+|-+$/g, ""); // Remove leading/trailing hyphens
  }

  private async ensureUniqueSlug(baseSlug: string): Promise<string> {
    let slug = baseSlug;
    let counter = 1;

    while (true) {
      const existing = await this.prisma.category.findUnique({
        where: { slug },
      });

      if (!existing) {
        return slug;
      }

      slug = `${baseSlug}-${counter}`;
      counter++;
    }
  }

  /**
   * Counts here are storefront counts: every `_count.items` in this service is
   * filtered to `isActive: true`, so a disabled product stops being advertised
   * in the category badges as well as in the grid. The admin tree
   * (`findTree`) reports unfiltered direct counts instead.
   *
   * Roll the subtree's item counts up into the parent's `_count.items` so browse
   * views show the total across all subcategories, not just the (usually zero)
   * items sitting directly on the parent. Items live on the leaf categories, so a
   * parent on its own reports 0. The taxonomy is two levels deep, so the parent's
   * own count plus its immediate children's counts covers the whole tree.
   * Children keep their own direct counts untouched.
   */
  private rollUpItemCounts<T extends Record<string, any>>(category: T): T {
    const own: number = category._count?.items ?? 0;
    const childrenTotal: number = Array.isArray(category.children)
      ? category.children.reduce(
          (sum: number, child: any) => sum + (child?._count?.items ?? 0),
          0
        )
      : 0;
    return {
      ...category,
      _count: { ...(category._count ?? {}), items: own + childrenTotal },
    };
  }

  async findAll(includeChildren: boolean = true) {
    const categories = await this.prisma.category.findMany({
      where: { isActive: true },
      include: {
        children: includeChildren
          ? {
              where: { isActive: true },
              include: {
                _count: {
                  select: { items: { where: { isActive: true } } },
                },
              },
              orderBy: { order: "asc" },
            }
          : false,
        parent: true,
        _count: {
          select: { items: { where: { isActive: true } } },
        },
      },
      orderBy: { order: "asc" },
    });

    // Return only parent categories (no parentId) if includeChildren is true,
    // with each parent's item count rolled up across its subcategories.
    if (includeChildren) {
      return categories
        .filter((cat) => !cat.parentId)
        .map((cat) => this.rollUpItemCounts(cat));
    }

    return categories;
  }

  /**
   * Admin view of the taxonomy: every main category with its children.
   *
   * Differs from findAll/findParents in three ways that the admin needs and the
   * storefront must not have:
   *  - inactive categories are included, so they can be found and re-enabled;
   *  - item counts are DIRECT, not rolled up, so it is visible which node
   *    actually holds the products (a parent holding items directly is the bug
   *    the sub-category rule exists to stop);
   *  - counts include disabled products, so the admin can see what it is hiding.
   */
  async findTree() {
    return this.prisma.category.findMany({
      where: { parentId: null },
      include: {
        children: {
          include: {
            _count: { select: { items: true } },
          },
          orderBy: { order: "asc" },
        },
        _count: { select: { items: true } },
      },
      orderBy: { order: "asc" },
    });
  }

  async findParents() {
    const parents = await this.prisma.category.findMany({
      where: {
        isActive: true,
        parentId: null,
      },
      include: {
        children: {
          where: { isActive: true },
          include: {
            _count: {
              select: { items: { where: { isActive: true } } },
            },
          },
          orderBy: { order: "asc" },
        },
        _count: {
          select: { items: { where: { isActive: true } } },
        },
      },
      orderBy: { order: "asc" },
    });

    return parents.map((cat) => this.rollUpItemCounts(cat));
  }

  /** By id, or by its address: the apps open a shelf from a guide, which knows shelves by slug. */
  async findOne(idOrSlug: string) {
    const _count = { select: { items: { where: { isActive: true } } } };
    const include = {
      parent: true,
      children: { orderBy: { order: 'asc' as const }, include: { _count } },
      _count,
    };
    const category =
      (await this.prisma.category.findUnique({ where: { id: idOrSlug }, include })) ??
      (await this.prisma.category.findUnique({ where: { slug: idOrSlug }, include }));

    if (!category) {
      throw new NotFoundException("Category not found");
    }

    return category;
  }

  async update(id: string, dto: UpdateCategoryDto, userId?: string) {
    const category = await this.prisma.category.findUnique({
      where: { id },
    });

    if (!category) {
      throw new NotFoundException("Category not found");
    }

    // Handle slug uniqueness if slug is being updated
    let updateData: any = { ...dto };
    // isActive is managed by the service / admin workflows, not by this API.
    delete updateData.isActive;
    if (dto.slug && dto.slug !== category.slug) {
      // Ensure new slug is unique (excluding current category)
      let newSlug = dto.slug;
      let counter = 1;
      const baseSlug = newSlug;

      while (true) {
        const existing = await this.prisma.category.findUnique({
          where: { slug: newSlug },
        });

        // If slug doesn't exist or it's the current category, we're good
        if (!existing || existing.id === id) {
          break;
        }

        newSlug = `${baseSlug}-${counter}`;
        counter++;
      }

      updateData.slug = newSlug;
    } else if (!dto.slug && dto.name && dto.name !== category.name) {
      // If name changed but slug not provided, generate new slug
      const generatedSlug = this.generateSlug(dto.name);
      updateData.slug = await this.ensureUniqueSlug(generatedSlug);
    }

    const updated = await this.prisma.category.update({
      where: { id },
      data: updateData,
    });

    // Log activity
    if (userId) {
      try {
        await this.activityLogsService.logCategoryUpdated(
          id,
          userId,
          updated.name,
          { changes: Object.keys(dto) }
        );
      } catch (error) {
        console.error("Failed to log activity:", error);
      }
    }

    return updated;
  }

  async remove(id: string, userId?: string) {
    const category = await this.prisma.category.findUnique({
      where: { id },
    });

    if (!category) {
      throw new NotFoundException("Category not found");
    }

    const categoryName = category.name;

    await this.prisma.category.delete({
      where: { id },
    });

    // Log activity
    if (userId) {
      try {
        await this.activityLogsService.logCategoryDeleted(
          id,
          userId,
          categoryName
        );
      } catch (error) {
        console.error("Failed to log activity:", error);
      }
    }

    return { message: "Category deleted successfully" };
  }
}
