import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { stripBomInternals } from '../projects/project-privacy';

@Injectable()
export class TradersProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  async getTraderProjects(
    traderId: string,
    status?: string,
    page: number = 1,
    limit: number = 20,
  ) {
    page = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
    limit = Number.isFinite(limit) && limit > 0 ? Math.min(100, Math.floor(limit)) : 20;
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

    const data = projects.map((project) => {
      const order = project.projectOrders[0];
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
        // Only the BOM lines this supplier fulfils — not the whole project.
        bomItems: this.filterBomItemsForTrader(project.bomItems, order),
        specifications: project.specifications,
        order: this.mapTraderOrder(order),
        createdAt: project.createdAt,
        updatedAt: project.updatedAt,
      };
    });

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      /** @deprecated use `data` */
      projects: data,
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
      bomItems: this.filterBomItemsForTrader(project.bomItems, project.projectOrders[0]),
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
      // The line's BOM row carries Montra's alternative candidate list and the
      // customer's pin flag — never shown to suppliers.
      items: (offer.items ?? []).map((i: any) => ({
        ...i,
        bomItem: stripBomInternals(i.bomItem),
      })),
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

  /**
   * BOM lines belonging to this supplier's order: matched by the order line's
   * bomItemId; legacy order lines without bomItemId fall back to itemId.
   */
  private filterBomItemsForTrader(bomItems: any[], projectOrder: any) {
    if (!projectOrder) return [];
    const lines: any[] = projectOrder.items ?? [];
    const bomIds = new Set(lines.map((l) => l.bomItemId).filter(Boolean));
    const legacyItemIds = new Set(lines.filter((l) => !l.bomItemId).map((l) => l.itemId));
    return (bomItems ?? [])
      .filter((b) => bomIds.has(b.id) || (b.itemId && legacyItemIds.has(b.itemId)))
      // Suppliers must not see Montra's alternative candidate list.
      .map(stripBomInternals);
  }

  private mapTraderOrder(projectOrder: any) {
    if (!projectOrder) return null;
    const items: any[] = projectOrder.items ?? [];
    const failure = projectOrder.deliveryFailureReason as
      | { reason?: string; notes?: string }
      | string
      | null
      | undefined;
    const deliveryFailureReason =
      failure == null
        ? null
        : typeof failure === 'string'
          ? failure
          : [failure.reason, failure.notes].filter(Boolean).join(' — ') || null;
    return {
      id: projectOrder.id,
      orderNumber: projectOrder.orderNumber,
      // Supplier-price total of this supplier's own lines. ProjectOrder.total
      // is the marked-up customer total and would reveal the platform margin.
      total: items.reduce((sum, i) => sum + Number(i.totalPrice ?? 0), 0),
      currency: projectOrder.currency,
      status: projectOrder.status,
      paymentStatus: projectOrder.paymentStatus,
      shippedAt: projectOrder.shippedAt ?? null,
      deliveredAt: projectOrder.deliveredAt ?? null,
      deliveryFailedAt: projectOrder.deliveryFailedAt ?? null,
      deliveryFailureReason,
      cancellationReason: projectOrder.cancellationReason ?? null,
      itemsCount: items.length,
      items,
    };
  }
}
