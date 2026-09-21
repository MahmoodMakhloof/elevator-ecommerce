import { Injectable, BadRequestException, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CreateReviewDto } from "./dto/create-review.dto";
import { stripSupplierIdentity, stripInternalCostFields } from "../common/supplier-privacy";

@Injectable()
export class ReviewsService {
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
          include: { subOrders: { select: { traderId: true } } },
        });

        if (!order) {
          throw new NotFoundException("Order not found");
        }

        if (order.userId !== userId) {
          throw new BadRequestException("You can only review your own orders");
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
        // the customer just never sees or picks the recipient. An order
        // with no fulfilling trader on record (shouldn't happen for a
        // DELIVERED order, but not impossible) still gets exactly one
        // Review row with traderId null, so the "reviewed once" rule
        // above holds either way.
        const traderIds = Array.from(
          new Set(
            order.subOrders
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
      const ratedTraderIds = new Set(
        created.map((r) => r.traderId).filter((id): id is string => !!id),
      );
      for (const traderId of ratedTraderIds) {
        await this.updateTraderRating(traderId);
      }

      // POST /reviews is customer-only: this response used to include
      // `trader: { id, user: { name } }`, naming the exact supplier the
      // customer just reviewed. Drop the `trader` relation and strip the
      // `traderId` scalar so the confirmation never re-identifies them.
      return stripSupplierIdentity(created[0] ?? null);
    }

    const review = await this.prisma.review.create({
      data: {
        userId,
        itemId: dto.itemId,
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

    // Update item rating
    if (dto.itemId) {
      await this.updateItemRating(dto.itemId);
    }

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

    return stripSupplierIdentity(reviews);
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
