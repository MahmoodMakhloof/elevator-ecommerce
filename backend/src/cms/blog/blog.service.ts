import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateBlogPostDto, UpdateBlogPostDto } from './dto';

@Injectable()
export class BlogService {
  constructor(private prisma: PrismaService) {}

  async create(createBlogPostDto: CreateBlogPostDto) {
    const slug = createBlogPostDto.slug || this.generateSlug(createBlogPostDto.title);

    const existing = await this.prisma.blogPost.findUnique({
      where: { slug },
    });

    if (existing) {
      throw new BadRequestException(`Blog post with slug "${slug}" already exists`);
    }

    const publishedAt = createBlogPostDto.published ? new Date() : null;

    return this.prisma.blogPost.create({
      data: {
        ...createBlogPostDto,
        slug,
        publishedAt,
      },
    });
  }

  async findAll(filters?: {
    published?: boolean;
    skip?: number;
    take?: number;
  }) {
    const { published = true, skip = 0, take = 10 } = filters || {};

    return this.prisma.blogPost.findMany({
      where: { published },
      orderBy: { publishedAt: 'desc' },
      skip,
      take,
    });
  }

  async findBySlug(slug: string) {
    const post = await this.prisma.blogPost.findUnique({
      where: { slug },
    });

    if (!post) {
      throw new NotFoundException(`Blog post with slug "${slug}" not found`);
    }

    return post;
  }

  async findById(id: string) {
    const post = await this.prisma.blogPost.findUnique({
      where: { id },
    });

    if (!post) {
      throw new NotFoundException(`Blog post with id "${id}" not found`);
    }

    return post;
  }

  async update(id: string, updateBlogPostDto: UpdateBlogPostDto) {
    const post = await this.findById(id);

    if (updateBlogPostDto.slug && updateBlogPostDto.slug !== post.slug) {
      const existing = await this.prisma.blogPost.findUnique({
        where: { slug: updateBlogPostDto.slug },
      });

      if (existing) {
        throw new BadRequestException(
          `Blog post with slug "${updateBlogPostDto.slug}" already exists`,
        );
      }
    }

    const publishedAt =
      updateBlogPostDto.published && !post.published ? new Date() : post.publishedAt;

    return this.prisma.blogPost.update({
      where: { id },
      data: {
        ...updateBlogPostDto,
        publishedAt,
      },
    });
  }

  async delete(id: string) {
    await this.findById(id);
    return this.prisma.blogPost.delete({
      where: { id },
    });
  }

  async reorder(posts: Array<{ id: string; order: number }>) {
    const updates = posts.map((p) =>
      this.prisma.blogPost.update({
        where: { id: p.id },
        data: { order: p.order },
      }),
    );

    return this.prisma.$transaction(updates);
  }

  private generateSlug(title: string): string {
    // Handle Arabic text by converting to a transliteration or use timestamp for Arabic
    const isArabic = /[\u0600-\u06FF]/.test(title);
    
    if (isArabic) {
      // For Arabic text, use timestamp + random to ensure uniqueness
      return `blog-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    }

    return title
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');
  }
}
