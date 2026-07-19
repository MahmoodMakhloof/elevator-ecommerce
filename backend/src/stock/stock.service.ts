import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { toNumber } from '../common/money.util';

export interface StockSummaryItem {
  itemId: string;
  itemName: string;
  itemNameAr?: string;
  categoryId: string;
  categoryName: string;
  brand?: string;
  images?: string[];
  minStock: number;
  totalStock: number;
  availableStock: number; // totalStock - reservedStock
  averageSupplierPrice: number;
  traderCount: number;
  status: 'EMPTY' | 'LOW' | 'OK';
}

@Injectable()
export class StockService {
  constructor(private prisma: PrismaService) {}

  async getStockSummary(filters?: {
    search?: string;
    categoryId?: string;
    status?: 'EMPTY' | 'LOW' | 'OK';
  }): Promise<StockSummaryItem[]> {
    // Build where clause for items
    const itemWhere: any = {};
    if (filters?.search) {
      const searchLower = filters.search.toLowerCase();
      itemWhere.OR = [
        { name: { contains: filters.search } },
        { nameAr: { contains: filters.search } },
        { brand: { contains: filters.search } },
      ];
    }
    if (filters?.categoryId) {
      itemWhere.categoryId = filters.categoryId;
    }

    // Fetch all items with their supplier listings
    const items = await this.prisma.item.findMany({
      where: itemWhere,
      include: {
        category: true,
        supplierListings: {
          where: {
            status: 'ACTIVE',
          },
          include: {
            supplier: true,
          },
        },
      },
      orderBy: {
        name: 'asc',
      },
    });

    // Aggregate stock data for each item
    const summaries: StockSummaryItem[] = items.map((item) => {
      const activeListings = item.supplierListings.filter(
        (listing) => listing.status === 'ACTIVE',
      );

      // Calculate totals
      const totalStock = activeListings.reduce(
        (sum, listing) => sum + listing.stock,
        0,
      );
      const totalReservedStock = activeListings.reduce(
        (sum, listing) => sum + listing.reservedStock,
        0,
      );
      const availableStock = totalStock - totalReservedStock;

      // Calculate average supplier price
      const prices = activeListings
        .filter((l) => toNumber(l.supplierPrice) > 0)
        .map((l) => toNumber(l.supplierPrice));

      let averageSupplierPrice = 0;

      if (prices.length > 0) {
        averageSupplierPrice =
          prices.reduce((sum, p) => sum + p, 0) / prices.length;
      }

      // Determine status
      let status: 'EMPTY' | 'LOW' | 'OK';
      if (totalStock === 0) {
        status = 'EMPTY';
      } else if (totalStock < item.minStock) {
        status = 'LOW';
      } else {
        status = 'OK';
      }

      return {
        itemId: item.id,
        itemName: item.name,
        itemNameAr: item.nameAr || undefined,
        categoryId: item.categoryId,
        categoryName: item.category.name,
        brand: item.brand || undefined,
        images: item.images ? (item.images as string[]) : undefined,
        minStock: item.minStock,
        totalStock,
        availableStock,
        averageSupplierPrice: Math.round(averageSupplierPrice * 100) / 100,
        traderCount: activeListings.length,
        status,
      };
    });

    // Apply status filter if provided
    if (filters?.status) {
      return summaries.filter((s) => s.status === filters.status);
    }

    return summaries;
  }
}

