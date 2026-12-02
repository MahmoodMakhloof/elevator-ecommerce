import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BomResolverService } from '../projects/bom/bom-resolver.service';

@Injectable()
export class AdminProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bomResolver: BomResolverService,
  ) {}

  async getAllProjects(filters: {
    status?: string;
    customerId?: string;
    search?: string;
    page: number;
    limit: number;
  }) {
    const { status, customerId, search, page, limit } = filters;

    const where: any = {};

    if (status) {
      where.status = status;
    }

    if (customerId) {
      where.installerId = customerId;
    }

    if (search) {
      where.OR = [
        { name: { contains: search } },
        { description: { contains: search } },
      ];
    }

    const [projects, total] = await Promise.all([
      this.prisma.project.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          installer: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
            },
          },
          assignedTrader: {
            select: {
              id: true,
              companyName: true,
              companySlug: true,
              phone: true,
              user: {
                select: {
                  name: true,
                  email: true,
                },
              },
            },
          },
          bomItems: {
            include: {
              item: {
                include: {
                  category: true,
                },
              },
            },
          },
          specifications: true,
        },
      }),
      this.prisma.project.count({ where }),
    ]);

    return {
      projects: projects.map((project) => ({
        id: project.id,
        name: project.name,
        description: project.description,
        status: project.status,
        buildingsCount: project.buildingsCount,
        floorsPerBuilding: project.floorsPerBuilding,
        elevatorsCount: project.elevatorsCount,
        bomConfirmedAt: project.bomConfirmedAt,
        customer: project.installer,
        assignedTrader: project.assignedTrader,
        bomItems: project.bomItems,
        specifications: project.specifications,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt,
      })),
      total,
      page,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getProjectStats() {
    const [total, draft, confirmed, ordered, cancelled] = await Promise.all([
      this.prisma.project.count(),
      this.prisma.project.count({ where: { status: 'DRAFT' } }),
      this.prisma.project.count({ where: { bomConfirmedAt: { not: null } } }),
      this.prisma.project.count({ where: { status: 'ORDERED' } }),
      this.prisma.project.count({ where: { status: 'CANCELLED' } }),
    ]);

    // `ordered` = projects awarded through the retired Montra-managed flow
    // (their orders are archived, docs/ARCHIVE.md).
    return {
      total,
      bomConfirmed: confirmed,
      byStatus: { draft, ordered, cancelled },
    };
  }

  async getProjectDetails(projectId: string) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: {
        installer: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
        assignedTrader: {
          select: {
            id: true,
            companyName: true,
            companySlug: true,
            phone: true,
            address: true,
            user: {
              select: {
                name: true,
                email: true,
              },
            },
          },
        },
        bomItems: {
          include: {
            item: {
              include: {
                category: true,
              },
            },
          },
        },
        specifications: true,
      },
    });

    if (!project) {
      throw new NotFoundException('Project not found');
    }

    const resolutions = await this.bomResolver.resolveLines(project.bomItems as any);
    const candidateIds = [...new Set([...resolutions.values()].flatMap((r) => r.candidates))];
    const names = new Map(
      (await this.prisma.item.findMany({ where: { id: { in: candidateIds } }, select: { id: true, name: true } }))
        .map((i) => [i.id, i.name]),
    );
    const bomItems = project.bomItems.map((b) => {
      const r = resolutions.get(b.id)!;
      return {
        ...b,
        resolution: {
          itemId: r.itemId,
          status: r.status,
          candidates: r.candidates.map((id) => ({ id, name: names.get(id) ?? id })),
        },
      };
    });

    return {
      id: project.id,
      name: project.name,
      description: project.description,
      status: project.status,
      buildingsCount: project.buildingsCount,
      floorsPerBuilding: project.floorsPerBuilding,
      elevatorsCount: project.elevatorsCount,
      bomConfirmedAt: project.bomConfirmedAt,
      customer: project.installer,
      assignedTrader: project.assignedTrader,
      bomItems,
      specifications: project.specifications,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    };
  }
}
