import { MemberAccess } from '../business/member-access';
import { ActorId } from "../common/decorators/actor-id.decorator";
import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Res,
  UseInterceptors,
  UploadedFile,
  Query,
  BadRequestException,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiConsumes,
  ApiQuery,
} from "@nestjs/swagger";
import { Response } from "express";
import {
  ImportOptions,
  LISTING_LOW_STOCK,
  LISTING_STATUSES,
  SupplierListingsService,
} from "./supplier-listings.service";
import { CreateSupplierListingDto } from "./dto/create-supplier-listing.dto";
import { QuickEditListingsDto } from "./dto/quick-edit-listings.dto";
import { UpdateSupplierListingDto } from "./dto/update-supplier-listing.dto";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import {
  parseBooleanFlag,
  parseOptionalLimit,
  parsePageQuery,
  parseSearchWords,
  parseStatusList,
} from "../common/pagination.util";

/** Cap for `GET available-items?limit=` (the app renders at most 200 catalog rows). */
export const AVAILABLE_ITEMS_MAX_LIMIT = 200;

/** 5 MB is far above any real listings sheet and bounds the parser's work. */
export const LISTINGS_IMPORT_MAX_BYTES = 5 * 1024 * 1024;

const LISTINGS_IMPORT_MIME_TYPES = new Set([
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", // .xlsx
  "application/vnd.ms-excel", // .xls (browsers also send it for .csv)
  "text/csv",
  "application/csv",
]);
const LISTINGS_IMPORT_EXTENSIONS = /\.(xlsx|xls|csv)$/i;

/** Multer filter: spreadsheet MIME type AND extension, or the upload is refused. */
export function listingsImportFileFilter(
  _req: unknown,
  file: Express.Multer.File,
  cb: (error: Error | null, acceptFile: boolean) => void
) {
  if (
    LISTINGS_IMPORT_MIME_TYPES.has(file.mimetype) &&
    LISTINGS_IMPORT_EXTENSIONS.test(file.originalname ?? "")
  ) {
    cb(null, true);
    return;
  }
  cb(new BadRequestException("Only .xlsx, .xls or .csv files are accepted"), false);
}

/**
 * Reads the preview's edits from the multipart fields `exclude` (JSON array
 * of row numbers) and `overrides` (JSON object: row number ->
 * { supplierPrice?, stock? }). Anything malformed is a 400, never ignored —
 * silently dropping an untick would write a row the supplier removed.
 */
export function parseImportOptions(body: {
  exclude?: unknown;
  overrides?: unknown;
}): ImportOptions {
  const parse = (field: string, raw: unknown): unknown => {
    if (raw === undefined || raw === null || raw === "") return undefined;
    if (typeof raw !== "string") {
      throw new BadRequestException(`${field} must be a JSON string`);
    }
    try {
      return JSON.parse(raw);
    } catch {
      throw new BadRequestException(`${field} is not valid JSON`);
    }
  };
  const isRow = (n: unknown) => Number.isInteger(n) && (n as number) > 0;
  const isNum = (n: unknown) => typeof n === "number" && Number.isFinite(n);

  const options: ImportOptions = {};

  const exclude = parse("exclude", body?.exclude);
  if (exclude !== undefined) {
    if (!Array.isArray(exclude) || !exclude.every(isRow)) {
      throw new BadRequestException("exclude must be an array of row numbers");
    }
    options.exclude = exclude as number[];
  }

  const overrides = parse("overrides", body?.overrides);
  if (overrides !== undefined) {
    if (typeof overrides !== "object" || Array.isArray(overrides) || overrides === null) {
      throw new BadRequestException("overrides must be an object keyed by row number");
    }
    options.overrides = {};
    for (const [key, value] of Object.entries(overrides)) {
      const row = Number(key);
      const edit = value as { supplierPrice?: unknown; stock?: unknown } | null;
      if (
        !isRow(row) ||
        typeof edit !== "object" ||
        edit === null ||
        (edit.supplierPrice !== undefined && !isNum(edit.supplierPrice)) ||
        (edit.stock !== undefined && !isNum(edit.stock))
      ) {
        throw new BadRequestException(`overrides[${key}] is not a valid row edit`);
      }
      options.overrides[row] = {
        ...(edit.supplierPrice !== undefined ? { supplierPrice: edit.supplierPrice as number } : {}),
        ...(edit.stock !== undefined ? { stock: edit.stock as number } : {}),
      };
    }
  }

  return options;
}

@ApiTags("Supplier Listings")
@Controller("supplier/listings")
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class SupplierListingsController {
  constructor(private readonly listingsService: SupplierListingsService) {}

  @MemberAccess('catalog.write')
  @Post()
  @Roles("TRADER")
  @ApiOperation({ summary: "Create a new listing" })
  create(
    @CurrentUser("id") userId: string,
    @Body() createDto: CreateSupplierListingDto,
    @ActorId() actorId?: string
  ) {
    return this.listingsService.create(userId, createDto, actorId);
  }

  @MemberAccess('catalog.write')
  @Get()
  @Roles("TRADER")
  @ApiOperation({ summary: "Get all listings for current supplier" })
  @ApiQuery({ name: "status", required: false, description: "ACTIVE, INACTIVE, PENDING_REVIEW or a comma-separated list" })
  @ApiQuery({ name: "lowStock", required: false, description: `true: only listings with stock ≤ ${LISTING_LOW_STOCK}` })
  @ApiQuery({ name: "search", required: false, description: "Every word (max 5, 100 chars) must match the item name, Arabic name, brand or category" })
  @ApiQuery({ name: "page", required: false, description: "1-based; when given the response is { items, total, page, limit, counts } (counts per status + all + lowStock, ignoring the status/lowStock filter)" })
  @ApiQuery({ name: "limit", required: false, description: "Page size (default 20, max 100); used with page" })
  findAll(
    @CurrentUser("id") userId: string,
    @Query("status") status?: string,
    @Query("lowStock") lowStock?: string,
    @Query("search") search?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string
  ) {
    const paging = parsePageQuery(page, limit);
    const opts = {
      status: parseStatusList(status, LISTING_STATUSES),
      lowStock: parseBooleanFlag("lowStock", lowStock),
      search: parseSearchWords(search),
    };
    // Without `page` the plain array is returned (the web trader portal reads it).
    return this.listingsService.findAll(userId, paging, opts);
  }

  @MemberAccess('catalog.write')
  @Get("available-items")
  @Roles("TRADER")
  @ApiOperation({ summary: "Get items not yet listed by current supplier" })
  @ApiQuery({ name: "search", required: false, description: "Every word must match the name, Arabic name or brand" })
  @ApiQuery({ name: "limit", required: false, description: `At most this many items (max ${AVAILABLE_ITEMS_MAX_LIMIT}); all when absent` })
  @ApiQuery({
    name: "compact",
    required: false,
    description: "true: only the id, names, brand and category of each item (the app lists the whole catalog to price it)",
  })
  findAvailable(
    @CurrentUser("id") userId: string,
    @Query("search") search?: string,
    @Query("q") q?: string,
    @Query("limit") limit?: string,
    @Query("compact") compact?: string
  ) {
    return this.listingsService.findAvailableItems(userId, {
      // `q` is accepted as an alias of `search`.
      search: typeof search === "string" && search.trim() ? search : typeof q === "string" ? q : undefined,
      limit: parseOptionalLimit(limit, AVAILABLE_ITEMS_MAX_LIMIT),
      compact: compact === "true",
    });
  }

  @MemberAccess('catalog.write')
  @Get(":id")
  @Roles("TRADER")
  @ApiOperation({ summary: "Get listing by ID" })
  findOne(@CurrentUser("id") userId: string, @Param("id") id: string) {
    return this.listingsService.findOne(userId, id);
  }

  @MemberAccess('catalog.write')
  @Get(":id/price-history")
  @Roles("TRADER")
  @ApiOperation({ summary: "Price audit trail for own listing" })
  priceHistory(@CurrentUser("id") userId: string, @Param("id") id: string) {
    return this.listingsService.getPriceHistory(userId, id);
  }

  @MemberAccess('catalog.write')
  @Patch(":id")
  @Roles("TRADER")
  @ApiOperation({ summary: "Update listing" })
  update(
    @CurrentUser("id") userId: string,
    @Param("id") id: string,
    @Body() updateDto: UpdateSupplierListingDto,
    @ActorId() actorId?: string
  ) {
    return this.listingsService.update(userId, id, updateDto, actorId);
  }

  @MemberAccess('catalog.write')
  @Delete(":id")
  @Roles("TRADER")
  @ApiOperation({ summary: "Delete listing" })
  remove(@CurrentUser("id") userId: string, @Param("id") id: string) {
    return this.listingsService.remove(userId, id);
  }

  @MemberAccess('catalog.write')
  @Post("bulk")
  @Roles("TRADER")
  // Same budget as the Excel upload: a check per edit round, then the save.
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({
    summary:
      "Quick edit: set price and stock for many items at once (dryRun=true returns the same preview as an Excel import, without writing)",
  })
  quickEdit(
    @CurrentUser("id") userId: string,
    @Body() dto: QuickEditListingsDto,
    @Query("dryRun") dryRun?: string,
    @ActorId() actorId?: string
  ) {
    if (dryRun === "true") {
      return this.listingsService.quickEdit(userId, dto.rows, true);
    }
    return this.listingsService.quickEdit(userId, dto.rows, false, actorId);
  }

  @MemberAccess('catalog.write')
  @Get("export/excel")
  @Roles("TRADER")
  @ApiOperation({ summary: "Export all listings to Excel" })
  async exportExcel(@CurrentUser("id") userId: string, @Res() res: Response) {
    const buffer = await this.listingsService.exportToExcel(userId);

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader("Content-Disposition", "attachment; filename=listings.xlsx");
    res.send(buffer);
  }

  @MemberAccess('catalog.write')
  @Get("export/catalog")
  @Roles("TRADER")
  // Builds a sheet of the whole catalog; cheap enough, but not a polling target.
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({
    summary:
      "Download every catalog item as an Excel sheet (id, Arabic name, price, stock) to price in bulk",
  })
  async exportCatalog(@CurrentUser("id") userId: string, @Res() res: Response) {
    const buffer = await this.listingsService.exportCatalogToExcel(userId);

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader("Content-Disposition", "attachment; filename=catalog.xlsx");
    res.send(buffer);
  }

  @MemberAccess('catalog.write')
  @Post("upload/excel")
  @Roles("TRADER")
  // Parsing a workbook is the heaviest thing a supplier can trigger; 20/min
  // covers the first preview, re-checks after editing rows, and the commit.
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: LISTINGS_IMPORT_MAX_BYTES, files: 1 },
      fileFilter: listingsImportFileFilter,
    })
  )
  @ApiConsumes("multipart/form-data")
  @ApiOperation({
    summary:
      "Upload Excel file to bulk update listings (dryRun=true returns a preview without writing). Optional multipart fields `exclude` and `overrides` carry the preview's edits.",
  })
  async uploadExcel(
    @CurrentUser("id") userId: string,
    @UploadedFile() file: Express.Multer.File,
    @Body() body: { exclude?: unknown; overrides?: unknown },
    @Query("dryRun") dryRun?: string,
    @ActorId() actorId?: string
  ) {
    if (!file) {
      throw new BadRequestException("No file uploaded");
    }
    const options = parseImportOptions(body);

    if (dryRun === "true") {
      return this.listingsService.importFromExcel(userId, file.buffer, true, options);
    }
    return this.listingsService.importFromExcel(userId, file.buffer, false, { ...options, actorId });
  }
}
