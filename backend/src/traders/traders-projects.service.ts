import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class TradersProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  async getTraderProjects(
    traderId: string,
    status?: string,
    page: number = 1,
    limit: number = 20,
  ) {
    const where: any = {
      assignedTraderId: traderId,
    };

    if (status) {
      where.status = status;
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
          bomItems: {
            include: {
              item: {
                include: {
                  category: true,
                },
              },
            },
          },
          projectOrder: {
            include: {
              items: {
                include: {
                  item: true,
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
        customer: {
          id: project.installer.id,
          name: project.installer.name,
          email: project.installer.email,
          phone: project.installer.phone,
        },
        bomItems: project.bomItems,
        specifications: project.specifications,
        order: project.projectOrder
          ? {
              id: project.projectOrder.id,
              orderNumber: project.projectOrder.orderNumber,
              total: project.projectOrder.total,
              currency: project.projectOrder.currency,
              status: project.projectOrder.status,
              paymentStatus: project.projectOrder.paymentStatus,
              items: project.projectOrder.items,
            }
          : null,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt,
      })),
      total,
      page,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getTraderProjectDetails(traderId: string, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: {
        id: projectId,
        assignedTraderId: traderId,
      },
      include: {
        installer: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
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
        projectOrder: {
          include: {
            items: {
              include: {
                item: true,
              },
            },
          },
        },
        specifications: true,
        offers: {
          where: {
            supplierId: traderId,
          },
          include: {
            items: {
              include: {
                item: true,
                bomItem: true,
              },
            },
          },
        },
      },
    });

    if (!project) {
      throw new NotFoundException('Project not found or not assigned to you');
    }

    return {
      id: project.id,
      name: project.name,
      description: project.description,
      status: project.status,
      buildingsCount: project.buildingsCount,
      floorsPerBuilding: project.floorsPerBuilding,
      elevatorsCount: project.elevatorsCount,
      bomConfirmedAt: project.bomConfirmedAt,
      customer: {
        id: project.installer.id,
        name: project.installer.name,
        email: project.installer.email,
        phone: project.installer.phone,
      },
      bomItems: project.bomItems,
      specifications: project.specifications,
      order: project.projectOrder
        ? {
            id: project.projectOrder.id,
            orderNumber: project.projectOrder.orderNumber,
            total: project.projectOrder.total,
            currency: project.projectOrder.currency,
            status: project.projectOrder.status,
            paymentStatus: project.projectOrder.paymentStatus,
            items: project.projectOrder.items,
          }
        : null,
      acceptedOffer: project.offers[0] || null,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    };
  }
}
