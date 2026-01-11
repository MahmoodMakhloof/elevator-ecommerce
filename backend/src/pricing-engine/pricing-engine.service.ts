import { Injectable, BadRequestException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

export interface PricingContext {
  itemId: string;
  clientId?: string;
  supplierListings: Array<{
    supplierId: string;
    minPrice: number;
    maxPrice: number;
    stock: number;
    leadTimeDays: number;
  }>;
  demandScore?: number; // 0-100
  timeOfDay?: number; // 0-23
}

export interface PricingResult {
  finalPrice: number;
  selectedSupplierId?: string;
  internalSupplierPrice?: number;
  adminMargin?: number;
  commission?: number; // Added: platform commission
  commissionRate?: number; // Added: applied commission rate
  stockAvailability: {
    totalStock: number;
    lowestLeadTime: number;
  };
}

@Injectable()
export class PricingEngineService {
  constructor(private prisma: PrismaService) {}

  /**
   * Get commission configuration from system settings
   */
  private async getCommissionConfig(): Promise<{
    rate: number;
    maxCap: number;
  }> {
    const rateConfig = await this.prisma.systemSetting.findUnique({
      where: { key: "commission_rate" },
    });
    const capConfig = await this.prisma.systemSetting.findUnique({
      where: { key: "commission_max_cap_egp" },
    });

    return {
      rate: rateConfig ? parseFloat(rateConfig.value) : 0.03, // Default 3%
      maxCap: capConfig ? parseFloat(capConfig.value) : 1000, // Default 1000 EGP
    };
  }

  /**
   * Calculate final display price for an item
   * This is the main pricing algorithm
   */
  async calculatePrice(context: PricingContext): Promise<PricingResult> {
    if (!context.supplierListings || context.supplierListings.length === 0) {
      throw new Error("No supplier listings available for this item");
    }

    // Filter active listings with stock
    const availableListings = context.supplierListings.filter(
      (listing) => listing.stock > 0
    );

    if (availableListings.length === 0) {
      // No stock available - use average of max prices as fallback
      const avgMaxPrice =
        context.supplierListings.reduce((sum, l) => sum + l.maxPrice, 0) /
        context.supplierListings.length;

      return {
        finalPrice: avgMaxPrice,
        stockAvailability: {
          totalStock: 0,
          lowestLeadTime: 999,
        },
      };
    }

    // Select best supplier based on multiple factors
    const bestSupplier = this.selectBestSupplier(availableListings, context);

    // Get commission configuration
    const commissionConfig = await this.getCommissionConfig();

    // Calculate commission: min(supplier_price * rate, max_cap)
    const commission = Math.min(
      bestSupplier.minPrice * commissionConfig.rate,
      commissionConfig.maxCap
    );

    // Final price = supplier base price + commission
    const finalPrice = bestSupplier.minPrice + commission;

    // Admin margin is the commission
    const adminMargin = commission;

    // Calculate stock availability
    const totalStock = availableListings.reduce((sum, l) => sum + l.stock, 0);
    const lowestLeadTime = Math.min(
      ...availableListings.map((l) => l.leadTimeDays)
    );

    return {
      finalPrice: Math.round(finalPrice), // Round to integer (whole number)
      selectedSupplierId: bestSupplier.supplierId,
      internalSupplierPrice: bestSupplier.minPrice,
      adminMargin: Math.round(adminMargin), // Round to integer
      commission: Math.round(commission), // Round to integer
      commissionRate: commissionConfig.rate,
      stockAvailability: {
        totalStock,
        lowestLeadTime,
      },
    };
  }

  /**
   * Select best supplier based on:
   * - Lowest min_price
   * - Highest stock
   * - Best lead_time
   * - Optional preferred_score
   */
  private selectBestSupplier(
    listings: Array<{
      supplierId: string;
      minPrice: number;
      maxPrice: number;
      stock: number;
      leadTimeDays: number;
    }>,
    context: PricingContext
  ) {
    // Score each supplier
    const scored = listings.map((listing) => {
      // Normalize scores (higher is better)
      const priceScore =
        100 -
        (listing.minPrice / Math.max(...listings.map((l) => l.minPrice))) * 100;
      const stockScore =
        (listing.stock / Math.max(...listings.map((l) => l.stock))) * 100;
      const leadTimeScore =
        100 -
        (listing.leadTimeDays /
          Math.max(...listings.map((l) => l.leadTimeDays))) *
          100;

      // Weighted combination
      const totalScore =
        priceScore * 0.5 + // 50% weight on price
        stockScore * 0.3 + // 30% weight on stock
        leadTimeScore * 0.2; // 20% weight on lead time

      return {
        ...listing,
        score: totalScore,
      };
    });

    // Sort by score (descending) and return best
    scored.sort((a, b) => b.score - a.score);
    return scored[0];
  }

  /**
   * Get pricing for an item (public API)
   * This method fetches all supplier listings and calculates the final price
   */
  async getItemPrice(
    itemId: string,
    clientId?: string
  ): Promise<PricingResult> {
    // Fetch all active supplier listings for this item
    const listings = await this.prisma.supplierListing.findMany({
      where: {
        itemId,
        status: "ACTIVE",
      },
      include: {
        supplier: true,
      },
    });

    if (listings.length === 0) {
      throw new BadRequestException("No active supplier listings found for this item");
    }

    // Get client history if clientId provided
    let demandScore: number | undefined;
    if (clientId) {
      // Calculate demand score based on client's order history
      const orderCount = await this.prisma.order.count({
        where: {
          userId: clientId,
          status: { not: "CANCELLED" },
        },
      });

      // Simple demand score: more orders = higher demand
      demandScore = Math.min(100, orderCount * 10);
    }

    const context: PricingContext = {
      itemId,
      clientId,
      supplierListings: listings.map((l) => ({
        supplierId: l.supplierId,
        minPrice: l.minPrice,
        maxPrice: l.maxPrice,
        stock: l.stock,
        leadTimeDays: l.leadTimeDays,
      })),
      demandScore,
      timeOfDay: new Date().getHours(),
    };

    return this.calculatePrice(context);
  }
}
