import { Injectable, BadRequestException, Logger, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CreateReviewDto } from "./dto/create-review.dto";
import { stripSupplierIdentity, stripInternalCostFields } from "../common/supplier-privacy";
import { buildPublicSummary, PublicReviewSummary } from "./review-request.util";

@Injectable()
export class ReviewsService {
  private readonly logger = new Logger(ReviewsService.name);

  constructor(private prisma: PrismaService) {}

  async create(userId: string, dto: CreateReviewDto) {
    // If orderId is provided, validate that the order is delivered and belongs to the user
    if (dto.orderId) {
      const orderId = dto.orderId;

      // Lock the order row before re-checking anything, then do the
      // duplicate check and every Review insert inside the same
      // transaction. Without this, two simultaneous submissions for the
      // same order can both pass the pre-flight "not reviewed yet" read
      // and each fan out their own full set of Review rows — the Review
      // model has no unique constraint on (userId, orderId) to catch that
      // at the DB level. Same lock-then-recheck idiom as
      // ProjectsService.revertToDraft / ProjectQuotesService.publish
      // (SELECT ... FOR UPDATE inside the transaction, re-verify what the
      // pre-flight read decided, only then write).
      const created = await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`;

        const order = await tx.order.findUnique({
          where: { id: orderId },
          include: { subOrders: { select: { traderId: true, status: true } } },
        });

        // Someone else's order answers exactly like a missing one — a
        // distinct 400 would confirm the order id exists.
        if (!order || order.userId !== userId) {
          throw new NotFoundException("Order not found");
        }

        if (order.status !== "DELIVERED") {
          throw new BadRequestException("You can only review delivered orders");
        }

        // One Montra review per order, for this user — never per trader.
        // The customer never named a supplier, so there is nothing
        // per-trader left for them to target a second time.
        const existing = await tx.review.findFirst({
          where: { userId, orderId },
        });
        if (existing) {
          throw new BadRequestException("لقد قيّمت هذا الطلب بالفعل");
        }

        // The customer rates one Montra experience; the score still fans
        // out to every supplier that fulfilled part of the order, because
        // that rating is an internal signal admin uses when awarding —
        // the customer just never sees or picks the recipient. Only a
        // sub-order that actually fulfilled gets rated: deriveOrderStatus
        // (sub-orders/order-status.util.ts) only counts status ===
        // DELIVERED toward the order-level DELIVERED status (REJECTED and
        // CANCELLED sub-orders are excluded outright, and CASH_RECEIVED is
        // a deprecated status current code never assigns and that function
        // never treats as "delivered" either) — so "fulfilled" here means
        // exactly the same DELIVERED filter. Without it, a trader whose
        // sub-order was rejected/cancelled and reassigned to someone else
        // would still receive the customer's score for work they never
        // did. An order with no DELIVERED sub-order on record (shouldn't
        // happen once order.status itself is DELIVERED, but not
        // impossible) still gets exactly one Review row with traderId
        // null, so the "reviewed once" rule above holds either way.
        const traderIds = Array.from(
          new Set(
            order.subOrders
              .filter((so) => so.status === "DELIVERED")
              .map((so) => so.traderId)
              .filter((id): id is string => !!id),
          ),
        );
        const targets: (string | null)[] = traderIds.length > 0 ? traderIds : [null];

        const rows = [];
        for (const traderId of targets) {
          rows.push(
            await tx.review.create({
              data: {
                userId,
                orderId,
                traderId,
                rating: dto.rating,
                comment: dto.comment ?? null,
                // Order reviews are verified purchases by construction:
                // the order is this customer's and DELIVERED.
                isVerified: true,
              },
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                  },
                },
              },
            }),
          );
        }
        return rows;
      });

      // Rating aggregates update AFTER the transaction commits, not
      // inside it: the Review rows are the record of what the customer
      // said, and a failure recomputing a trader's average (e.g. a
      // concurrent trader delete) must never silently roll back a review
      // that already landed. Same reasoning as everywhere else in this
      // codebase that writes a fact first and reconciles a derived
      // aggregate after.
      //
      // Each update is individually try/caught: the review is already
      // committed by this point, so a rating-recompute failure must never
      // turn into a 500 for the customer (whose retry would then just hit
      // "already reviewed") — and one trader's failure must not stop the
      // rest from being attempted. A stale aggregate can be reconciled
      // later; a lost/duplicated review record cannot.
      const ratedTraderIds = new Set(
        created.map((r) => r.traderId).filter((id): id is string => !!id),
      );
      for (const traderId of ratedTraderIds) {
        try {
          await this.updateTraderRating(traderId);
        } catch (err) {
          this.logger.warn(
            `Failed to update trader rating for trader ${traderId} after review commit on order ${orderId}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        }
      }

      // POST /reviews is customer-only: this response used to include
      // `trader: { id, user: { name } }`, naming the exact supplier the
      // customer just reviewed. Drop the `trader` relation and strip the
      // `traderId` scalar so the confirmation never re-identifies them.
      return stripSupplierIdentity(created[0] ?? null);
    }

    // Item review (no order). Only someone who actually received the item
    // may rate it, and only once — otherwise anyone could post unlimited
    // ratings on any product and move its public average at will.
    const itemId = dto.itemId;
    if (!itemId) {
      throw new BadRequestException("orderId or itemId is required");
    }

    const review = await this.prisma.$transaction(async (tx) => {
      // Serialize this customer's review writes so two simultaneous
      // submissions cannot both pass the "not reviewed yet" check below.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;

      const deliveredWithItem = await tx.order.findFirst({
        where: { userId, status: "DELIVERED", orderItems: { some: { itemId } } },
        select: { id: true },
      });
      if (!deliveredWithItem) {
        throw new BadRequestException("You can only review items from your delivered orders");
      }

      const existing = await tx.review.findFirst({
        where: { userId, itemId },
        select: { id: true },
      });
      if (existing) {
        throw new BadRequestException("لقد قيّمت هذا المنتج بالفعل");
      }

      return tx.review.create({
        data: {
          userId,
          itemId,
          rating: dto.rating,
          comment: dto.comment ?? null,
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      });
    });

    // Update item rating
    await this.updateItemRating(itemId);

    return stripSupplierIdentity(review);
  }

  async getReviewableOrders(userId: string) {
    // Get all delivered orders for this user
    const orders = await this.prisma.order.findMany({
      where: {
        userId,
        status: "DELIVERED",
      },
      include: {
        subOrders: true,
        orderItems: {
          include: {
            item: {
              select: {
                id: true,
                name: true,
                nameAr: true,
              },
            },
          },
        },
      },
      orderBy: {
        updatedAt: "desc",
      },
    });

    // One review per order now (never per trader), so "reviewable" is
    // just "no Review row yet for this user+order" — no per-trader
    // grouping, and nothing to list per sub-order either: the customer
    // never named a trader to begin with.
    const orderIds = orders.map((o) => o.id);
    const reviewedOrderIds = new Set(
      (
        await this.prisma.review.findMany({
          where: {
            userId,
            orderId: { in: orderIds },
          },
          select: {
            orderId: true,
          },
        })
      ).map((r) => r.orderId),
    );

    const reviewableOrders = orders.filter((order) => !reviewedOrderIds.has(order.id));

    // Whole order goes through both strippers: subOrders still carries the
    // raw `traderId` scalar plus internal cost fields
    // (internalPrice/adminMargin/commission*) — none of which may reach
    // the customer.
    return stripInternalCostFields(stripSupplierIdentity(reviewableOrders));
  }

  async getOrderReviews(orderId: string, userId: string, userRole: string) {
    const reviews = await this.prisma.review.findMany({
      where: { orderId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    // Admin keeps the full internal signal — which trader earned which
    // score — because that's the whole point of still writing per-trader
    // Review rows under the hood. Everyone else is scoped to their own
    // order and never sees supplier identity: this closes the
    // pre-existing hole where any authenticated user (not just the
    // order's own customer) could read any order's reviews.
    if (userRole === "ADMIN") {
      return reviews;
    }

    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: { userId: true },
    });
    if (!order || order.userId !== userId) {
      return [];
    }

    // The N fanned-out rows behind one order review are an internal
    // implementation detail (one per fulfilling trader) — showing all N
    // to the customer would repeat their own comment N times and let the
    // row count reveal exactly how many suppliers fulfilled the order,
    // which is itself supplier-identifying information. Collapse to the
    // single review the customer actually submitted (any row carries the
    // same rating/comment/createdAt; `reviews` is already ordered newest
    // first, so `[0]` is that submission), in a single-element array so
    // the response shape (array) matches what this endpoint always
    // returns for other callers/roles.
    if (reviews.length === 0) return [];
    const [{ id, rating, comment, createdAt, user }] = reviews;
    return [{ id, rating, comment, createdAt, user }];
  }

  /**
   * Public "Montra rating": one entry per order review (the fanned-out
   * per-supplier rows are collapsed), admin-hidden reviews excluded. Returns
   * only rating/comment/date, a "first name + initial" and the governorate —
   * never a supplier, trader id, item or order id.
   */
  async getPublicSummary(): Promise<PublicReviewSummary> {
    const rows = await this.prisma.review.findMany({
      where: { orderId: { not: null }, isPublic: true, order: { status: "DELIVERED" } },
      orderBy: { createdAt: "desc" },
      take: 5000,
      select: {
        orderId: true,
        rating: true,
        comment: true,
        createdAt: true,
        user: { select: { name: true, anonymizedAt: true } },
        order: { select: { shippingAddress: true } },
      },
    });
    return buildPublicSummary(
      rows.map((r) => ({
        orderId: r.orderId,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt,
        userName: r.user?.name ?? null,
        userAnonymized: !!r.user?.anonymizedAt,
        shippingAddress: r.order?.shippingAddress ?? null,
      })),
    );
  }

  /** Admin moderation list: one row per order review, newest first. */
  async adminListOrderReviews(page = 1, limit = 20) {
    const take = Math.min(Math.max(Math.trunc(limit) || 20, 1), 100);
    const skip = (Math.max(Math.trunc(page) || 1, 1) - 1) * take;
    const groups = await this.prisma.review.groupBy({
      by: ["orderId"],
      where: { orderId: { not: null } },
      _max: { createdAt: true },
      orderBy: { _max: { createdAt: "desc" } },
    });
    const total = groups.length;
    const pageIds = groups.slice(skip, skip + take).map((g) => g.orderId as string);
    const rows = await this.prisma.review.findMany({
      where: { orderId: { in: pageIds } },
      orderBy: { createdAt: "desc" },
      select: {
        orderId: true,
        rating: true,
        comment: true,
        isPublic: true,
        createdAt: true,
        user: { select: { id: true, name: true } },
        order: { select: { orderNumber: true } },
      },
    });
    const byOrder = new Map<string, (typeof rows)[number]>();
    for (const r of rows) if (r.orderId && !byOrder.has(r.orderId)) byOrder.set(r.orderId, r);
    const items = pageIds
      .map((id) => byOrder.get(id))
      .filter((r): r is (typeof rows)[number] => !!r)
      .map((r) => ({
        orderId: r.orderId,
        orderNumber: r.order?.orderNumber ?? null,
        customerName: r.user?.name ?? null,
        customerId: r.user?.id ?? null,
        rating: r.rating,
        comment: r.comment,
        isPublic: r.isPublic,
        createdAt: r.createdAt,
      }));
    return { items, total, page: Math.floor(skip / take) + 1, limit: take };
  }

  /** Show/hide an order review publicly (all its fanned-out rows at once). */
  async setOrderReviewVisibility(orderId: string, isPublic: boolean) {
    const res = await this.prisma.review.updateMany({ where: { orderId }, data: { isPublic } });
    if (res.count === 0) throw new NotFoundException("Review not found");
    return { orderId, isPublic };
  }

  /**
   * Open-market reviews (rating a trader after contacting them), newest first,
   * with the request and trader they belong to. `hidden`: only hidden / only visible.
   */
  async adminListMarketReviews(q: { page?: number; limit?: number; hidden?: boolean; countryCode?: string }) {
    const take = Math.min(Math.max(Math.trunc(q.limit ?? 20) || 20, 1), 100);
    const page = Math.max(Math.trunc(q.page ?? 1) || 1, 1);
    const where = {
      partOfferId: { not: null },
      ...(q.hidden === undefined ? {} : { isPublic: !q.hidden }),
      ...(q.countryCode ? { partOffer: { request: { countryCode: q.countryCode } } } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.review.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * take,
        take,
        select: {
          id: true,
          rating: true,
          comment: true,
          isPublic: true,
          createdAt: true,
          user: { select: { id: true, name: true, loginPhone: true } },
          trader: { select: { id: true, companyName: true, rating: true, countryCode: true } },
          partOffer: {
            select: {
              id: true,
              request: { select: { id: true, reference: true, title: true, countryCode: true } },
            },
          },
        },
      }),
      this.prisma.review.count({ where }),
    ]);
    // «صفقة مؤكدة» (COMPLETE-MARKET): the customer confirmed buying from this trader (market_deals).
    const pairs = rows.filter((r) => r.user && r.trader);
    const deals = pairs.length
      ? await this.prisma.marketDeal.findMany({
          where: { outcome: "BOUGHT", OR: pairs.map((r) => ({ userId: r.user!.id, traderId: r.trader!.id })) },
          select: { userId: true, traderId: true },
        })
      : [];
    const confirmed = new Set(deals.map((d) => `${d.userId}:${d.traderId}`));
    return { items: rows.map((r) => ({ ...r, confirmedDeal: !!r.user && !!r.trader && confirmed.has(`${r.user.id}:${r.trader.id}`) })), total, page, limit: take };
  }

  private async updateItemRating(itemId: string) {
    const reviews = await this.prisma.review.findMany({
      where: { itemId },
      select: { rating: true },
    });

    if (reviews.length === 0) return;

    const avgRating =
      reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;

    // Note: Items don't store their own rating,
    // this is calculated dynamically from reviews
    // Future: Could store aggregated rating on Item model if needed
  }

  private async updateTraderRating(traderId: string) {
    const reviews = await this.prisma.review.findMany({
      where: { traderId },
      select: { rating: true },
    });

    const avgRating =
      reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;

    await this.prisma.traderProfile.update({
      where: { id: traderId },
      data: { rating: avgRating },
    });
  }
}
