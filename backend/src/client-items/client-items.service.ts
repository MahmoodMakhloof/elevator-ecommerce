import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PricingEngineService } from '../pricing-engine/pricing-engine.service';

export interface ClientItemDto {
  id: string;
  name: string;
  nameAr?: string;
  description?: string;
  descriptionAr?: string;
  category: {
    id: string;
    name: string;
    nameAr?: string;
  };
  brand?: string;
  specifications?: Record<string, any>;
  images?: string[];
  // Client-visible pricing
  finalPrice: number;
  stockAvailability: {
    totalStock: number;
    lowestLeadTime: number;
    isAvailable: boolean;
  };
  // Supplier info is HIDDEN from client
}

@Injectable()
export class ClientItemsService {
  constructor(
    private prisma: PrismaService,
    private pricingEngine: PricingEngineService,
  ) {}

  async findAll(filters: {
    categoryId?: string;
    search?: string;
    page: number;
    limit: number;
    featured?: boolean;
  }): Promise<{ items: ClientItemDto[]; total: number; page: number; limit: number }> {
    const where: any = {};

    if (filters.categoryId) {
      where.categoryId = filters.categoryId;
    }

    if (filters.search) {
      // NOTE: no `mode: 'insensitive'` here — Prisma rejects it on MySQL.
      // The default utf8mb4 collation is already case-insensitive.
      where.OR = [
        { name: { contains: filters.search } },
        { nameAr: { contains: filters.search } },
        { description: { contains: filters.search } },
      ];
    }

    // For featured items, we'll get items that have supplier listings (popular items)
    let orderBy: any = { createdAt: 'desc' };
    
    if (filters.featured) {
      // Order by items with most supplier listings (most popular)
      orderBy = [
        { supplierListings: { _count: 'desc' } },
        { createdAt: 'desc' },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.item.findMany({
        where,
        include: {
          category: true,
          _count: {
            select: { supplierListings: true },
          },
        },
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
        orderBy,
      }),
      this.prisma.item.count({ where }),
    ]);

    // Get pricing for each item
    const itemsWithPricing = await Promise.all(
      items.map(async (item) => {
        try {
          const pricing = await this.pricingEngine.getItemPrice(item.id);
          return this.mapToClientDto(item, pricing);
        } catch (error) {
          // If pricing fails, return item with default values
          return this.mapToClientDto(item, {
            finalPrice: 0,
            stockAvailability: {
              totalStock: 0,
              lowestLeadTime: 999,
            },
          });
        }
      }),
    );

    return {
      items: itemsWithPricing,
      total,
      page: filters.page,
      limit: filters.limit,
    };
  }

  async findOne(itemId: string, clientId?: string): Promise<ClientItemDto> {
    const item = await this.prisma.item.findUnique({
      where: { id: itemId },
      include: {
        category: true,
      },
    });

    if (!item) {
      throw new NotFoundException('Item not found');
    }

    // Get pricing (with client context if available)
    const pricing = await this.pricingEngine.getItemPrice(itemId, clientId);

    return this.mapToClientDto(item, pricing);
  }

  /**
   * Map database item to client DTO
   * This ensures supplier data is NEVER exposed to clients
   */
  private mapToClientDto(
    item: any,
    pricing: {
      finalPrice: number;
      stockAvailability: {
        totalStock: number;
        lowestLeadTime: number;
      };
    },
  ): ClientItemDto {
    return {
      id: item.id,
      name: item.name,
      nameAr: item.nameAr,
      description: item.description,
      descriptionAr: item.descriptionAr,
      category: {
        id: item.category.id,
        name: item.category.name,
        nameAr: item.category.nameAr,
      },
      brand: item.brand,
      specifications: item.specifications as Record<string, any> | undefined,
      images: (item.images as string[]) || [],
      finalPrice: pricing.finalPrice,
      stockAvailability: {
        totalStock: pricing.stockAvailability.totalStock,
        lowestLeadTime: pricing.stockAvailability.lowestLeadTime,
        isAvailable: pricing.stockAvailability.totalStock > 0,
      },
      // Supplier info is intentionally excluded
    };
  }
}

