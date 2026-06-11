import {
  Injectable,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class FavoritesService {
  constructor(private prisma: PrismaService) {}

  async add(userId: string, itemId: string) {
    const existing = await this.prisma.favorite.findUnique({
      where: {
        userId_itemId: {
          userId,
          itemId,
        },
      },
    });

    if (existing) {
      throw new ConflictException("Item already in favorites");
    }

    return this.prisma.favorite.create({
      data: {
        userId,
        itemId,
      },
      include: {
        item: {
          include: {
            category: true,
          },
        },
      },
    });
  }

  async remove(userId: string, itemId: string) {
    const favorite = await this.prisma.favorite.findUnique({
      where: {
        userId_itemId: {
          userId,
          itemId,
        },
      },
    });

    if (!favorite) {
      throw new NotFoundException("Favorite not found");
    }

    await this.prisma.favorite.delete({
      where: {
        userId_itemId: {
          userId,
          itemId,
        },
      },
    });

    return { message: "Removed from favorites" };
  }

  async findAll(userId: string) {
    // Supplier listings (wholesale supplierPrice, supplierId, supplier user
    // identity) are deliberately hidden from customers — see
    // ClientItemsService, which never exposes supplier internals. The
    // frontend favorites page only consumes the item's public fields.
    return this.prisma.favorite.findMany({
      where: { userId },
      include: {
        item: {
          include: {
            category: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }
}
