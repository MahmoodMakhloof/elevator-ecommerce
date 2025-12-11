import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CreateSupplierListingDto } from "./dto/create-supplier-listing.dto";
import { UpdateSupplierListingDto } from "./dto/update-supplier-listing.dto";
import { BulkUpdateListingDto } from "./dto/bulk-update-listing.dto";
import { ExcelService, ListingRow } from "../excel/excel.service";

@Injectable()
export class SupplierListingsService {
  constructor(
    private prisma: PrismaService,
    private excelService: ExcelService
  ) {}

  async create(userId: string, dto: CreateSupplierListingDto) {
    // Get user's trader profile
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { traderProfile: true },
    });

    if (!user || user.role !== "TRADER" || !user.traderProfile) {
      throw new ForbiddenException("Only suppliers can create listings");
    }

    // Verify item exists
    const item = await this.prisma.item.findUnique({
      where: { id: dto.itemId },
    });

    if (!item) {
      throw new NotFoundException("Item not found");
    }

    // Check if listing already exists
    const existing = await this.prisma.supplierListing.findUnique({
      where: {
        itemId_supplierId: {
          itemId: dto.itemId,
          supplierId: user.traderProfile.id,
        },
      },
    });

    if (existing) {
      throw new BadRequestException("Listing already exists for this item");
    }

    // Validate minPrice <= maxPrice
    if (dto.minPrice > dto.maxPrice) {
      throw new BadRequestException(
        "minPrice must be less than or equal to maxPrice"
      );
    }

    const listing = await this.prisma.supplierListing.create({
      data: {
        itemId: dto.itemId,
        supplierId: user.traderProfile.id,
        minPrice: dto.minPrice,
        maxPrice: dto.maxPrice,
        stock: dto.stock,
        leadTimeDays: dto.leadTimeDays,
        status: dto.status || "ACTIVE",
      },
      include: {
        item: {
          include: {
            category: true,
          },
        },
      },
    });

    return listing;
  }

  async findAll(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { traderProfile: true },
    });

    if (!user || user.role !== "TRADER" || !user.traderProfile) {
      throw new ForbiddenException("Only suppliers can view listings");
    }

    return this.prisma.supplierListing.findMany({
      where: {
        supplierId: user.traderProfile.id,
      },
      include: {
        item: {
          include: {
            category: true,
          },
        },
      },
      orderBy: {
        updatedAt: "desc",
      },
    });
  }

  async findAvailableItems(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { traderProfile: true },
    });

    if (!user || user.role !== "TRADER" || !user.traderProfile) {
      throw new ForbiddenException("Only suppliers can view available items");
    }

    // Items that have NO listing by this supplier yet
    return this.prisma.item.findMany({
      where: {
        supplierListings: {
          none: { supplierId: user.traderProfile.id },
        },
      },
      include: {
        category: true,
      },
      orderBy: { name: "asc" },
    });
  }

  async findOne(userId: string, id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { traderProfile: true },
    });

    if (!user || user.role !== "TRADER" || !user.traderProfile) {
      throw new ForbiddenException("Only suppliers can view listings");
    }

    const listing = await this.prisma.supplierListing.findUnique({
      where: { id },
      include: {
        item: {
          include: {
            category: true,
          },
        },
      },
    });

    if (!listing) {
      throw new NotFoundException("Listing not found");
    }

    // Verify listing belongs to this supplier
    if (listing.supplierId !== user.traderProfile.id) {
      throw new ForbiddenException("Listing does not belong to you");
    }

    return listing;
  }

  async update(userId: string, id: string, dto: UpdateSupplierListingDto) {
    const listing = await this.findOne(userId, id);

    // Validate minPrice <= maxPrice if both are being updated
    if (dto.minPrice !== undefined && dto.maxPrice !== undefined) {
      if (dto.minPrice > dto.maxPrice) {
        throw new BadRequestException(
          "minPrice must be less than or equal to maxPrice"
        );
      }
    } else if (dto.minPrice !== undefined && dto.minPrice > listing.maxPrice) {
      throw new BadRequestException(
        "minPrice must be less than or equal to maxPrice"
      );
    } else if (dto.maxPrice !== undefined && dto.maxPrice < listing.minPrice) {
      throw new BadRequestException(
        "maxPrice must be greater than or equal to minPrice"
      );
    }

    // Build update data - only include fields that are provided
    const updateData: any = {};
    if (dto.minPrice !== undefined) updateData.minPrice = dto.minPrice;
    if (dto.maxPrice !== undefined) updateData.maxPrice = dto.maxPrice;
    if (dto.stock !== undefined) updateData.stock = dto.stock;
    if (dto.leadTimeDays !== undefined) updateData.leadTimeDays = dto.leadTimeDays;
    if (dto.status !== undefined) updateData.status = dto.status;

    // If no fields to update, return the listing as-is
    if (Object.keys(updateData).length === 0) {
      return listing;
    }

    const updated = await this.prisma.supplierListing.update({
      where: { id },
      data: updateData,
      include: {
        item: {
          include: {
            category: true,
          },
        },
      },
    });

    return updated;
  }

  async remove(userId: string, id: string) {
    await this.findOne(userId, id); // Verify ownership

    await this.prisma.supplierListing.delete({
      where: { id },
    });

    return { message: "Listing deleted successfully" };
  }

  async exportToExcel(userId: string): Promise<Buffer> {
    const listings = await this.findAll(userId);

    const rows: ListingRow[] = listings.map((listing) => ({
      item_id: listing.itemId,
      item_name: listing.item.name,
      min_price: listing.minPrice,
      max_price: listing.maxPrice,
      stock: listing.stock,
    }));

    return this.excelService.exportListingsToExcel(rows);
  }

  async importFromExcel(userId: string, fileBuffer: Buffer) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { traderProfile: true },
    });

    if (!user || user.role !== "TRADER" || !user.traderProfile) {
      throw new ForbiddenException("Only suppliers can import listings");
    }

    // Parse Excel file
    const rows = this.excelService.parseListingsFromExcel(fileBuffer);

    const results = {
      created: 0,
      updated: 0,
      errors: [] as string[],
    };

    // Process each row
    for (const row of rows) {
      try {
        // Verify item exists
        const item = await this.prisma.item.findUnique({
          where: { id: row.item_id },
        });

        if (!item) {
          results.errors.push(
            `Item not found: ${row.item_id} (${row.item_name})`
          );
          continue;
        }

        // Validate prices
        if (row.min_price > row.max_price) {
          results.errors.push(
            `Invalid prices for ${row.item_name}: minPrice > maxPrice`
          );
          continue;
        }

        // Upsert listing
        const existing = await this.prisma.supplierListing.findUnique({
          where: {
            itemId_supplierId: {
              itemId: row.item_id,
              supplierId: user.traderProfile.id,
            },
          },
        });

        if (existing) {
          await this.prisma.supplierListing.update({
            where: { id: existing.id },
            data: {
              minPrice: row.min_price,
              maxPrice: row.max_price,
              stock: row.stock,
            },
          });
          results.updated++;
        } else {
          await this.prisma.supplierListing.create({
            data: {
              itemId: row.item_id,
              supplierId: user.traderProfile.id,
              minPrice: row.min_price,
              maxPrice: row.max_price,
              stock: row.stock,
              leadTimeDays: 0, // Default, can be updated later
              status: "ACTIVE",
            },
          });
          results.created++;
        }
      } catch (error) {
        results.errors.push(
          `Error processing ${row.item_name}: ${error.message}`
        );
      }
    }

    return results;
  }
}
