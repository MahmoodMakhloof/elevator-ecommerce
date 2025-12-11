import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreatePortfolioDto, UpdatePortfolioDto } from './dto';

@Injectable()
export class PortfolioService {
  constructor(private prisma: PrismaService) {}

  async create(createPortfolioDto: CreatePortfolioDto) {
    const slug = createPortfolioDto.slug || this.generateSlug(createPortfolioDto.title);

    const existing = await this.prisma.portfolioProject.findUnique({
      where: { slug },
    });

    if (existing) {
      throw new BadRequestException(`Portfolio project with slug "${slug}" already exists`);
    }

    return this.prisma.portfolioProject.create({
      data: { ...createPortfolioDto, slug },
    });
  }

  async findAll(filters?: { isActive?: boolean; skip?: number; take?: number }) {
    const { isActive = true, skip = 0, take = 10 } = filters || {};

    return this.prisma.portfolioProject.findMany({
      where: { isActive },
      orderBy: { order: 'asc' },
      skip,
      take,
    });
  }

  async findBySlug(slug: string) {
    const project = await this.prisma.portfolioProject.findUnique({
      where: { slug },
    });

    if (!project) {
      throw new NotFoundException(`Portfolio project with slug "${slug}" not found`);
    }

    return project;
  }

  async findById(id: string) {
    const project = await this.prisma.portfolioProject.findUnique({
      where: { id },
    });

    if (!project) {
      throw new NotFoundException(`Portfolio project with id "${id}" not found`);
    }

    return project;
  }

  async update(id: string, updatePortfolioDto: UpdatePortfolioDto) {
    const project = await this.findById(id);

    if (updatePortfolioDto.slug && updatePortfolioDto.slug !== project.slug) {
      const existing = await this.prisma.portfolioProject.findUnique({
        where: { slug: updatePortfolioDto.slug },
      });

      if (existing) {
        throw new BadRequestException(
          `Portfolio project with slug "${updatePortfolioDto.slug}" already exists`,
        );
      }
    }

    return this.prisma.portfolioProject.update({
      where: { id },
      data: updatePortfolioDto,
    });
  }

  async delete(id: string) {
    await this.findById(id);
    return this.prisma.portfolioProject.delete({
      where: { id },
    });
  }

  async reorder(projects: Array<{ id: string; order: number }>) {
    const updates = projects.map((p) =>
      this.prisma.portfolioProject.update({
        where: { id: p.id },
        data: { order: p.order },
      }),
    );

    return this.prisma.$transaction(updates);
  }

  private generateSlug(title: string): string {
    return title
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');
  }
}
