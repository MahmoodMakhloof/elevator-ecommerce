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
            where: { isCurrent: true },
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

  /**
   * Disintermediation signals (docs/BREAK-THE-SYSTEM-CASES.md, case 2).
   *
   * Two patterns indicate the client and/or supplier may be closing the deal
   * off-platform after the platform did the engineering/matchmaking work:
   * - A project whose offers were generated but that never converted: the
   *   client took the BOM/quotes and bought elsewhere.
   * - A supplier whose awarded project orders keep getting cancelled after
   *   their identity was revealed: a likely direct-deal pattern.
   */
  async getDisintermediationSignals(options: {
    staleDays?: number;
    minOrders?: number;
  } = {}) {
    const staleDays = Number.isFinite(options.staleDays)
      ? Math.max(0, options.staleDays!)
      : 14;
    const minOrders = Number.isFinite(options.minOrders)
      ? Math.max(1, options.minOrders!)
      : 3;
    const cutoff = new Date(Date.now() - staleDays * 24 * 60 * 60 * 1000);

    // 1) Offers generated, never converted, oldest offer past the window.
    // "Offers" here means the current generation only — a project whose
    // current offers are fresh but happens to carry an old superseded-but-
    // still-referenced offer (OffersService.clearCurrentOffers keeps those
    // around for a quote's priced trail) must not be flagged as abandoned.
    const staleProjects = await this.prisma.project.findMany({
      where: {
        status: { notIn: ['ORDERED', 'CANCELLED'] },
        projectOrders: { none: {} },
        offers: { some: { createdAt: { lt: cutoff }, isCurrent: true } },
      },
      include: {
        installer: {
          select: { id: true, name: true, email: true, phone: true },
        },
        offers: {
          where: { isCurrent: true },
          orderBy: { rank: 'asc' },
          take: 1,
          select: { totalPrice: true, currency: true, createdAt: true },
        },
        _count: { select: { offers: { where: { isCurrent: true } } } },
      },
      orderBy: { updatedAt: 'asc' },
      take: 200,
    });

    const abandonedAfterOffers = staleProjects.map((project) => ({
      projectId: project.id,
      projectName: project.name,
      status: project.status,
      customer: project.installer,
      offersCount: project._count.offers,
      bestOfferTotal: project.offers[0]?.totalPrice ?? null,
      currency: project.offers[0]?.currency ?? 'EGP',
      offersGeneratedAt: project.offers[0]?.createdAt ?? null,
      daysSinceOffers: project.offers[0]
        ? Math.floor(
            (Date.now() - project.offers[0].createdAt.getTime()) /
              (24 * 60 * 60 * 1000),
          )
        : null,
    }));

    // Same customer abandoning repeatedly = strongest BOM-harvesting signal.
    const byCustomer = new Map<string, { customer: any; count: number }>();
    for (const entry of abandonedAfterOffers) {
      const existing = byCustomer.get(entry.customer.id);
      if (existing) existing.count += 1;
      else byCustomer.set(entry.customer.id, { customer: entry.customer, count: 1 });
    }
    const repeatCustomers = Array.from(byCustomer.values())
      .filter((c) => c.count >= 2)
      .sort((a, b) => b.count - a.count);

    // 2) Post-award cancellation rate per supplier.
    const [awarded, cancelled] = await Promise.all([
      this.prisma.projectOrder.groupBy({
        by: ['traderId'],
        _count: { _all: true },
      }),
      this.prisma.projectOrder.groupBy({
        by: ['traderId'],
        where: { status: 'CANCELLED' },
        _count: { _all: true },
      }),
    ]);
    const cancelledByTrader = new Map(
      cancelled.map((row) => [row.traderId, row._count._all]),
    );
    const traderIds = awarded.map((row) => row.traderId);
    const traders = await this.prisma.traderProfile.findMany({
      where: { id: { in: traderIds } },
      select: { id: true, companyName: true, isVerified: true, rating: true },
    });
    const traderById = new Map(traders.map((t) => [t.id, t]));

    const supplierCancellationStats = awarded
      .map((row) => {
        const total = row._count._all;
        const cancelledCount = cancelledByTrader.get(row.traderId) ?? 0;
        return {
          trader: traderById.get(row.traderId) ?? { id: row.traderId },
          awardedOrders: total,
          cancelledOrders: cancelledCount,
          cancellationRate: total > 0 ? cancelledCount / total : 0,
          flagged: total >= minOrders && cancelledCount / total >= 0.3,
        };
      })
      .sort((a, b) => b.cancellationRate - a.cancellationRate);

    return {
      staleDays,
      abandonedAfterOffers,
      repeatCustomers,
      supplierCancellationStats,
      flaggedSuppliers: supplierCancellationStats.filter((s) => s.flagged),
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
          where: { isCurrent: true },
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
        // Task 19: the admin needs the full quote history (especially the
        // customer's rejection reason) to re-quote sensibly after a reject.
        // Admin-only projection — never exposed on the customer-facing
        // routes (ProjectQuotesService.toCustomerView is the only thing
        // customers ever see).
        quotes: {
          orderBy: { publishedAt: 'desc' },
          include: {
            publishedBy: { select: { name: true } },
          },
        },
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
      // Backward compatibility: `order` is the first order; composite awards
      // expose the full list in `orders`.
      order: this.mapOrderDetails(project.projectOrders[0]),
      orders: project.projectOrders.map((order) => this.mapOrderDetails(order)),
      offers: project.offers,
      quotes: project.quotes.map((quote) => this.mapQuoteDetails(quote)),
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    };
  }

  /**
   * Admin-only projection of a ProjectQuote: everything the customer-safe
   * view (ProjectQuotesService.toCustomerView) withholds, so admin can see
   * why a quote was rejected and re-price against the same offer.
   */
  private mapQuoteDetails(quote: any) {
    return {
      id: quote.id,
      offerId: quote.offerId,
      status: quote.status,
      customerPrice: quote.customerPrice,
      supplierCost: quote.supplierCost,
      deliveryDays: quote.deliveryDays,
      note: quote.note,
      rejectionReason: quote.rejectionReason,
      publishedAt: quote.publishedAt,
      publishedBy: quote.publishedBy ? { name: quote.publishedBy.name } : null,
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
