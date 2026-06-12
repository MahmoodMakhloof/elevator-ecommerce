import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AdminProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  async getAllProjects(filters: {
    status?: string;
    customerId?: string;
    traderId?: string;
    search?: string;
    page: number;
    limit: number;
  }) {
    const { status, customerId, traderId, search, page, limit } = filters;

    const where: any = {};

    if (status) {
      where.status = status;
    }

    if (customerId) {
      where.installerId = customerId;
    }

    if (traderId) {
      // Composite awards assign several suppliers via project orders, so the
      // trader filter must match order membership, not assignedTraderId.
      where.projectOrders = { some: { traderId } };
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
          projectOrders: {
            orderBy: { createdAt: 'asc' },
            include: {
              items: {
                include: {
                  item: true,
                },
              },
              trader: {
                select: {
                  id: true,
                  companyName: true,
                },
              },
            },
          },
          offers: {
            include: {
              supplier: {
                select: {
                  id: true,
                  companyName: true,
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
        // Backward compatibility: `order` is the first order; composite awards
        // expose the full list in `orders`.
        order: this.mapOrderSummary(project.projectOrders[0]),
        orders: project.projectOrders.map((order) =>
          this.mapOrderSummary(order),
        ),
        offersCount: project.offers.length,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt,
      })),
      total,
      page,
      totalPages: Math.ceil(total / limit),
    };
  }

  private mapOrderSummary(order: any) {
    if (!order) return null;
    return {
      id: order.id,
      orderNumber: order.orderNumber,
      total: order.total,
      currency: order.currency,
      status: order.status,
      paymentStatus: order.paymentStatus,
      itemsCount: order.items.length,
      trader: order.trader ?? null,
      shippedAt: order.shippedAt ?? null,
      deliveredAt: order.deliveredAt ?? null,
      deliveryFailedAt: order.deliveryFailedAt ?? null,
      deliveryFailureReason: order.deliveryFailureReason ?? null,
      cancellationReason: order.cancellationReason ?? null,
      commissionRate: order.commissionRate ?? null,
      commissionAmount: order.commissionAmount ?? null,
      commissionAccrued: order.commissionAccrued ?? false,
    };
  }

  async getProjectStats() {
    const [total, draft, pendingQuotes, quoted, ordered, cancelled] =
      await Promise.all([
        this.prisma.project.count(),
        this.prisma.project.count({ where: { status: 'DRAFT' } }),
        this.prisma.project.count({ where: { status: 'PENDING_QUOTES' } }),
        this.prisma.project.count({ where: { status: 'QUOTED' } }),
        this.prisma.project.count({ where: { status: 'ORDERED' } }),
        this.prisma.project.count({ where: { status: 'CANCELLED' } }),
      ]);

    return {
      total,
      byStatus: {
        draft,
        pendingQuotes,
        quoted,
        ordered,
        cancelled,
      },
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
        projectOrders: {
          orderBy: { createdAt: 'asc' },
          include: {
            items: {
              include: {
                item: true,
              },
            },
            trader: {
              select: {
                id: true,
                companyName: true,
              },
            },
          },
        },
        offers: {
          orderBy: { rank: 'asc' },
          include: {
            supplier: {
              select: {
                id: true,
                companyName: true,
                companySlug: true,
              },
            },
            items: {
              include: {
                item: true,
                bomItem: true,
                supplier: {
                  select: {
                    id: true,
                    companyName: true,
                  },
                },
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
      bomItems: project.bomItems,
      specifications: project.specifications,
      // Backward compatibility: `order` is the first order; composite awards
      // expose the full list in `orders`.
      order: this.mapOrderDetails(project.projectOrders[0]),
      orders: project.projectOrders.map((order) => this.mapOrderDetails(order)),
      offers: project.offers,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    };
  }

  private mapOrderDetails(order: any) {
    if (!order) return null;
    return {
      id: order.id,
      orderNumber: order.orderNumber,
      total: order.total,
      currency: order.currency,
      status: order.status,
      paymentStatus: order.paymentStatus,
      items: order.items,
      trader: order.trader ?? null,
      shippedAt: order.shippedAt ?? null,
      deliveredAt: order.deliveredAt ?? null,
      deliveryFailedAt: order.deliveryFailedAt ?? null,
      deliveryFailureReason: order.deliveryFailureReason ?? null,
      cancellationReason: order.cancellationReason ?? null,
      commissionRate: order.commissionRate ?? null,
      commissionAmount: order.commissionAmount ?? null,
      commissionAccrued: order.commissionAccrued ?? false,
    };
  }
}
