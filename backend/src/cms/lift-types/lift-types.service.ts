import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateLiftTypeDto, UpdateLiftTypeDto } from './dto';

@Injectable()
export class LiftTypesService {
  constructor(private prisma: PrismaService) {}

  async create(createLiftTypeDto: CreateLiftTypeDto) {
    const slug = createLiftTypeDto.slug || this.generateSlug(createLiftTypeDto.title);

    const existing = await this.prisma.liftType.findUnique({
      where: { slug },
    });

    if (existing) {
      throw new BadRequestException(`Lift type with slug "${slug}" already exists`);
    }

    return this.prisma.liftType.create({
      data: { ...createLiftTypeDto, slug },
    });
  }

  async findAll(filters?: { isActive?: boolean; skip?: number; take?: number }) {
    const { isActive = true, skip = 0, take = 10 } = filters || {};

    return this.prisma.liftType.findMany({
      where: { isActive },
      orderBy: { order: 'asc' },
      skip,
      take,
    });
  }

  async findBySlug(slug: string) {
    const liftType = await this.prisma.liftType.findUnique({
      where: { slug },
    });

    if (!liftType) {
      throw new NotFoundException(`Lift type with slug "${slug}" not found`);
    }

    return liftType;
  }

  async findById(id: string) {
    const liftType = await this.prisma.liftType.findUnique({
      where: { id },
    });

    if (!liftType) {
      throw new NotFoundException(`Lift type with id "${id}" not found`);
    }

    return liftType;
  }

  async update(id: string, updateLiftTypeDto: UpdateLiftTypeDto) {
    const liftType = await this.findById(id);

    if (updateLiftTypeDto.slug && updateLiftTypeDto.slug !== liftType.slug) {
      const existing = await this.prisma.liftType.findUnique({
        where: { slug: updateLiftTypeDto.slug },
      });

      if (existing) {
        throw new BadRequestException(
          `Lift type with slug "${updateLiftTypeDto.slug}" already exists`,
        );
      }
    }

    return this.prisma.liftType.update({
      where: { id },
      data: updateLiftTypeDto,
    });
  }

  async delete(id: string) {
    await this.findById(id);
    return this.prisma.liftType.delete({
      where: { id },
    });
  }

  async reorder(liftTypes: Array<{ id: string; order: number }>) {
    const updates = liftTypes.map((lt) =>
      this.prisma.liftType.update({
        where: { id: lt.id },
        data: { order: lt.order },
      }),
    );

    return this.prisma.$transaction(updates);
  }

  private generateSlug(title: string): string {
    // Handle Arabic text by converting to a transliteration or use timestamp for Arabic
    const isArabic = /[\u0600-\u06FF]/.test(title);
    
    if (isArabic) {
      // For Arabic text, use timestamp + random to ensure uniqueness
      return `lift-type-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    }

    return title
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');
  }
}
