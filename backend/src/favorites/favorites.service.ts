import {
  Injectable,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { ClientItemsService } from "../client-items/client-items.service";

@Injectable()
export class FavoritesService {
  constructor(
    private prisma: PrismaService,
    private clientItems: ClientItemsService,
  ) {}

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
    // ClientItemsService, which never exposes supplier internals.
    const favorites = await this.prisma.favorite.findMany({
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

    // The raw item row carries no finalPrice/stockAvailability — those are
    // computed by the pricing engine. Without enrichment the favorites grid
    // renders every saved item as "Out of Stock" / EGP 0 even when it is in
    // stock and orderable on its detail page. Funnel each item through the
    // same client DTO mapping the catalog uses.
    return Promise.all(
      favorites.map(async (favorite) => ({
        ...favorite,
        // userId: a verified pro sees their pro price here too (the pro type
        // is cached per user, so this is no extra query per item).
        item: await this.clientItems.enrichItem(favorite.item, userId),
      })),
    );
  }
}
