import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, BlogStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBlogPostDto } from './dto/create-blog-post.dto';
import { UpdateBlogPostDto } from './dto/update-blog-post.dto';
import { CreateBlogCategoryDto } from './dto/create-blog-category.dto';
import { UpdateBlogCategoryDto } from './dto/update-blog-category.dto';
import { slugify, sanitizeBlogHtml } from './blog-content.util';

@Injectable()
export class BlogsService {
  constructor(private prisma: PrismaService) {}

  /** Generate a unique slug for the given model, ignoring a record by id (for updates). */
  private async uniqueSlug(
    model: 'blogPost' | 'blogCategory',
    desired: string,
    ignoreId?: string,
  ): Promise<string> {
    const base = slugify(desired);
    let slug = base;
    let n = 1;
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const existing = await (this.prisma[model] as any).findUnique({
        where: { slug },
      });
      if (!existing || existing.id === ignoreId) return slug;
      n += 1;
      slug = `${base}-${n}`;
    }
  }

  // ----------------------------------------------------------------- posts
  async createPost(dto: CreateBlogPostDto) {
    const slug = await this.uniqueSlug('blogPost', dto.slug || dto.title);
    const status = dto.status ?? BlogStatus.DRAFT;
    const publishedAt = dto.publishedAt
      ? new Date(dto.publishedAt)
      : status === BlogStatus.PUBLISHED
        ? new Date()
        : null;

    return this.prisma.blogPost.create({
      data: {
        slug,
        title: dto.title,
        titleAr: dto.titleAr,
        excerpt: dto.excerpt,
        excerptAr: dto.excerptAr,
        content: sanitizeBlogHtml(dto.content),
        contentAr: dto.contentAr ? sanitizeBlogHtml(dto.contentAr) : null,
        coverImage: dto.coverImage,
        author: dto.author,
        metaTitle: dto.metaTitle,
        metaTitleAr: dto.metaTitleAr,
        metaDescription: dto.metaDescription,
        metaDescriptionAr: dto.metaDescriptionAr,
        categoryId: dto.categoryId || null,
        isFeatured: dto.isFeatured ?? false,
        status,
        publishedAt,
      },
      include: { category: true },
    });
  }

  async findAllPublic(params: {
    categorySlug?: string;
    featured?: boolean;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(50, Math.max(1, params.limit || 9));
    const where: Prisma.BlogPostWhereInput = {
      status: BlogStatus.PUBLISHED,
      ...(params.featured ? { isFeatured: true } : {}),
      ...(params.categorySlug ? { category: { slug: params.categorySlug } } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.blogPost.findMany({
        where,
        include: { category: true },
        orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.blogPost.count({ where }),
    ]);
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  async findBySlugPublic(slug: string) {
    const post = await this.prisma.blogPost.findFirst({
      where: { slug, status: BlogStatus.PUBLISHED },
      include: { category: true },
    });
    if (!post) throw new NotFoundException('Blog post not found');
    return post;
  }

  async findAllAdmin(params: { status?: BlogStatus; page?: number; limit?: number }) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(100, Math.max(1, params.limit || 20));
    const where: Prisma.BlogPostWhereInput = params.status ? { status: params.status } : {};
    const [items, total] = await Promise.all([
      this.prisma.blogPost.findMany({
        where,
        include: { category: true },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.blogPost.count({ where }),
    ]);
    return { items, total, page, limit, pages: Math.ceil(total / limit) };
  }

  async findOneAdmin(id: string) {
    const post = await this.prisma.blogPost.findUnique({
      where: { id },
      include: { category: true },
    });
    if (!post) throw new NotFoundException('Blog post not found');
    return post;
  }

  async updatePost(id: string, dto: UpdateBlogPostDto) {
    const existing = await this.findOneAdmin(id);

    const data: Prisma.BlogPostUpdateInput = {
      title: dto.title,
      titleAr: dto.titleAr,
      excerpt: dto.excerpt,
      excerptAr: dto.excerptAr,
      coverImage: dto.coverImage,
      author: dto.author,
      metaTitle: dto.metaTitle,
      metaTitleAr: dto.metaTitleAr,
      metaDescription: dto.metaDescription,
      metaDescriptionAr: dto.metaDescriptionAr,
      isFeatured: dto.isFeatured,
      status: dto.status,
    };

    if (dto.slug !== undefined || dto.title !== undefined) {
      data.slug = await this.uniqueSlug('blogPost', dto.slug || dto.title || existing.title, id);
    }
    if (dto.content !== undefined) data.content = sanitizeBlogHtml(dto.content);
    if (dto.contentAr !== undefined) {
      data.contentAr = dto.contentAr ? sanitizeBlogHtml(dto.contentAr) : null;
    }
    if (dto.categoryId !== undefined) {
      data.category = dto.categoryId
        ? { connect: { id: dto.categoryId } }
        : { disconnect: true };
    }
    if (dto.publishedAt !== undefined) {
      data.publishedAt = dto.publishedAt ? new Date(dto.publishedAt) : null;
    } else if (dto.status === BlogStatus.PUBLISHED && !existing.publishedAt) {
      data.publishedAt = new Date();
    }

    return this.prisma.blogPost.update({
      where: { id },
      data,
      include: { category: true },
    });
  }

  async removePost(id: string) {
    await this.findOneAdmin(id);
    await this.prisma.blogPost.delete({ where: { id } });
    return { message: 'Blog post deleted successfully' };
  }

  // ------------------------------------------------------------ categories
  async createCategory(dto: CreateBlogCategoryDto) {
    const slug = await this.uniqueSlug('blogCategory', dto.slug || dto.name);
    return this.prisma.blogCategory.create({
      data: {
        name: dto.name,
        nameAr: dto.nameAr,
        slug,
        order: dto.order ?? 0,
        isActive: dto.isActive ?? true,
      },
    });
  }

  async findCategories(activeOnly = false) {
    return this.prisma.blogCategory.findMany({
      where: activeOnly ? { isActive: true } : {},
      orderBy: [{ order: 'asc' }, { name: 'asc' }],
    });
  }

  async updateCategory(id: string, dto: UpdateBlogCategoryDto) {
    const existing = await this.prisma.blogCategory.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Blog category not found');

    const data: Prisma.BlogCategoryUpdateInput = {
      name: dto.name,
      nameAr: dto.nameAr,
      order: dto.order,
      isActive: dto.isActive,
    };
    if (dto.slug !== undefined || dto.name !== undefined) {
      data.slug = await this.uniqueSlug('blogCategory', dto.slug || dto.name || existing.name, id);
    }

    return this.prisma.blogCategory.update({ where: { id }, data });
  }

  async removeCategory(id: string) {
    const existing = await this.prisma.blogCategory.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Blog category not found');
    await this.prisma.blogCategory.delete({ where: { id } });
    return { message: 'Blog category deleted successfully' };
  }
}
