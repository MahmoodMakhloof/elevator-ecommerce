import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateReviewDto } from './dto/create-review.dto';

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

    // Update product/trader rating
    if (dto.productId) {
      await this.updateProductRating(dto.productId);
    }
    if (dto.traderId) {
      await this.updateTraderRating(dto.traderId);
    }

    return review;
  }

  private async updateProductRating(productId: string) {
    const reviews = await this.prisma.review.findMany({
      where: { productId },
      select: { rating: true },
    });

    const avgRating = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;

    await this.prisma.product.update({
      where: { id: productId },
      data: {
        rating: avgRating,
        numReviews: reviews.length,
      },
    });
  }

  private async updateTraderRating(traderId: string) {
    const reviews = await this.prisma.review.findMany({
      where: { traderId },
      select: { rating: true },
    });

    const avgRating = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;

    await this.prisma.traderProfile.update({
      where: { id: traderId },
      data: { rating: avgRating },
    });
  }
}

