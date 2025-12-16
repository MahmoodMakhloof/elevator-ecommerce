import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateServiceDto, UpdateServiceDto } from './dto';

@Injectable()
export class ServicesService {
  constructor(private prisma: PrismaService) {}

  async create(createServiceDto: CreateServiceDto) {
    // Generate slug from title if not provided
    const slug = createServiceDto.slug || this.generateSlug(createServiceDto.title);

    // Check if slug already exists
    const existing = await this.prisma.service.findUnique({
      where: { slug },
    });

    if (existing) {
      throw new BadRequestException(`Service with slug "${slug}" already exists`);
    }

    return this.prisma.service.create({
      data: {
        ...createServiceDto,
        slug,
      },
    });
  }

  async findAll(filters?: { isActive?: boolean; skip?: number; take?: number }) {
    const { isActive = true, skip = 0, take = 10 } = filters || {};

    return this.prisma.service.findMany({
      where: {
        isActive,
      },
      orderBy: {
        order: 'asc',
      },
      skip,
      take,
    });
  }

  async findBySlug(slug: string) {
    const service = await this.prisma.service.findUnique({
      where: { slug },
    });

    if (!service) {
      throw new NotFoundException(`Service with slug "${slug}" not found`);
    }

    return service;
  }

  async findById(id: string) {
    const service = await this.prisma.service.findUnique({
      where: { id },
    });

    if (!service) {
      throw new NotFoundException(`Service with id "${id}" not found`);
    }

    return service;
  }

  async update(id: string, updateServiceDto: UpdateServiceDto) {
    const service = await this.findById(id);

    // If slug is being updated, check uniqueness
    if (updateServiceDto.slug && updateServiceDto.slug !== service.slug) {
      const existing = await this.prisma.service.findUnique({
        where: { slug: updateServiceDto.slug },
      });

      if (existing) {
        throw new BadRequestException(
          `Service with slug "${updateServiceDto.slug}" already exists`,
        );
      }
    }

    return this.prisma.service.update({
      where: { id },
      data: updateServiceDto,
    });
  }

  async delete(id: string) {
    await this.findById(id);

    return this.prisma.service.delete({
      where: { id },
    });
  }

  async toggleStatus(id: string) {
    const service = await this.findById(id);

    return this.prisma.service.update({
      where: { id },
      data: { isActive: !service.isActive },
    });
  }

  async reorder(services: Array<{ id: string; order: number }>) {
    const updates = services.map((s) =>
      this.prisma.service.update({
        where: { id: s.id },
        data: { order: s.order },
      }),
    );

    return this.prisma.$transaction(updates);
  }

  private generateSlug(title: string): string {
    // Handle Arabic text by converting to a transliteration or use timestamp for Arabic
    const isArabic = /[\u0600-\u06FF]/.test(title);
    
    if (isArabic) {
      // For Arabic text, use timestamp + random to ensure uniqueness
      return `service-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    }

    return title
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');
  }
}
