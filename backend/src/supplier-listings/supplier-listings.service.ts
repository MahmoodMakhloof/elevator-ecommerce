import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { Prisma, SubOrderStatus, OrderStatus, ListingStatus } from "@prisma/client";
import { CreateSupplierListingDto } from "./dto/create-supplier-listing.dto";
import { UpdateSupplierListingDto } from "./dto/update-supplier-listing.dto";
import { QuickEditRowDto } from "./dto/quick-edit-listings.dto";
import { CatalogSheetRow, ExcelService, ListingRow } from "../excel/excel.service";
import { PriceGuardService, PriceGuardResult } from "./price-guard.service";
import { NotificationsService } from "../notifications/notifications.service";
import { DecimalLike, toDecimal } from "../common/money.util";
import { normalizeProPrice } from "../pricing-engine/pro-pricing";
import { PageRequest, PagedWithCounts, pagedWithCounts, statusCounts, totalFromCounts } from "../common/pagination.util";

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
  /** Rows identical to the current listing — nothing to write. */
  unchanged: number;
  /** Rows with an empty price cell (items the supplier does not sell). */
  skipped: number;
  /** Rows the supplier unticked in the preview. */
  excluded: number;
  /** Human-readable (English) messages, one per failed row. */
  errors: string[];
  rowErrors: ImportRowError[];
}

export type ImportPreviewRow = ListingRow & {
  /** 1-based data-row number; the key for preview edits and unticks. */
  row: number;
  /** The catalog item's photos (Item.images), for the preview thumbnail. */
  images?: Prisma.JsonValue | null;
  change?: "NEW" | "UPDATE";
  current_price?: DecimalLike | null;
  current_stock?: number | null;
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
  summary: {
    ok: number;
    warn: number;
    review: number;
    errors: number;
    unchanged: number;
    skipped: number;
    excluded: number;
  };
}

/** Where a price change came from (ListingPriceHistory.source). */
export type ListingPriceSource = "MANUAL" | "EXCEL" | "QUICK_EDIT" | "ADMIN_REVIEW";

/** Changes the supplier made in the preview, applied on top of the file. */
export interface ImportOptions {
  /** Row numbers to leave out. */
  exclude?: number[];
  /** Edited price/stock per row number. */
  overrides?: Record<number, { supplierPrice?: number; stock?: number }>;
}

interface PlannedRow {
  row: number;
  data: ListingRow;
  invalid?: { code: ImportRowErrorCode; message: string };
  existing?: { id: string; supplierPrice: DecimalLike; stock: number };
}

interface ImportPlan {
  total: number;
  rows: PlannedRow[];
  imagesByItem: Map<string, Prisma.JsonValue | null>;
  marketPrices: Map<string, DecimalLike[]>;
  skipped: number;
  unchanged: number;
  excluded: number;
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
    source: ListingPriceSource;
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
      title: "سعر منتج محتاج مراجعة",
      message: `سعر ${params.price} للصنف "${params.itemName}" يبعد ${deviation} عن السعر المرجعي (${params.guard.referencePrice}). المنتج متوقف لحد المراجعة.`,
      link: "/dashboard/listings/pending-review",
      metadata: { listingId: params.listingId, ...params.guard },
    });

    await this.notifications.create({
      traderId: params.supplierId,
      type: "LISTING_PRICE_FLAGGED",
      title: "سعر منتجك تحت المراجعة",
      message: `سعرك ${params.price} للصنف "${params.itemName}" بعيد ${deviation} عن سعر السوق. المنتج متوقف لحد ما فريق المنصة يراجعه.`,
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

    const proPrice = this.validProPrice(dto.proPrice, dto.supplierPrice);
    const listing = await this.prisma.supplierListing.create({
      data: {
        itemId: dto.itemId,
        supplierId: user.traderProfile.id,
        supplierPrice: dto.supplierPrice,
        ...(proPrice ? { proPrice } : {}),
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

  /**
   * My listings, newest change first. Optional filters: `status` (one or more
   * ListingStatus), `lowStock` (stock ≤ LISTING_LOW_STOCK) and `search` (every
   * word must match the item's name, Arabic name, brand or category).
   *
   * Without `paging` the plain array (web trader portal). With it the page plus
   * `counts` per status, `all` and `lowStock`: they respect `search` but not
   * the status / lowStock filter, so the app's tabs show their totals.
   */
  async findAll(userId: string): Promise<ListingWithItem[]>;
  async findAll(userId: string, paging: null | undefined, opts?: ListingListOptions): Promise<ListingWithItem[]>;
  async findAll(userId: string, paging: PageRequest, opts?: ListingListOptions): Promise<PagedWithCounts<ListingWithItem>>;
  async findAll(
    userId: string,
    paging?: PageRequest | null,
    opts?: ListingListOptions,
  ): Promise<ListingWithItem[] | PagedWithCounts<ListingWithItem>>;
  async findAll(
    userId: string,
    paging?: PageRequest | null,
    opts: ListingListOptions = {},
  ): Promise<ListingWithItem[] | PagedWithCounts<ListingWithItem>> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { traderProfile: true },
    });

    if (!user || user.role !== "TRADER" || !user.traderProfile) {
      throw new ForbiddenException("Only suppliers can view listings");
    }

    const statuses = opts.status ?? [];
    const baseWhere: Prisma.SupplierListingWhereInput = {
      supplierId: user.traderProfile.id,
      ...listingSearchWhere(opts.search ?? []),
    };
    const where: Prisma.SupplierListingWhereInput = {
      ...baseWhere,
      ...(statuses.length ? { status: statuses.length === 1 ? statuses[0] : { in: statuses } } : {}),
      ...(opts.lowStock ? { stock: { lte: LISTING_LOW_STOCK } } : {}),
    };
    const include = { item: { include: { category: true } } };

    if (paging) {
      const [items, groups, lowStock, filteredTotal] = await Promise.all([
        this.prisma.supplierListing.findMany({
          where,
          include,
          // id breaks updatedAt ties so pages never overlap or skip rows.
          orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
          skip: paging.skip,
          take: paging.limit,
        }),
        this.prisma.supplierListing.groupBy({ by: ["status"], where: baseWhere, _count: { _all: true } }),
        this.prisma.supplierListing.count({ where: { ...baseWhere, stock: { lte: LISTING_LOW_STOCK } } }),
        // Status-only filters read their total off the counts; lowStock combined with a status needs its own COUNT.
        opts.lowStock && statuses.length ? this.prisma.supplierListing.count({ where }) : Promise.resolve(null),
      ]);
      const counts = { ...statusCounts(groups as any, LISTING_STATUSES), lowStock };
      const total = filteredTotal ?? (opts.lowStock ? lowStock : totalFromCounts(counts, statuses));
      return pagedWithCounts(items, total, paging, counts);
    }

    return this.prisma.supplierListing.findMany({
      where,
      include,
      orderBy: {
        updatedAt: "desc",
      },
    });
  }

  /**
   * Catalog items this supplier has not listed yet. `search` (every word must
   * appear in the name, Arabic name or brand) and `limit` are optional: with
   * neither, the whole list is returned as before.
   */
  async findAvailableItems(userId: string, opts: { search?: string; limit?: number } = {}) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { traderProfile: true },
    });

    if (!user || user.role !== "TRADER" || !user.traderProfile) {
      throw new ForbiddenException("Only suppliers can view available items");
    }

    // Items that have NO listing by this supplier yet, hidden ones left out
    // (as on the all-products sheet).
    const words = availableItemsSearchWords(opts.search);
    return this.prisma.item.findMany({
      where: {
        isActive: true,
        supplierListings: {
          none: { supplierId: user.traderProfile.id },
        },
        ...(words.length
          ? {
              AND: words.map((w) => ({
                OR: [{ name: { contains: w } }, { nameAr: { contains: w } }, { brand: { contains: w } }],
              })),
            }
          : {}),
      },
      include: {
        category: true,
      },
      orderBy: { name: "asc" },
      ...(opts.limit ? { take: opts.limit } : {}),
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

  /** Pro price («سعر الفنيين») checked against the regular price; 400 when invalid. */
  private validProPrice(proPrice: number | null | undefined, supplierPrice: DecimalLike) {
    try {
      return normalizeProPrice(proPrice, supplierPrice);
    } catch (e: any) {
      throw new BadRequestException(e?.message ?? "Invalid pro price");
    }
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
    if (dto.proPrice !== undefined) {
      updateData.proPrice = this.validProPrice(dto.proPrice, dto.supplierPrice ?? listing.supplierPrice);
    } else if (
      dto.supplierPrice !== undefined &&
      listing.proPrice !== null &&
      listing.proPrice !== undefined &&
      toDecimal(listing.proPrice as any).gte(toDecimal(dto.supplierPrice))
    ) {
      // A regular price cut to or below the pro price makes the pro price
      // meaningless: drop it rather than keep a stale "discount".
      updateData.proPrice = null;
    }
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

  /**
   * Every catalog item the supplier can price, in importer column order, so a
   * new supplier can price the whole catalog in one sheet. Items they already
   * list come pre-filled; hidden items appear only if they already list them.
   */
  async exportCatalogToExcel(userId: string): Promise<Buffer> {
    const supplierId = await this.requireSupplierId(userId, "Only suppliers can export the catalog");

    const items = await this.prisma.item.findMany({
      where: {
        OR: [{ isActive: true }, { supplierListings: { some: { supplierId } } }],
      },
      select: {
        id: true,
        name: true,
        nameAr: true,
        supplierListings: {
          where: { supplierId },
          select: { supplierPrice: true, stock: true },
        },
      },
      orderBy: [{ category: { name: "asc" } }, { name: "asc" }],
    });

    const rows: CatalogSheetRow[] = items.map((item) => {
      const listing = item.supplierListings[0];
      return {
        item_id: item.id,
        item_name: item.nameAr?.trim() || item.name,
        supplier_price: listing ? toDecimal(listing.supplierPrice).toNumber() : null,
        stock: listing ? listing.stock : null,
      };
    });

    return this.excelService.exportCatalogSheet(rows);
  }

  private async requireSupplierId(userId: string, message: string): Promise<string> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { traderProfile: true },
    });
    if (!user || user.role !== "TRADER" || !user.traderProfile) {
      throw new ForbiddenException(message);
    }
    return user.traderProfile.id;
  }

  async importFromExcel(
    userId: string,
    fileBuffer: Buffer,
    dryRun: true,
    options?: ImportOptions
  ): Promise<ImportPreview>;
  async importFromExcel(
    userId: string,
    fileBuffer: Buffer,
    dryRun?: false,
    options?: ImportOptions
  ): Promise<ImportResults>;
  async importFromExcel(
    userId: string,
    fileBuffer: Buffer,
    dryRun = false,
    options: ImportOptions = {}
  ): Promise<ImportPreview | ImportResults> {
    const supplierId = await this.requireSupplierId(userId, "Only suppliers can import listings");

    const parsed = this.excelService.parseListingsFromExcel(fileBuffer);
    const plan = await this.planImport(parsed, supplierId, options);

    if (dryRun) {
      return this.previewImport(plan);
    }

    return this.applyPlan(userId, supplierId, plan, "EXCEL");
  }

  /**
   * Quick edit: the same plan, checks and writes as an Excel import, from the
   * rows of the on-page price/stock grid instead of a file. A row with no
   * price is an item the supplier does not sell (skipped); no stock means 0.
   * Row numbers are positions in `rows`, 1-based.
   */
  async quickEdit(userId: string, rows: QuickEditRowDto[], dryRun: true): Promise<ImportPreview>;
  async quickEdit(userId: string, rows: QuickEditRowDto[], dryRun?: false): Promise<ImportResults>;
  async quickEdit(
    userId: string,
    rows: QuickEditRowDto[],
    dryRun = false
  ): Promise<ImportPreview | ImportResults> {
    const supplierId = await this.requireSupplierId(userId, "Only suppliers can edit listings");

    const ids = [...new Set(rows.map((r) => r.itemId))];
    const items = ids.length
      ? await this.prisma.item.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true, nameAr: true },
        })
      : [];
    const names = new Map(items.map((i) => [i.id, i.nameAr?.trim() || i.name]));

    const parsed: ListingRow[] = rows.map((r) => {
      const blankPrice = r.supplierPrice === null || r.supplierPrice === undefined;
      return {
        item_id: r.itemId,
        item_name: names.get(r.itemId) ?? r.itemId,
        supplier_price: blankPrice ? 0 : (r.supplierPrice as number),
        stock: r.stock === null || r.stock === undefined ? 0 : r.stock,
        ...(blankPrice ? { price_blank: true as const } : {}),
      };
    });
    const plan = await this.planImport(parsed, supplierId, {});

    if (dryRun) {
      return this.previewImport(plan);
    }
    return this.applyPlan(userId, supplierId, plan, "QUICK_EDIT");
  }

  /** Writes a checked plan: creates, guarded updates, price history, one notification pair. */
  private async applyPlan(
    userId: string,
    supplierId: string,
    plan: ImportPlan,
    source: "EXCEL" | "QUICK_EDIT"
  ): Promise<ImportResults> {
    const results: ImportResults = {
      created: 0,
      updated: 0,
      flagged: 0,
      unchanged: plan.unchanged,
      skipped: plan.skipped,
      excluded: plan.excluded,
      errors: [],
      rowErrors: [],
    };
    const fail = (entry: PlannedRow, code: ImportRowErrorCode, message: string) => {
      results.errors.push(message);
      results.rowErrors.push({
        row: entry.row,
        itemId: entry.data.item_id,
        itemName: entry.data.item_name,
        code,
        message,
      });
    };

    for (const entry of plan.rows) {
      const { data: row } = entry;
      try {
        if (entry.invalid) {
          fail(entry, entry.invalid.code, entry.invalid.message);
          continue;
        }

        const existing = entry.existing;
        const guard = this.priceGuard.evaluate(
          row.supplier_price,
          plan.marketPrices.get(row.item_id) ?? [],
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
              entry,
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

        // A price history row only when the price moved (a stock-only edit
        // is not a price change).
        if (!existing || !toDecimal(row.supplier_price).equals(existing.supplierPrice)) {
          await this.recordPriceHistory({
            listingId,
            itemId: row.item_id,
            supplierId,
            changedById: userId,
            source,
            oldPrice: existing?.supplierPrice ?? null,
            newPrice: row.supplier_price,
            guard,
          });
        }
      } catch (error) {
        fail(entry, "PROCESSING_FAILED", `Error processing ${row.item_name}: ${error.message}`);
      }
    }

    // One aggregate notification pair per import, not one per flagged row
    if (results.flagged > 0) {
      const excel = source === "EXCEL";
      await this.notifications.create({
        type: "LISTING_PRICE_FLAGGED",
        title: excel ? "أسعار من ملف Excel محتاجة مراجعة" : "أسعار من التعديل السريع محتاجة مراجعة",
        message: `${results.flagged} سعر من ${excel ? "ملف Excel" : "التعديل السريع"} بعيد جدًا عن سعر السوق ومتوقف لحد المراجعة.`,
        link: "/dashboard/listings/pending-review",
        metadata: { supplierId, flagged: results.flagged, source },
      });
      await this.notifications.create({
        traderId: supplierId,
        type: "LISTING_PRICE_FLAGGED",
        title: excel ? "بعض أسعار ملفك تحت المراجعة" : "بعض أسعارك تحت المراجعة",
        message: `${results.flagged} سعر ${excel ? "من ملف Excel اللي رفعته" : "من التعديل السريع"} بعيد جدًا عن سعر السوق. المنتجات دي متوقفة لحد ما فريق المنصة يراجعها.`,
        link: "/dashboard/listings",
        metadata: { flagged: results.flagged, source },
      });
    }

    return results;
  }

  /**
   * Turns parsed sheet rows into the rows an import acts on. Row numbers are
   * the 1-based position among the file's data rows and stay stable whatever
   * is dropped, so the preview's edits/untick list and the commit agree.
   * Dropped (counted, never errors): unticked rows, rows with no price, and
   * rows identical to the current listing. All reads are batched — a full
   * catalog sheet is ~1,300 rows.
   */
  private async planImport(
    parsed: ListingRow[],
    supplierId: string,
    options: ImportOptions
  ): Promise<ImportPlan> {
    const excluded = new Set(options.exclude ?? []);
    const overrides = options.overrides ?? {};

    let excludedCount = 0;
    let skipped = 0;
    const candidates: PlannedRow[] = [];
    for (const [index, original] of parsed.entries()) {
      const row = index + 1;
      if (excluded.has(row)) {
        excludedCount++;
        continue;
      }
      const edit = overrides[row];
      const data: ListingRow = { ...original };
      if (edit?.supplierPrice !== undefined) {
        data.supplier_price = edit.supplierPrice;
        delete data.price_blank;
      }
      if (edit?.stock !== undefined) data.stock = edit.stock;
      if (data.price_blank) {
        skipped++;
        continue;
      }
      candidates.push({ row, data });
    }

    const itemIds = [...new Set(candidates.map((c) => c.data.item_id))];
    const [items, ownListings, marketListings] = itemIds.length
      ? await Promise.all([
          this.prisma.item.findMany({
            where: { id: { in: itemIds } },
            select: { id: true, images: true },
          }),
          this.prisma.supplierListing.findMany({
            where: { supplierId, itemId: { in: itemIds } },
            select: { id: true, itemId: true, supplierPrice: true, stock: true },
          }),
          this.prisma.supplierListing.findMany({
            where: { itemId: { in: itemIds }, status: "ACTIVE", supplierId: { not: supplierId } },
            select: { itemId: true, supplierPrice: true },
          }),
        ])
      : [[], [], []];

    // Item photos travel with the plan so the preview can show each row's product.
    const imagesByItem = new Map(items.map((i) => [i.id, i.images]));
    const existingByItem = new Map(ownListings.map((l) => [l.itemId, l]));
    const marketPrices = new Map<string, DecimalLike[]>();
    for (const l of marketListings) {
      const list = marketPrices.get(l.itemId) ?? [];
      list.push(l.supplierPrice);
      marketPrices.set(l.itemId, list);
    }

    const seen = new Set<string>();
    const rows: PlannedRow[] = [];
    let unchanged = 0;
    for (const entry of candidates) {
      const { data } = entry;
      const invalid = this.validateImportRow(data, seen);
      if (invalid) {
        rows.push({ ...entry, invalid });
        continue;
      }
      if (!imagesByItem.has(data.item_id)) {
        rows.push({
          ...entry,
          invalid: {
            code: "ITEM_NOT_FOUND",
            message: `Item not found: ${data.item_id} (${data.item_name})`,
          },
        });
        continue;
      }
      const existing = existingByItem.get(data.item_id);
      if (
        existing &&
        existing.stock === data.stock &&
        toDecimal(existing.supplierPrice).equals(toDecimal(data.supplier_price))
      ) {
        unchanged++;
        continue;
      }
      rows.push({ ...entry, existing });
    }

    return {
      total: parsed.length,
      rows,
      imagesByItem,
      marketPrices,
      skipped,
      unchanged,
      excluded: excludedCount,
    };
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

  private previewImport(plan: ImportPlan): ImportPreview {
    const previewRows: ImportPreviewRow[] = [];
    const summary = {
      ok: 0,
      warn: 0,
      review: 0,
      errors: 0,
      unchanged: plan.unchanged,
      skipped: plan.skipped,
      excluded: plan.excluded,
    };

    for (const entry of plan.rows) {
      const { data: row, existing } = entry;
      if (entry.invalid) {
        previewRows.push({
          ...row,
          row: entry.row,
          images: plan.imagesByItem.get(row.item_id) ?? null,
          error: entry.invalid.message,
          errorCode: entry.invalid.code,
        });
        summary.errors++;
        continue;
      }

      const guard = this.priceGuard.evaluate(
        row.supplier_price,
        plan.marketPrices.get(row.item_id) ?? [],
        existing?.supplierPrice
      );

      previewRows.push({
        ...row,
        row: entry.row,
        images: plan.imagesByItem.get(row.item_id) ?? null,
        change: existing ? "UPDATE" : "NEW",
        current_price: existing?.supplierPrice ?? null,
        current_stock: existing?.stock ?? null,
        verdict: guard.verdict,
        deviationPct: guard.deviationPct,
        referencePrice: guard.referencePrice,
        basis: guard.basis,
      });

      if (guard.verdict === "OK") summary.ok++;
      else if (guard.verdict === "WARN") summary.warn++;
      else summary.review++;
    }

    return { dryRun: true as const, total: plan.total, rows: previewRows, summary };
  }
}

/** Search words for `available-items`: trimmed, at most 5 words of ≤ 50 chars, blanks dropped. */
export function availableItemsSearchWords(search?: string | null): string[] {
  if (typeof search !== "string") return [];
  return search
    .trim()
    .slice(0, 100)
    .split(/\s+/)
    .map((w) => w.slice(0, 50))
    .filter(Boolean)
    .slice(0, 5);
}

/** "Low" stock on the trader portal and app: 5 pieces or fewer. */
export const LISTING_LOW_STOCK = 5;

export const LISTING_STATUSES: readonly ListingStatus[] = [ListingStatus.ACTIVE, ListingStatus.INACTIVE, ListingStatus.PENDING_REVIEW];

export type ListingWithItem = Prisma.SupplierListingGetPayload<{ include: { item: { include: { category: true } } } }>;

export interface ListingListOptions {
  status?: ListingStatus[];
  lowStock?: boolean;
  /** Words from parseSearchWords. */
  search?: string[];
}

/** Every word must appear in the item's name, Arabic name, brand, or its category's (Arabic) name. */
export function listingSearchWhere(words: string[]): Prisma.SupplierListingWhereInput {
  if (!words.length) return {};
  return {
    AND: words.map((w) => ({
      item: {
        OR: [
          { name: { contains: w } },
          { nameAr: { contains: w } },
          { brand: { contains: w } },
          { category: { name: { contains: w } } },
          { category: { nameAr: { contains: w } } },
        ],
      },
    })),
  };
}
