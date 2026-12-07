import { BadRequestException, Injectable } from '@nestjs/common';
import * as XLSX from 'xlsx';
import { PrismaService } from '../prisma/prisma.service';
import { ItemsService } from './items.service';
import { ItemsAdminService } from './items-admin.service';
import { SearchItemsDto } from './dto/search-items.dto';
import { parseBooleanish } from '../common/boolean.util';
import { guardFormula, unguardFormula } from '../common/export/spreadsheet-safe';

/**
 * The import/export column contract.
 *
 * `slug` is exported for reference and IGNORED on import: product slugs are
 * live Arabic SEO URLs already sitting in the sitemap, and a stray paste into a
 * spreadsheet must not silently break them. Slug edits stay in the single-item
 * form, where the consequence is visible.
 *
 * `delete` is always exported blank. Removing a row from the file never deletes
 * anything — the export may well have been filtered — so deletion has to be
 * asked for explicitly, per product.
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
  'delete',
] as const;

export type CatalogColumn = (typeof CATALOG_COLUMNS)[number];
export type CatalogRow = Record<CatalogColumn, any>;

/** Guards against someone uploading the wrong file and rewriting the catalog. */
export const MAX_IMPORT_ROWS = 5000;

/**
 * Sheets whose name starts with this are not product sheets: the import skips
 * them, so the admin can keep notes (and the export its instructions) in the
 * same workbook.
 */
export const SKIPPED_SHEET_PREFIX = '_';
export const INSTRUCTIONS_SHEET = `${SKIPPED_SHEET_PREFIX}تعليمات`;

const COLUMN_HELP: Record<CatalogColumn, string> = {
  id: 'معرّف المنتج. لا تعدّله. اتركه فارغًا لإنشاء منتج جديد. العمود نفسه إجباري في كل شيت.',
  name: 'الاسم بالإنجليزية. إجباري للمنتج الجديد.',
  nameAr: 'الاسم بالعربية.',
  slug: 'رابط المنتج — للعرض فقط، يتم تجاهله عند الاستيراد.',
  description: 'الوصف بالإنجليزية.',
  descriptionAr: 'الوصف بالعربية.',
  categorySlug: 'التصنيف الفرعي (slug). هو الذي يحدد التصنيف — وليس اسم الشيت. إجباري للمنتج الجديد.',
  brand: 'اسم الماركة.',
  isActive: 'TRUE ظاهر في المتجر، FALSE مخفي.',
  minStock: 'حد التنبيه بانخفاض المخزون.',
  length: 'الطول (سم).',
  width: 'العرض (سم).',
  height: 'الارتفاع (سم).',
  weight: 'الوزن (كجم).',
  images: 'روابط الصور مفصولة بفاصلة.',
  specifications: 'المواصفات بصيغة JSON.',
  delete:
    'اكتب TRUE لحذف المنتج نهائيًا. حذف الصف من الملف لا يحذف المنتج. المنتج المرتبط بطلبات أو عروض موردين لا يُحذف — اجعل isActive = FALSE لإخفائه.',
};

const INSTRUCTIONS: string[][] = [
  ['كيف تعدّل هذا الملف'],
  ['كل تصنيف فرعي في شيت مستقل. يُقرأ كل شيت عند الاستيراد ما عدا الشيتات التي يبدأ اسمها بـ _'],
  ['يمكنك حذف أي عمود أو إعادة ترتيب الأعمدة. العمود المحذوف = القيمة تبقى كما هي.'],
  ['الخانة الفارغة = القيمة تبقى كما هي (لا تمسح القيمة الحالية).'],
  ['حذف صف من الملف لا يحذف المنتج. للحذف اكتب TRUE في عمود delete.'],
  ['عمود id إجباري في كل شيت؛ صف بلا id يُنشئ منتجًا جديدًا.'],
  ['لا تكرر نفس المنتج في أكثر من صف.'],
  ['الاستيراد يعرض معاينة لكل صف قبل الحفظ.'],
  [],
  ['العمود', 'الشرح'],
  ...CATALOG_COLUMNS.map((column) => [column, COLUMN_HELP[column]]),
];

/** Excel's limits on a sheet name. */
const SHEET_NAME_MAX = 31;
const SHEET_NAME_FORBIDDEN = /[\\/?*[\]:]/g;

/**
 * Turns a category label into a sheet name Excel will open: no forbidden
 * characters, at most 31 characters, unique (case-insensitively, as Excel
 * compares them) within `taken`, which it updates.
 */
export function sheetNameFor(label: string, taken: Set<string>): string {
  const base =
    label
      .replace(SHEET_NAME_FORBIDDEN, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      // A leading "_" would make the import skip the sheet; Excel rejects
      // leading/trailing apostrophes.
      .replace(/^[_']+|'+$/g, '')
      .trim() || 'Sheet';

  let name = base.slice(0, SHEET_NAME_MAX);
  // "History" is reserved by Excel.
  const unavailable = (candidate: string) =>
    taken.has(candidate.toLowerCase()) || candidate.toLowerCase() === 'history';
  for (let n = 2; unavailable(name); n++) {
    const suffix = ` (${n})`;
    name = base.slice(0, SHEET_NAME_MAX - suffix.length) + suffix;
  }
  taken.add(name.toLowerCase());
  return name;
}

export interface ImportRowResult {
  /** The sheet the row came from. */
  sheet: string;
  /** 1-based spreadsheet row, matching what the admin sees in Excel. */
  row: number;
  action: 'create' | 'update' | 'delete' | 'error';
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
  deleted: number;
  errors: number;
  /** Not errors, but things the admin probably did not intend — e.g. a renamed column. */
  warnings: string[];
  rows: Omit<ImportRowResult, 'payload'>[];
}

export interface ParsedImport {
  rows: ImportRowResult[];
  warnings: string[];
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
    // Free text is formula-guarded (common/export/spreadsheet-safe); the import
    // strips the guard again, so a round trip keeps the value.
    const text = (value: any) => (value === null || value === undefined ? '' : typeof value === 'string' ? guardFormula(value) : value);

    return items.map((item) => ({
      id: item.id,
      name: guardFormula(item.name),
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
      delete: '',
    }));
  }

  /**
   * One sheet per category, so the admin edits a sub-category at a time.
   * The sheet is only grouping: the import takes the category from each row's
   * `categorySlug`, so a row pasted into the wrong sheet does not move.
   */
  async export(dto: SearchItemsDto, ids?: string[]): Promise<Buffer> {
    // An explicit selection wins over the filter: "export selected" must mean
    // the checked rows, not everything the filter happens to match.
    const where = ids?.length
      ? { id: { in: ids } }
      : await this.itemsAdmin.buildWhere(dto);

    const items = await this.prisma.item.findMany({
      where,
      include: { category: { include: { parent: true } } },
      orderBy: { name: 'asc' },
    });

    const groups = new Map<string, { category: any; items: any[] }>();
    for (const item of items) {
      const group = groups.get(item.categoryId) ?? { category: item.category, items: [] };
      group.items.push(item);
      groups.set(item.categoryId, group);
    }

    // The admin's own category order, parents first, so the tabs read like
    // the storefront menu.
    const sortKey = (category: any) => [
      category.parent?.order ?? category.order,
      category.parent?.name ?? category.name,
      category.parent ? category.order : -1,
      category.name,
    ];
    const compare = (a: any[], b: any[]) => {
      for (let i = 0; i < a.length; i++) {
        if (a[i] < b[i]) return -1;
        if (a[i] > b[i]) return 1;
      }
      return 0;
    };
    const ordered = Array.from(groups.values()).sort((a, b) =>
      compare(sortKey(a.category), sortKey(b.category)),
    );

    const workbook = XLSX.utils.book_new();
    // The admin reads it in Arabic: open the sheets right-to-left.
    workbook.Workbook = { Views: [{ RTL: true }] };
    const instructions = XLSX.utils.aoa_to_sheet(INSTRUCTIONS);
    instructions['!cols'] = [{ wch: 18 }, { wch: 80 }];
    XLSX.utils.book_append_sheet(workbook, instructions, INSTRUCTIONS_SHEET);

    const taken = new Set([INSTRUCTIONS_SHEET.toLowerCase()]);
    for (const { category, items: groupItems } of ordered) {
      const worksheet = XLSX.utils.json_to_sheet(this.toRows(groupItems), {
        header: [...CATALOG_COLUMNS],
      });
      worksheet['!cols'] = CATALOG_COLUMNS.map(() => ({ wch: 22 }));
      XLSX.utils.book_append_sheet(
        workbook,
        worksheet,
        sheetNameFor(category.nameAr || category.name, taken),
      );
    }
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
   * Validates every row of every product sheet without touching the database.
   *
   * Columns are matched by header name, so the admin may drop or reorder any
   * of them; a missing column means "leave unchanged". Categories are resolved
   * by slug in one query rather than per row, so a large file does not issue a
   * lookup per row.
   */
  async parseRows(buffer: Buffer): Promise<ParsedImport> {
    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.read(buffer, { type: 'buffer' });
    } catch {
      throw new BadRequestException('Could not read that file as a spreadsheet');
    }

    const sheetNames = workbook.SheetNames.filter(
      (name) => !name.startsWith(SKIPPED_SHEET_PREFIX),
    );
    if (sheetNames.length === 0) {
      throw new BadRequestException(
        `The spreadsheet has no product sheets (sheets starting with "${SKIPPED_SHEET_PREFIX}" are skipped)`,
      );
    }

    const warnings: string[] = [];
    const raw: Array<{ sheet: string; row: number; cells: any }> = [];

    for (const sheetName of sheetNames) {
      const sheet = workbook.Sheets[sheetName];
      const header = (
        XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' })[0] ?? []
      ) as any[];
      const headerNames = header.map((cell) => String(cell).trim()).filter(Boolean);
      // A blank sheet the admin added is harmless.
      if (headerNames.length === 0) continue;

      // XLSX.read happily "parses" arbitrary text, so a wrong file does not
      // throw — it yields a sheet with nonsense headers. Checking that the
      // header row actually looks like a catalog export turns "0 rows
      // imported, no errors" into a message that says what went wrong.
      const known = CATALOG_COLUMNS as readonly string[];
      if (!headerNames.some((cell) => known.includes(cell))) {
        throw new BadRequestException(
          `Sheet "${sheetName}" does not look like a catalog export — none of its columns matched. Expected a header row containing: ${CATALOG_COLUMNS.join(', ')}. Prefix the sheet name with "${SKIPPED_SHEET_PREFIX}" to have it skipped.`,
        );
      }
      // Without it every row would become a NEW product: a dropped id column
      // would silently duplicate the whole sheet.
      if (!headerNames.includes('id')) {
        throw new BadRequestException(
          `Sheet "${sheetName}" has no "id" column. Keep it — leave the cell blank for new products.`,
        );
      }
      const unknown = headerNames.filter((cell) => !known.includes(cell));
      if (unknown.length) {
        warnings.push(
          `Sheet "${sheetName}": ignored unrecognised columns ${unknown.map((c) => `"${c}"`).join(', ')}`,
        );
      }

      const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' }) as any[];
      for (const cells of rows) {
        // __rowNum__ is the 0-based sheet row, so blank lines the parser
        // skipped still leave the number matching what Excel shows.
        for (const key of Object.keys(cells)) cells[key] = unguardFormula(cells[key]);
        raw.push({ sheet: sheetName, row: cells.__rowNum__ + 1, cells });
      }
    }

    if (raw.length > MAX_IMPORT_ROWS) {
      throw new BadRequestException(
        `Too many rows: ${raw.length}. The limit is ${MAX_IMPORT_ROWS}.`,
      );
    }

    const categorySlugs = Array.from(
      new Set(raw.map((r) => String(r.cells.categorySlug ?? '').trim()).filter(Boolean)),
    );
    const categories = categorySlugs.length
      ? await this.prisma.category.findMany({
          where: { slug: { in: categorySlugs } },
          select: { id: true, slug: true, parentId: true },
        })
      : [];
    const categoryBySlug = new Map(categories.map((c) => [c.slug, c]));

    const ids = Array.from(
      new Set(raw.map((r) => String(r.cells.id ?? '').trim()).filter(Boolean)),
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

    // Where each id was first seen, so a product pasted twice is caught
    // instead of the later row silently winning.
    const firstSeen = new Map<string, { sheet: string; row: number }>();

    const results = raw.map(({ sheet, row, cells }): ImportRowResult => {
      const errors: string[] = [];

      const id = String(cells.id ?? '').trim();
      const name = String(cells.name ?? '').trim();
      const categorySlug = String(cells.categorySlug ?? '').trim();
      const isUpdate = !!id;

      if (isUpdate && !existingIds.has(id)) {
        errors.push(`No product with id ${id}`);
      }
      if (isUpdate) {
        const seen = firstSeen.get(id);
        if (seen) {
          errors.push(
            `Product ${id} already appears in sheet "${seen.sheet}" row ${seen.row}`,
          );
        } else {
          firstSeen.set(id, { sheet, row });
        }
      }

      const rawDelete = parseBooleanish(cells.delete);
      if (rawDelete !== undefined && typeof rawDelete !== 'boolean') {
        errors.push(`delete must be TRUE or FALSE, got "${cells.delete}"`);
      }
      if (rawDelete === true) {
        if (!isUpdate) errors.push('delete needs the product id');
        // Nothing else on a row being deleted matters, so a stale bad cell
        // must not stop the deletion.
        return errors.length
          ? { sheet, row, action: 'error' as const, name: name || undefined, error: errors.join('; ') }
          : { sheet, row, action: 'delete' as const, itemId: id, name: name || undefined };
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
        return { sheet, row, action: 'error' as const, name: name || undefined, error: errors.join('; ') };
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
        sheet,
        row,
        action: isUpdate ? ('update' as const) : ('create' as const),
        itemId: isUpdate ? id : undefined,
        name: name || undefined,
        payload,
      };
    });

    return { rows: results, warnings };
  }

  private summarise(
    { rows, warnings }: ParsedImport,
    dryRun: boolean,
  ): ImportReport {
    return {
      dryRun,
      total: rows.length,
      created: rows.filter((r) => r.action === 'create').length,
      updated: rows.filter((r) => r.action === 'update').length,
      deleted: rows.filter((r) => r.action === 'delete').length,
      errors: rows.filter((r) => r.action === 'error').length,
      warnings,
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
    const parsed = await this.parseRows(buffer);

    // Checked in the dry run too, so the preview already says which products
    // cannot be deleted instead of the commit surprising the admin.
    const deletions = parsed.rows.filter((r) => r.action === 'delete');
    if (deletions.length) {
      const { skipped } = await this.itemsAdmin.partitionDeletable(
        deletions.map((r) => r.itemId!),
      );
      this.refuseDeletions(deletions, skipped);
    }

    if (dryRun) {
      return this.summarise(parsed, true);
    }

    for (const row of parsed.rows) {
      if (row.action === 'error' || row.action === 'delete') continue;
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

    // Through the bulk path: the same "never delete a product that was sold,
    // listed or quoted" guard and one audit entry, as from the products table.
    const toDelete = parsed.rows.filter((r) => r.action === 'delete');
    if (toDelete.length) {
      const { skipped } = await this.itemsAdmin.bulk(adminUserId, {
        action: 'delete',
        ids: toDelete.map((r) => r.itemId!),
      });
      this.refuseDeletions(toDelete, skipped);
    }

    return this.summarise(parsed, false);
  }

  /** Turns deletions the guard refused into row errors that say what to do instead. */
  private refuseDeletions(
    rows: ImportRowResult[],
    skipped: Array<{ id: string; reason: string }>,
  ) {
    const reasonById = new Map(skipped.map((s) => [s.id, s.reason]));
    for (const row of rows) {
      const reason = reasonById.get(row.itemId!);
      if (!reason) continue;
      row.action = 'error';
      row.error = `Cannot delete: ${reason}. Set isActive to FALSE to hide it instead.`;
    }
  }
}
