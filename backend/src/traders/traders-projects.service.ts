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
    // A project may be awarded to several suppliers (composite offers), so
    // membership is defined by having a ProjectOrder, not by assignedTraderId.
    const where: any = {
      projectOrders: { some: { traderId } },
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
          // Only this trader's order — other suppliers' orders on the same
          // project must not leak here.
          projectOrders: {
            where: { traderId },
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
        order: this.mapTraderOrder(project.projectOrders[0]),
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
        projectOrders: { some: { traderId } },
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
        projectOrders: {
          where: { traderId },
          include: {
            items: {
              include: {
                item: true,
              },
            },
          },
        },
        specifications: true,
        // The accepted offer as it concerns THIS supplier: their single offer,
        // or their lines of a composite offer. Other suppliers' lines/prices
        // must not be exposed.
        offers: {
          where: {
            OR: [
              { supplierId: traderId },
              { items: { some: { supplierId: traderId } } },
            ],
          },
          include: {
            items: {
              where: {
                OR: [
                  { supplierId: traderId },
                  // Legacy single-offer rows have no per-line supplier; the
                  // offer-level filter already scopes them to this trader.
                  { supplierId: null },
                ],
              },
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
      order: this.mapTraderOrder(project.projectOrders[0]),
      acceptedOffer: this.scopeOfferToTrader(project.offers[0]),
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    };
  }

  /**
   * Offer-level totals on a composite offer cover the WHOLE project; what a
   * single supplier sees must be recomputed from their own lines only.
   */
  private scopeOfferToTrader(offer: any) {
    if (!offer) return null;
    return {
      ...offer,
      totalPrice: offer.items.reduce(
        (sum: number, i: any) => sum + (i.totalPrice || 0),
        0,
      ),
      supplierTotalPrice: offer.items.reduce(
        (sum: number, i: any) =>
          sum + (i.supplierTotalPrice ?? i.totalPrice ?? 0),
        0,
      ),
    };
  }

  private mapTraderOrder(projectOrder: any) {
    if (!projectOrder) return null;
    return {
      id: projectOrder.id,
      orderNumber: projectOrder.orderNumber,
      total: projectOrder.total,
      currency: projectOrder.currency,
      status: projectOrder.status,
      paymentStatus: projectOrder.paymentStatus,
      items: projectOrder.items,
    };
  }
}
