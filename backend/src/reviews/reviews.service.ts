import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CreateReviewDto } from "./dto/create-review.dto";

@Injectable()
export class ReviewsService {
  constructor(private prisma: PrismaService) {}

  async create(userId: string, dto: CreateReviewDto) {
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

    return review;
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
