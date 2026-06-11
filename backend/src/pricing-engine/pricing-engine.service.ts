import { Injectable, BadRequestException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

export interface PricingContext {
  itemId: string;
  clientId?: string;
  supplierListings: Array<{
    supplierId: string;
    supplierPrice: number;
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
    minimumMarginRate: number;
  }> {
    const [rateConfig, capConfig, marginConfig] = await Promise.all([
      this.prisma.systemSetting.findUnique({
        where: { key: "commission_rate" },
      }),
      this.prisma.systemSetting.findUnique({
        where: { key: "commission_max_cap_egp" },
      }),
      this.prisma.systemSetting.findUnique({
        where: { key: "minimum_margin_rate" },
      }),
    ]);

    // If minimum_margin_rate doesn't exist, create it with default value
    let minimumMarginRateValue = 0.01; // Default 1%
    if (!marginConfig) {
      try {
        await this.prisma.systemSetting.create({
          data: {
            key: "minimum_margin_rate",
            value: "0.01",
            category: "pricing",
            label: "Minimum Margin Rate (%)",
            description: "Minimum margin rate to ensure selling price is always greater than supplier price (e.g., 0.01 for 1%)",
          },
        });
        console.log("[PRICING] Created minimum_margin_rate setting with default value 0.01 (1%)");
      } catch (error) {
        console.warn("[PRICING] Failed to create minimum_margin_rate setting, using default:", error);
      }
    } else {
      minimumMarginRateValue = parseFloat(marginConfig.value);
    }

    return {
      rate: rateConfig ? parseFloat(rateConfig.value) : 0.03, // Default 3%
      maxCap: capConfig ? parseFloat(capConfig.value) : 1000, // Default 1000 EGP
      minimumMarginRate: minimumMarginRateValue,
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
      // No stock available - use average of supplier prices as fallback
      const avgSupplierPrice =
        context.supplierListings.reduce((sum, l) => sum + l.supplierPrice, 0) /
        context.supplierListings.length;

      return {
        finalPrice: avgSupplierPrice,
        stockAvailability: {
          totalStock: 0,
          lowestLeadTime: 999,
        },
      };
    }

    // Select best supplier based on multiple factors
    const bestSupplier = this.selectBestSupplier(availableListings, context);

    // Find the maximum supplier price from all available listings
    const maxSupplierPrice = Math.max(
      ...availableListings.map((l) => l.supplierPrice)
    );

    // Get commission configuration
    const commissionConfig = await this.getCommissionConfig();

    // Calculate commission: min(supplier_price * rate, max_cap)
    const commission = Math.min(
      bestSupplier.supplierPrice * commissionConfig.rate,
      commissionConfig.maxCap
    );

    // Initial price = supplier base price + commission
    const initialPrice = bestSupplier.supplierPrice + commission;

    // Calculate minimum required price to ensure profit (based on selected supplier)
    const minimumRequiredPrice = bestSupplier.supplierPrice * (1 + commissionConfig.minimumMarginRate);

    // Calculate minimum price based on maximum supplier price (using minimumMarginRate from settings)
    // This ensures the final price is always at least (minimumMarginRate)% above the most expensive supplier
    const minimumPriceAboveMax = maxSupplierPrice * (1 + commissionConfig.minimumMarginRate);

    // Final price = max(initialPrice, minimumRequiredPrice, minimumPriceAboveMax) to guarantee profit
    // This ensures: 1) profit margin on selected supplier, 2) price is always above the most expensive supplier
    const finalPrice = Math.max(initialPrice, minimumRequiredPrice, minimumPriceAboveMax);

    // Admin margin is the difference between final price and supplier price
    const adminMargin = finalPrice - bestSupplier.supplierPrice;

    // Log pricing calculation for debugging
    if (finalPrice > initialPrice) {
      const appliedRule = finalPrice === minimumPriceAboveMax 
        ? "max supplier price rule (0.1% above)"
        : finalPrice === minimumRequiredPrice
        ? "minimum margin rate"
        : "both rules";
      
      console.log(
        `[PRICING] Price adjustment applied for item ${context.itemId}: ` +
        `Selected Supplier: ${bestSupplier.supplierPrice}, Max Supplier: ${maxSupplierPrice}, ` +
        `Initial: ${initialPrice}, Final: ${finalPrice}, Rule: ${appliedRule}`
      );
    }

    // Safety check: warn if final price is still less than max supplier price (should never happen)
    if (finalPrice < maxSupplierPrice) {
      console.error(
        `[PRICING] ERROR: Final price (${finalPrice}) is less than max supplier price (${maxSupplierPrice}) for item ${context.itemId}. ` +
        `Initial: ${initialPrice}, Minimum Required: ${minimumRequiredPrice}, Minimum Above Max: ${minimumPriceAboveMax}`
      );
    }
    
    // Additional check: warn if final price is less than selected supplier price
    if (finalPrice < bestSupplier.supplierPrice) {
      console.error(
        `[PRICING] ERROR: Final price (${finalPrice}) is less than selected supplier price (${bestSupplier.supplierPrice}) for item ${context.itemId}.`
      );
    }

    // Calculate stock availability
    const totalStock = availableListings.reduce((sum, l) => sum + l.stock, 0);
    const lowestLeadTime = Math.min(
      ...availableListings.map((l) => l.leadTimeDays)
    );

    return {
      finalPrice: Math.round(finalPrice), // Round to integer (whole number)
      selectedSupplierId: bestSupplier.supplierId,
      internalSupplierPrice: bestSupplier.supplierPrice,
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
   * - Lowest supplier_price
   * - Highest stock
   * - Best lead_time
   * - Optional preferred_score
   */
  private selectBestSupplier(
    listings: Array<{
      supplierId: string;
      supplierPrice: number;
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
        (listing.supplierPrice / Math.max(...listings.map((l) => l.supplierPrice))) * 100;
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
    const allListings = await this.prisma.supplierListing.findMany({
      where: {
        itemId,
        status: "ACTIVE",
      },
      include: {
        supplier: {
          select: { isActive: true, isVerified: true },
        },
      },
    });

    if (allListings.length === 0) {
      throw new BadRequestException("No active supplier listings found for this item");
    }

    // Listings owned by deactivated or unverified traders must never drive
    // the public price or count as purchasable stock.
    const listings = allListings.filter(
      (l) => l.supplier.isActive && l.supplier.isVerified
    );

    if (listings.length === 0) {
      // The item is listed, but only by suppliers the platform has disabled
      // or not yet verified — publicly it is unavailable and unpriced.
      return {
        finalPrice: 0,
        stockAvailability: {
          totalStock: 0,
          lowestLeadTime: 999,
        },
      };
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
        supplierPrice: (l as any).supplierPrice,
        stock: l.stock,
        leadTimeDays: l.leadTimeDays,
      })),
      demandScore,
      timeOfDay: new Date().getHours(),
    };

    return this.calculatePrice(context);
  }
}
