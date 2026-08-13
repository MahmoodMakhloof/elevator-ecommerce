import { BadRequestException, Injectable } from '@nestjs/common';
import * as XLSX from 'xlsx';
import { PrismaService } from '../prisma/prisma.service';
import { ItemsService } from './items.service';
import { ItemsAdminService } from './items-admin.service';
import { SearchItemsDto } from './dto/search-items.dto';
import { parseBooleanish } from '../common/boolean.util';

/**
 * The import/export column contract.
 *
 * `slug` is exported for reference and IGNORED on import: product slugs are
 * live Arabic SEO URLs already sitting in the sitemap, and a stray paste into a
 * spreadsheet must not silently break them. Slug edits stay in the single-item
 * form, where the consequence is visible.
 */
export const CATALOG_COLUMNS = [
  'id',
  'name',
  'nameAr',
  'slug',
  'description',
  'descriptionAr',
  'categorySlug',
  'brand',
  'isActive',
  'minStock',
  'length',
  'width',
  'height',
  'weight',
  'images',
  'specifications',
] as const;

export type CatalogColumn = (typeof CATALOG_COLUMNS)[number];
export type CatalogRow = Record<CatalogColumn, any>;

/** Guards against someone uploading the wrong file and rewriting the catalog. */
export const MAX_IMPORT_ROWS = 2000;

export interface ImportRowResult {
  /** 1-based spreadsheet row, matching what the admin sees in Excel. */
  row: number;
  action: 'create' | 'update' | 'error';
  itemId?: string;
  name?: string;
  error?: string;
  /** Validated payload for the commit pass. Stripped from the HTTP response. */
  payload?: any;
}

export interface ImportReport {
  dryRun: boolean;
  total: number;
  created: number;
  updated: number;
  errors: number;
  rows: Omit<ImportRowResult, 'payload'>[];
}

@Injectable()
export class CatalogIoService {
  constructor(
    private prisma: PrismaService,
    private itemsService: ItemsService,
    private itemsAdmin: ItemsAdminService,
  ) {}

  // ---------------------------------------------------------------- export

  toRows(items: any[]): CatalogRow[] {
    // Blank, not "null": the file is round-tripped, and the string "null" would
    // come back as a literal value on the next import.
    const text = (value: any) => (value === null || value === undefined ? '' : value);

    return items.map((item) => ({
      id: item.id,
      name: item.name,
      nameAr: text(item.nameAr),
      slug: text(item.slug),
      description: text(item.description),
      descriptionAr: text(item.descriptionAr),
      categorySlug: text(item.category?.slug),
      brand: text(item.brand),
      isActive: item.isActive ? 'TRUE' : 'FALSE',
      minStock: item.minStock ?? 0,
      length: text(item.length),
      width: text(item.width),
      height: text(item.height),
      weight: text(item.weight),
      images: Array.isArray(item.images) ? item.images.join(',') : '',
      specifications: item.specifications
        ? JSON.stringify(item.specifications)
        : '',
    }));
  }

  async export(dto: SearchItemsDto, ids?: string[]): Promise<Buffer> {
    // An explicit selection wins over the filter: "export selected" must mean
    // the checked rows, not everything the filter happens to match.
    const where = ids?.length
      ? { id: { in: ids } }
      : await this.itemsAdmin.buildWhere(dto);

    const items = await this.prisma.item.findMany({
      where,
      include: { category: true },
      orderBy: { name: 'asc' },
    });

    const worksheet = XLSX.utils.json_to_sheet(this.toRows(items), {
      header: [...CATALOG_COLUMNS],
    });
    worksheet['!cols'] = CATALOG_COLUMNS.map(() => ({ wch: 22 }));

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Items');
    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  }

  // ---------------------------------------------------------------- import

  /** Parses a number cell. Blank means "leave unchanged", not zero. */
  private parseNumber(
    value: any,
    field: string,
    errors: string[],
  ): number | undefined {
    if (value === '' || value === null || value === undefined) return undefined;
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0) {
      errors.push(`${field} must be a number of 0 or more`);
      return undefined;
    }
    return parsed;
  }

  /**
   * Validates every row without touching the database.
   *
   * Categories are resolved by slug in one query rather than per row, so a
   * 2,000-row file does not issue 2,000 lookups.
   */
  async parseRows(buffer: Buffer): Promise<ImportRowResult[]> {
    let sheet: XLSX.WorkSheet;
    try {
      const workbook = XLSX.read(buffer, { type: 'buffer' });
      const sheetName = workbook.SheetNames[0];
      sheet = workbook.Sheets[sheetName];
    } catch {
      throw new BadRequestException('Could not read that file as a spreadsheet');
    }
    if (!sheet) {
      throw new BadRequestException('The spreadsheet has no sheets');
    }

    // XLSX.read happily "parses" arbitrary text, so a wrong file does not throw
    // — it yields a sheet with nonsense headers. Checking that the header row
    // actually looks like a catalog export turns "0 rows imported, no errors"
    // into a message that says what went wrong.
    const header = (
      XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' })[0] ?? []
    ) as any[];
    const headerNames = header.map((cell) => String(cell).trim());
    const recognised = headerNames.filter((cell) =>
      (CATALOG_COLUMNS as readonly string[]).includes(cell),
    );
    if (recognised.length === 0) {
      throw new BadRequestException(
        `That file does not look like a catalog export — none of its columns matched. Expected a header row containing: ${CATALOG_COLUMNS.join(', ')}.`,
      );
    }

    const raw = XLSX.utils.sheet_to_json(sheet, { defval: '' }) as any[];
    if (raw.length > MAX_IMPORT_ROWS) {
      throw new BadRequestException(
        `Too many rows: ${raw.length}. The limit is ${MAX_IMPORT_ROWS}.`,
      );
    }

    const categorySlugs = Array.from(
      new Set(raw.map((r) => String(r.categorySlug ?? '').trim()).filter(Boolean)),
    );
    const categories = categorySlugs.length
      ? await this.prisma.category.findMany({
          where: { slug: { in: categorySlugs } },
          select: { id: true, slug: true, parentId: true },
        })
      : [];
    const categoryBySlug = new Map(categories.map((c) => [c.slug, c]));

    const ids = Array.from(
      new Set(raw.map((r) => String(r.id ?? '').trim()).filter(Boolean)),
    );
    const existing = ids.length
      ? await this.prisma.item.findMany({
          where: { id: { in: ids } },
          select: { id: true, categoryId: true },
        })
      : [];
    const existingIds = new Set(existing.map((i) => i.id));
    const currentCategoryById = new Map(
      existing.map((i) => [i.id, i.categoryId]),
    );

    return raw.map((cells, index) => {
      // +2: one for the header row, one because spreadsheets are 1-based.
      const row = index + 2;
      const errors: string[] = [];

      const id = String(cells.id ?? '').trim();
      const name = String(cells.name ?? '').trim();
      const categorySlug = String(cells.categorySlug ?? '').trim();
      const isUpdate = !!id;

      if (isUpdate && !existingIds.has(id)) {
        errors.push(`No product with id ${id}`);
      }
      if (!isUpdate && !name) {
        errors.push('name is required to create a product');
      }

      let categoryId: string | undefined;
      if (categorySlug) {
        const category = categoryBySlug.get(categorySlug);
        if (!category) {
          errors.push(`No category with slug "${categorySlug}"`);
        } else if (category.id === currentCategoryById.get(id)) {
          // Unchanged: the row is echoing back the category the product
          // already has. Leave it out of the payload entirely and do not judge
          // it — otherwise exporting the catalog and re-importing it would fail
          // on every legacy product still sitting on a main category, for a
          // reason that has nothing to do with the edit being made.
        } else if (!category.parentId) {
          errors.push(
            `"${categorySlug}" is a main category — products must be assigned to a sub-category`,
          );
        } else {
          categoryId = category.id;
        }
      } else if (!isUpdate) {
        errors.push('categorySlug is required to create a product');
      }

      let isActive: boolean | undefined;
      const rawActive = parseBooleanish(cells.isActive);
      if (rawActive !== undefined) {
        if (typeof rawActive !== 'boolean') {
          errors.push(`isActive must be TRUE or FALSE, got "${cells.isActive}"`);
        } else {
          isActive = rawActive;
        }
      }

      let specifications: Record<string, any> | undefined;
      const rawSpecs = String(cells.specifications ?? '').trim();
      if (rawSpecs) {
        try {
          specifications = JSON.parse(rawSpecs);
        } catch {
          errors.push('specifications is not valid JSON');
        }
      }

      const rawImages = String(cells.images ?? '').trim();
      const images = rawImages
        ? rawImages
            .split(',')
            .map((url) => url.trim())
            .filter(Boolean)
        : undefined;

      const minStock = this.parseNumber(cells.minStock, 'minStock', errors);
      const length = this.parseNumber(cells.length, 'length', errors);
      const width = this.parseNumber(cells.width, 'width', errors);
      const height = this.parseNumber(cells.height, 'height', errors);
      const weight = this.parseNumber(cells.weight, 'weight', errors);

      if (errors.length) {
        return { row, action: 'error' as const, name: name || undefined, error: errors.join('; ') };
      }

      const optionalText = (value: any) => {
        const text = String(value ?? '').trim();
        return text === '' ? undefined : text;
      };

      // `slug` is deliberately absent — see CATALOG_COLUMNS.
      const payload: Record<string, any> = {
        ...(name && { name }),
        ...(optionalText(cells.nameAr) !== undefined && {
          nameAr: optionalText(cells.nameAr),
        }),
        ...(optionalText(cells.description) !== undefined && {
          description: optionalText(cells.description),
        }),
        ...(optionalText(cells.descriptionAr) !== undefined && {
          descriptionAr: optionalText(cells.descriptionAr),
        }),
        ...(categoryId && { categoryId }),
        ...(optionalText(cells.brand) !== undefined && {
          brand: optionalText(cells.brand),
        }),
        ...(isActive !== undefined && { isActive }),
        ...(minStock !== undefined && { minStock }),
        ...(length !== undefined && { length }),
        ...(width !== undefined && { width }),
        ...(height !== undefined && { height }),
        ...(weight !== undefined && { weight }),
        ...(images !== undefined && { images }),
        ...(specifications !== undefined && { specifications }),
      };

      return {
        row,
        action: isUpdate ? ('update' as const) : ('create' as const),
        itemId: isUpdate ? id : undefined,
        name: name || undefined,
        payload,
      };
    });
  }

  private summarise(rows: ImportRowResult[], dryRun: boolean): ImportReport {
    return {
      dryRun,
      total: rows.length,
      created: rows.filter((r) => r.action === 'create').length,
      updated: rows.filter((r) => r.action === 'update').length,
      errors: rows.filter((r) => r.action === 'error').length,
      // payload is internal plumbing, not something the admin needs to see.
      rows: rows.map(({ payload, ...rest }) => rest),
    };
  }

  /**
   * Applies a spreadsheet.
   *
   * `dryRun` runs the exact same validation and returns the exact same report
   * shape, writing nothing — one code path, so the preview can never disagree
   * with what the commit actually does.
   *
   * Valid rows are applied even when other rows fail. The preview already
   * showed the errors, and refusing the whole file because of one bad cell in
   * 2,000 would be worse than useless.
   */
  async import(
    adminUserId: string,
    buffer: Buffer,
    dryRun: boolean,
  ): Promise<ImportReport> {
    const rows = await this.parseRows(buffer);

    if (dryRun) {
      return this.summarise(rows, true);
    }

    for (const row of rows) {
      if (row.action === 'error') continue;
      try {
        if (row.action === 'create') {
          // Through ItemsService so an imported product gets its Arabic slug
          // and an activity-log entry, exactly like a hand-created one.
          const created = await this.itemsService.create(
            adminUserId,
            row.payload,
          );
          row.itemId = created.id;
        } else {
          await this.itemsService.update(adminUserId, row.itemId!, row.payload);
        }
      } catch (error: any) {
        row.action = 'error';
        row.error = error?.message ?? 'Failed to save';
      }
    }

    return this.summarise(rows, false);
  }
}
