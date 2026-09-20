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
      const order = await this.prisma.order.findUnique({
        where: { id: dto.orderId },
        include: {
          subOrders: {
            include: {
              trader: true,
            },
          },
        },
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

      // Check if already reviewed
      const existingReview = await this.prisma.review.findFirst({
        where: {
          userId,
          orderId: dto.orderId,
          traderId: dto.traderId,
        },
      });

      if (existingReview) {
        throw new BadRequestException("You have already reviewed this trader for this order");
      }

      // If traderId not provided, get it from the order
      if (!dto.traderId && order.subOrders.length > 0) {
        dto.traderId = order.subOrders[0].traderId;
      }
    }

    const review = await this.prisma.review.create({
      data: {
        userId,
        ...dto,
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

    // Update item/trader rating
    if (dto.itemId) {
      await this.updateItemRating(dto.itemId);
    }
    if (dto.traderId) {
      await this.updateTraderRating(dto.traderId);
    }

    // POST /reviews is customer-only: this response used to include
    // `trader: { id, user: { name } }`, naming the exact supplier the
    // customer just reviewed. Drop the `trader` relation and strip the
    // `traderId` scalar so the confirmation never re-identifies them.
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
        // traderId (needed below to compute unreviewedTraders) is a plain
        // scalar column on SubOrder — no `trader` relation include needed,
        // and none is fetched, so there is nothing to leak or strip here.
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

    // Get existing reviews for these orders
    const orderIds = orders.map((o) => o.id);
    const existingReviews = await this.prisma.review.findMany({
      where: {
        userId,
        orderId: { in: orderIds },
      },
      select: {
        orderId: true,
        traderId: true,
      },
    });

    // Create a map of reviewed traders per order
    const reviewedMap = new Map<string, Set<string>>();
    existingReviews.forEach((review) => {
      if (!review.orderId) return;
      if (!reviewedMap.has(review.orderId)) {
        reviewedMap.set(review.orderId, new Set());
      }
      if (review.traderId) {
        reviewedMap.get(review.orderId)!.add(review.traderId);
      }
    });

    // Filter orders to show only those with unreviewed traders
    const reviewableOrders = orders
      .map((order) => {
        const reviewedTraders = reviewedMap.get(order.id) || new Set();
        const unreviewedTraders = order.subOrders.filter(
          (subOrder) => !reviewedTraders.has(subOrder.traderId)
        );

        if (unreviewedTraders.length === 0) return null;

        return {
          // Whole order goes through both strippers: subOrders still carries
          // the raw `traderId` scalar (needed above to compute
          // unreviewedTraders) plus internal cost fields
          // (internalPrice/adminMargin/commission*) — none of which may
          // reach the customer.
          ...stripInternalCostFields(stripSupplierIdentity(order)),
          // Never expose which supplier a sub-order belongs to — only that
          // one exists and is awaiting a review. subOrderId is an order-line
          // reference, not a supplier identity, and is safe to return; the
          // trader id/name that used to be here named the exact supplier.
          unreviewedTraders: unreviewedTraders.map((subOrder) => ({
            subOrderId: subOrder.id,
          })),
        };
      })
      .filter((order) => order !== null);

    return reviewableOrders;
  }

  async getOrderReviews(orderId: string) {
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
    // Same rule as everywhere else: the trader a customer reviewed is never
    // named back to them (or to any other authenticated caller reading this
    // unguarded, unscoped-by-ownership endpoint).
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
