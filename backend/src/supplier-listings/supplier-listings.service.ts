import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { SubOrderStatus, OrderStatus } from "@prisma/client";
import { CreateSupplierListingDto } from "./dto/create-supplier-listing.dto";
import { UpdateSupplierListingDto } from "./dto/update-supplier-listing.dto";
import { BulkUpdateListingDto } from "./dto/bulk-update-listing.dto";
import { ExcelService, ListingRow } from "../excel/excel.service";
import { PriceGuardService, PriceGuardResult } from "./price-guard.service";
import { NotificationsService } from "../notifications/notifications.service";
import { DecimalLike, toDecimal } from "../common/money.util";

/**
 * Stable per-row import error codes. The portal localizes these; `message`
 * stays as an English fallback for API consumers.
 */
export type ImportRowErrorCode =
  | "PRICE_NOT_POSITIVE"
  | "INVALID_STOCK"
  | "DUPLICATE_ROW"
  | "ITEM_NOT_FOUND"
  | "STOCK_CHANGED"
  | "PROCESSING_FAILED";

export interface ImportRowError {
  /** 1-based position among the file's data rows (the header is not counted). */
  row: number;
  itemId: string;
  itemName: string;
  code: ImportRowErrorCode;
  message: string;
}

export interface ImportResults {
  created: number;
  updated: number;
  flagged: number;
  /** Human-readable (English) messages, one per failed row. */
  errors: string[];
  rowErrors: ImportRowError[];
}

export type ImportPreviewRow = ListingRow & {
  current_price?: DecimalLike | null;
  verdict?: string;
  deviationPct?: number | null;
  referencePrice?: number | null;
  basis?: string;
  error?: string;
  errorCode?: ImportRowErrorCode;
};

export interface ImportPreview {
  dryRun: true;
  total: number;
  rows: ImportPreviewRow[];
  summary: { ok: number; warn: number; review: number; errors: number };
}

@Injectable()
export class SupplierListingsService {
  constructor(
    private prisma: PrismaService,
    private excelService: ExcelService,
    private priceGuard: PriceGuardService,
    private notifications: NotificationsService
  ) {}

  private async recordPriceHistory(params: {
    listingId: string;
    itemId: string;
    supplierId: string;
    changedById: string;
    source: "MANUAL" | "EXCEL" | "ADMIN_REVIEW";
    oldPrice: DecimalLike | null;
    newPrice: DecimalLike;
    guard: PriceGuardResult;
  }) {
    await this.prisma.listingPriceHistory.create({
      data: {
        listingId: params.listingId,
        itemId: params.itemId,
        supplierId: params.supplierId,
        changedById: params.changedById,
        source: params.source,
        oldPrice: params.oldPrice,
        newPrice: params.newPrice,
        deviationPct: params.guard.deviationPct,
        verdict: params.guard.verdict,
      },
    });
  }

  private async notifyPriceFlagged(params: {
    listingId: string;
    itemName: string;
    supplierId: string;
    price: DecimalLike;
    guard: PriceGuardResult;
  }) {
    const deviation =
      params.guard.deviationPct !== null
        ? `${params.guard.deviationPct > 0 ? "+" : ""}${params.guard.deviationPct}%`
        : "n/a";

    // Admin notification: neither userId nor traderId set
    await this.notifications.create({
      type: "LISTING_PRICE_FLAGGED",
      title: "Listing price needs review",
      message: `Price ${params.price} for "${params.itemName}" deviates ${deviation} from the reference (${params.guard.referencePrice}). Listing is on hold.`,
      link: "/dashboard/listings/pending-review",
      metadata: { listingId: params.listingId, ...params.guard },
    });

    await this.notifications.create({
      traderId: params.supplierId,
      type: "LISTING_PRICE_FLAGGED",
      title: "Your listing price is under review",
      message: `Your price ${params.price} for "${params.itemName}" deviates ${deviation} from the market reference. The listing is paused until an admin reviews it.`,
      link: "/dashboard/listings",
      metadata: { listingId: params.listingId, ...params.guard },
    });
  }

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

    const guard = await this.priceGuard.evaluateForItem(
      dto.itemId,
      user.traderProfile.id,
      dto.supplierPrice
    );

    const listing = await this.prisma.supplierListing.create({
      data: {
        itemId: dto.itemId,
        supplierId: user.traderProfile.id,
        supplierPrice: dto.supplierPrice,
        stock: dto.stock,
        leadTimeDays: dto.leadTimeDays,
        status:
          guard.verdict === "REVIEW" ? "PENDING_REVIEW" : dto.status || "ACTIVE",
      },
      include: {
        item: {
          include: {
            category: true,
          },
        },
      },
    });

    await this.recordPriceHistory({
      listingId: listing.id,
      itemId: dto.itemId,
      supplierId: user.traderProfile.id,
      changedById: userId,
      source: "MANUAL",
      oldPrice: null,
      newPrice: dto.supplierPrice,
      guard,
    });

    if (guard.verdict === "REVIEW") {
      await this.notifyPriceFlagged({
        listingId: listing.id,
        itemName: item.name,
        supplierId: user.traderProfile.id,
        price: dto.supplierPrice,
        guard,
      });
    }

    return { ...listing, priceGuard: guard };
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

    // A listing held for admin price review stays held: the supplier may fix
    // price/stock/lead time, but only an admin can release it.
    if (listing.status === "PENDING_REVIEW" && dto.status !== undefined) {
      throw new BadRequestException(
        "This listing is on hold pending admin price review. Its status cannot be changed until an admin reviews it; you can still update price, stock and lead time."
      );
    }

    if (dto.supplierPrice !== undefined && !(Number(dto.supplierPrice) > 0)) {
      throw new BadRequestException("supplierPrice must be greater than 0");
    }

    if (dto.expectedStock !== undefined && dto.expectedStock !== listing.stock) {
      throw new ConflictException(
        `Stock was changed to ${listing.stock} since you loaded this listing (you expected ${dto.expectedStock}). Reload and try again.`
      );
    }

    // Build update data - only include fields that are provided
    const updateData: any = {};
    if (dto.supplierPrice !== undefined) updateData.supplierPrice = dto.supplierPrice;
    if (dto.stock !== undefined) updateData.stock = dto.stock;
    if (dto.leadTimeDays !== undefined) updateData.leadTimeDays = dto.leadTimeDays;
    if (dto.status !== undefined && listing.status !== "PENDING_REVIEW") {
      updateData.status = dto.status;
    }

    // If no fields to update, return the listing as-is
    if (Object.keys(updateData).length === 0) {
      return { ...listing, priceGuard: undefined };
    }

    const priceChanged =
      dto.supplierPrice !== undefined &&
      !toDecimal(dto.supplierPrice).equals(listing.supplierPrice);

    let guard: PriceGuardResult | null = null;
    if (priceChanged) {
      guard = await this.priceGuard.evaluateForItem(
        listing.itemId,
        listing.supplierId,
        dto.supplierPrice,
        listing.supplierPrice
      );
      if (guard.verdict === "REVIEW") {
        updateData.status = "PENDING_REVIEW";
      }
    }

    // Guarded write: the status (and, when the client sent expectedStock, the
    // stock) must still be what we validated against — a concurrent admin
    // review or order reservation turns this into a 409 instead of a silent
    // overwrite (or a release of a listing that was just put on hold).
    const guardedWrite = await this.prisma.supplierListing.updateMany({
      where: {
        id,
        status: listing.status,
        ...(dto.expectedStock !== undefined ? { stock: dto.expectedStock } : {}),
      },
      data: updateData,
    });
    if (guardedWrite.count === 0) {
      throw new ConflictException(
        "This listing was changed by someone else since you loaded it. Reload and try again."
      );
    }
    const updated = await this.prisma.supplierListing.findUniqueOrThrow({
      where: { id },
      include: {
        item: {
          include: {
            category: true,
          },
        },
      },
    });

    if (priceChanged && guard) {
      await this.recordPriceHistory({
        listingId: id,
        itemId: listing.itemId,
        supplierId: listing.supplierId,
        changedById: userId,
        source: "MANUAL",
        oldPrice: listing.supplierPrice,
        newPrice: dto.supplierPrice,
        guard,
      });

      if (guard.verdict === "REVIEW") {
        await this.notifyPriceFlagged({
          listingId: id,
          itemName: updated.item?.name ?? listing.itemId,
          supplierId: listing.supplierId,
          price: dto.supplierPrice,
          guard,
        });
      }
    }

    return { ...updated, priceGuard: guard ?? undefined };
  }

  async remove(userId: string, id: string) {
    const listing = await this.findOne(userId, id); // Verify ownership

    // Prevent deletion if the listing is referenced by active orders.
    const activeSubOrderStatuses: SubOrderStatus[] = [
      SubOrderStatus.PENDING,
      SubOrderStatus.CONFIRMED,
      SubOrderStatus.ASSIGNED,
      SubOrderStatus.SHIPPED,
    ];
    const activeProjectOrderStatuses: OrderStatus[] = [
      OrderStatus.PENDING,
      OrderStatus.CONFIRMED,
      OrderStatus.PROCESSING,
      OrderStatus.SHIPPED,
    ];

    const [activeSubOrderItems, activeAssignments, activeProjectItems] = await Promise.all([
      this.prisma.subOrderItem.count({
        where: {
          orderItem: { itemId: listing.itemId },
          subOrder: {
            traderId: listing.supplierId,
            status: { in: activeSubOrderStatuses },
          },
        },
      }),
      this.prisma.orderAssignment.count({
        where: {
          itemId: listing.itemId,
          supplierId: listing.supplierId,
          status: { in: ['PENDING', 'ACCEPTED'] },
        },
      }),
      this.prisma.projectOrderItem.count({
        where: {
          itemId: listing.itemId,
          projectOrder: {
            traderId: listing.supplierId,
            status: { in: activeProjectOrderStatuses },
          },
        },
      }),
    ]);

    if (activeSubOrderItems > 0 || activeAssignments > 0 || activeProjectItems > 0) {
      throw new BadRequestException(
        `Cannot delete listing because it is referenced by ${activeSubOrderItems + activeAssignments + activeProjectItems} active order(s). Complete or cancel those orders first.`
      );
    }

    if ((listing.reservedStock || 0) > 0) {
      throw new BadRequestException(
        `Cannot delete listing because ${listing.reservedStock} unit(s) are reserved by pending orders. Release the reservations first.`
      );
    }

    await this.prisma.supplierListing.delete({
      where: { id },
    });

    return { message: "Listing deleted successfully" };
  }

  async getPriceHistory(userId: string, id: string) {
    await this.findOne(userId, id); // Verify ownership

    return this.prisma.listingPriceHistory.findMany({
      where: { listingId: id },
      orderBy: { createdAt: "desc" },
    });
  }

  async exportToExcel(userId: string): Promise<Buffer> {
    const listings = await this.findAll(userId);

    const rows: ListingRow[] = listings.map((listing) => ({
      item_id: listing.itemId,
      item_name: listing.item.name,
      supplier_price: toDecimal(listing.supplierPrice).toNumber(),
      stock: listing.stock,
    }));

    return this.excelService.exportListingsToExcel(rows);
  }

  async importFromExcel(
    userId: string,
    fileBuffer: Buffer,
    dryRun: true
  ): Promise<ImportPreview>;
  async importFromExcel(
    userId: string,
    fileBuffer: Buffer,
    dryRun?: false
  ): Promise<ImportResults>;
  async importFromExcel(
    userId: string,
    fileBuffer: Buffer,
    dryRun = false
  ): Promise<ImportPreview | ImportResults> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { traderProfile: true },
    });

    if (!user || user.role !== "TRADER" || !user.traderProfile) {
      throw new ForbiddenException("Only suppliers can import listings");
    }

    const supplierId = user.traderProfile.id;

    // Parse Excel file
    const rows = this.excelService.parseListingsFromExcel(fileBuffer);

    if (dryRun) {
      return this.previewImport(rows, supplierId);
    }

    const results: ImportResults = {
      created: 0,
      updated: 0,
      flagged: 0,
      errors: [],
      rowErrors: [],
    };
    const fail = (index: number, row: ListingRow, code: ImportRowErrorCode, message: string) => {
      results.errors.push(message);
      results.rowErrors.push({ row: index + 1, itemId: row.item_id, itemName: row.item_name, code, message });
    };
    const seen = new Set<string>();

    // Process each row
    for (const [index, row] of rows.entries()) {
      try {
        const invalid = this.validateImportRow(row, seen);
        if (invalid) {
          fail(index, row, invalid.code, invalid.message);
          continue;
        }

        // Verify item exists
        const item = await this.prisma.item.findUnique({
          where: { id: row.item_id },
        });

        if (!item) {
          fail(index, row, "ITEM_NOT_FOUND", `Item not found: ${row.item_id} (${row.item_name})`);
          continue;
        }

        // Upsert listing
        const existing = await this.prisma.supplierListing.findUnique({
          where: {
            itemId_supplierId: {
              itemId: row.item_id,
              supplierId,
            },
          },
        });

        const guard = await this.priceGuard.evaluateForItem(
          row.item_id,
          supplierId,
          row.supplier_price,
          existing?.supplierPrice
        );
        if (guard.verdict === "REVIEW") results.flagged++;

        let listingId: string;
        if (existing) {
          // Never touches status except to put a listing ON hold, so an import
          // cannot release a PENDING_REVIEW listing. Guarded on the stock we
          // just read so a concurrent change is reported, not overwritten.
          const written = await this.prisma.supplierListing.updateMany({
            where: { id: existing.id, stock: existing.stock },
            data: {
              supplierPrice: row.supplier_price,
              stock: row.stock,
              ...(guard.verdict === "REVIEW"
                ? { status: "PENDING_REVIEW" as const }
                : {}),
            },
          });
          if (written.count === 0) {
            if (guard.verdict === "REVIEW") results.flagged--;
            fail(
              index,
              row,
              "STOCK_CHANGED",
              `Stock for ${row.item_name} changed while importing — row skipped, re-export and try again`
            );
            continue;
          }
          listingId = existing.id;
          results.updated++;
        } else {
          const created = await this.prisma.supplierListing.create({
            data: {
              itemId: row.item_id,
              supplierId,
              supplierPrice: row.supplier_price,
              stock: row.stock,
              leadTimeDays: 0, // Default, can be updated later
              status: guard.verdict === "REVIEW" ? "PENDING_REVIEW" : "ACTIVE",
            },
          });
          listingId = created.id;
          results.created++;
        }

        await this.recordPriceHistory({
          listingId,
          itemId: row.item_id,
          supplierId,
          changedById: userId,
          source: "EXCEL",
          oldPrice: existing?.supplierPrice ?? null,
          newPrice: row.supplier_price,
          guard,
        });
      } catch (error) {
        fail(index, row, "PROCESSING_FAILED", `Error processing ${row.item_name}: ${error.message}`);
      }
    }

    // One aggregate notification pair per import, not one per flagged row
    if (results.flagged > 0) {
      await this.notifications.create({
        type: "LISTING_PRICE_FLAGGED",
        title: "Excel import prices need review",
        message: `${results.flagged} listing price(s) from an Excel import deviate strongly from the market and are on hold pending review.`,
        link: "/dashboard/listings/pending-review",
        metadata: { supplierId, flagged: results.flagged, source: "EXCEL" },
      });
      await this.notifications.create({
        traderId: supplierId,
        type: "LISTING_PRICE_FLAGGED",
        title: "Some imported prices are under review",
        message: `${results.flagged} price(s) from your Excel import deviate strongly from the market reference. Those listings are paused until an admin reviews them.`,
        link: "/dashboard/listings",
        metadata: { flagged: results.flagged, source: "EXCEL" },
      });
    }

    return results;
  }

  /**
   * Checks that need no database: a price above 0, a whole non-negative stock,
   * and each item at most once per file (the first occurrence wins).
   */
  private validateImportRow(
    row: ListingRow,
    seen: Set<string>
  ): { code: ImportRowErrorCode; message: string } | null {
    if (!Number.isFinite(row.supplier_price) || !toDecimal(row.supplier_price).gt(0)) {
      return {
        code: "PRICE_NOT_POSITIVE",
        message: `Invalid row: ${row.item_name} — supplier price must be greater than 0`,
      };
    }
    if (!Number.isInteger(row.stock) || row.stock < 0) {
      return {
        code: "INVALID_STOCK",
        message: `Invalid row: ${row.item_name} — stock must be a whole number, 0 or more`,
      };
    }
    if (seen.has(row.item_id)) {
      return {
        code: "DUPLICATE_ROW",
        message: `Duplicate row: ${row.item_id} (${row.item_name}) appears more than once — only the first row is used`,
      };
    }
    seen.add(row.item_id);
    return null;
  }

  private async previewImport(
    rows: ListingRow[],
    supplierId: string
  ): Promise<ImportPreview> {
    const previewRows: ImportPreviewRow[] = [];
    const summary = { ok: 0, warn: 0, review: 0, errors: 0 };
    const seen = new Set<string>();

    for (const row of rows) {
      const invalid = this.validateImportRow(row, seen);
      if (invalid) {
        previewRows.push({ ...row, error: invalid.message, errorCode: invalid.code });
        summary.errors++;
        continue;
      }

      const item = await this.prisma.item.findUnique({
        where: { id: row.item_id },
      });

      if (!item) {
        previewRows.push({
          ...row,
          error: `Item not found: ${row.item_id}`,
          errorCode: "ITEM_NOT_FOUND",
        });
        summary.errors++;
        continue;
      }

      const existing = await this.prisma.supplierListing.findUnique({
        where: {
          itemId_supplierId: { itemId: row.item_id, supplierId },
        },
      });

      const guard = await this.priceGuard.evaluateForItem(
        row.item_id,
        supplierId,
        row.supplier_price,
        existing?.supplierPrice
      );

      previewRows.push({
        ...row,
        current_price: existing?.supplierPrice ?? null,
        verdict: guard.verdict,
        deviationPct: guard.deviationPct,
        referencePrice: guard.referencePrice,
        basis: guard.basis,
      });

      if (guard.verdict === "OK") summary.ok++;
      else if (guard.verdict === "WARN") summary.warn++;
      else summary.review++;
    }

    return { dryRun: true as const, total: rows.length, rows: previewRows, summary };
  }
}
