import { BadRequestException, HttpException, Injectable } from '@nestjs/common';
import * as XLSX from 'xlsx';
import { guardFormula } from '../common/export/spreadsheet-safe';

/** Largest spreadsheet upload accepted for parsing. */
export const MAX_WORKBOOK_BYTES = 5 * 1024 * 1024;
/** Cap on the total uncompressed size of an .xlsx (zip) — zip-bomb guard. */
export const MAX_WORKBOOK_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;
/** Most data rows a single import may contain. */
export const MAX_WORKBOOK_ROWS = 5000;

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_DIR_SIGNATURE = 0x02014b50;

/**
 * Sum of the uncompressed sizes declared in a zip's central directory, or
 * null when the buffer is not a zip (legacy .xls / CSV). Reads only the
 * directory — nothing is inflated — so it is cheap even for hostile input.
 * ZIP64 archives (sizes of 0xFFFFFFFF) count as infinitely large: no genuine
 * spreadsheet upload under 5MB needs ZIP64.
 */
export function zipUncompressedSize(buffer: Buffer): number | null {
  if (buffer.length < 22 || buffer.readUInt32LE(0) !== 0x04034b50) return null;

  // The End Of Central Directory record sits in the last 22 + 65535 bytes.
  const floor = Math.max(0, buffer.length - 22 - 0xffff);
  let eocd = -1;
  for (let i = buffer.length - 22; i >= floor; i--) {
    if (buffer.readUInt32LE(i) === EOCD_SIGNATURE) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return Infinity;

  const entries = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);
  if (entries === 0xffff || offset === 0xffffffff) return Infinity;

  let total = 0;
  for (let n = 0; n < entries; n++) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== CENTRAL_DIR_SIGNATURE) {
      return Infinity;
    }
    const size = buffer.readUInt32LE(offset + 24);
    if (size === 0xffffffff) return Infinity;
    total += size;
    const nameLen = buffer.readUInt16LE(offset + 28);
    const extraLen = buffer.readUInt16LE(offset + 30);
    const commentLen = buffer.readUInt16LE(offset + 32);
    offset += 46 + nameLen + extraLen + commentLen;
  }
  return total;
}

/**
 * Size/zip-bomb/row-count limits applied before any spreadsheet is parsed.
 * SheetJS builds the whole workbook in memory, so an unbounded upload is a
 * one-request memory exhaustion. Returns the first sheet, parsed with a row
 * ceiling. Throws 400 with a clear message on any limit breach.
 */
export function readWorkbookSafely(buffer: Buffer): XLSX.WorkSheet | undefined {
  if (!buffer || buffer.length === 0) {
    throw new BadRequestException('The uploaded file is empty');
  }
  if (buffer.length > MAX_WORKBOOK_BYTES) {
    throw new BadRequestException(
      `Spreadsheet is too large (max ${MAX_WORKBOOK_BYTES / 1024 / 1024}MB)`,
    );
  }
  const unzipped = zipUncompressedSize(buffer);
  if (unzipped !== null && unzipped > MAX_WORKBOOK_UNCOMPRESSED_BYTES) {
    throw new BadRequestException('Spreadsheet expands to too much data to process');
  }

  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, {
      type: 'buffer',
      // Parse at most header + MAX rows (+1 so an over-limit file is
      // detectable); '!fullref' still reports the real extent.
      sheetRows: MAX_WORKBOOK_ROWS + 2,
      cellFormula: false,
      cellHTML: false,
    });
  } catch (error) {
    throw new BadRequestException(
      `Failed to parse Excel file: ${(error as Error)?.message ?? 'unreadable file'}`,
    );
  }
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet) return undefined;

  const ref = (sheet['!fullref'] as string | undefined) ?? sheet['!ref'];
  if (ref) {
    const range = XLSX.utils.decode_range(ref);
    const dataRows = range.e.r - range.s.r; // minus the header row
    if (dataRows > MAX_WORKBOOK_ROWS) {
      throw new BadRequestException(
        `Spreadsheet has too many rows (${dataRows}); the limit is ${MAX_WORKBOOK_ROWS} per import`,
      );
    }
  }
  return sheet;
}

/**
 * A spreadsheet number as suppliers type it, in plain ASCII: Arabic-Indic
 * (٠-٩) and Persian (۰-۹) digits become 0-9, the Arabic decimal mark «٫»
 * becomes ".", thousands separators (",", «٬», «،») and spaces/direction
 * marks are dropped. "١٬٢٥٠٫٥" -> "1250.5".
 */
export function toLatinNumber(value: unknown): string {
  return String(value)
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\u066b/g, '.')
    .replace(/[,\u066c\u060c]/g, '')
    .replace(/[\s\u200e\u200f\u061c]/g, '');
}

function isBlank(value: unknown): boolean {
  return value === undefined || value === null || String(value).trim() === '';
}

export interface ListingRow {
  item_id: string;
  item_name: string;
  supplier_price: number;
  stock: number;
  /** Set when the price cell was left empty: the row is skipped, not an error. */
  price_blank?: true;
}

/** One catalog item in the "all products" sheet; price/stock empty when not listed yet. */
export interface CatalogSheetRow {
  item_id: string;
  item_name: string;
  supplier_price: number | null;
  stock: number | null;
}

const CATALOG_SHEET_HEADERS = ['كود الصنف (متغيرهوش)', 'اسم الصنف', 'السعر التجاري', 'المخزون'];

const CATALOG_SHEET_HELP = [
  ['طريقة ملء الملف'],
  ['1. اكتب سعرك (المبلغ الذي ستحصل عليه) في عمود «السعر التجاري»، والكمية في عمود «المخزون».'],
  ['2. اترك السعر فارغًا لأي صنف لا تبيعه، ولن يُحسب خطأً.'],
  ['3. لا تغيّر عمود «كود الصنف» ولا تحذفه، ولا تغيّر ترتيب الأعمدة.'],
  ['4. ارفع الملف من «استيراد من Excel». ستظهر معاينة لكل صف، ويمكنك تعديل أي صف أو حذفه قبل الاعتماد.'],
];

@Injectable()
export class ExcelService {
  /**
   * Export supplier listings to Excel buffer
   */
  exportListingsToExcel(listings: ListingRow[]): Buffer {
    // Prepare data for Excel
    const worksheetData = listings.map((listing) => ({
      'Item ID': listing.item_id,
      'Item Name': guardFormula(listing.item_name),
      'Supplier Price': listing.supplier_price,
      Stock: listing.stock,
    }));

    // Create workbook and worksheet
    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.json_to_sheet(worksheetData);

    // Set column widths
    worksheet['!cols'] = [
      { wch: 40 }, // Item ID
      { wch: 30 }, // Item Name
      { wch: 15 }, // Supplier Price
      { wch: 10 }, // Stock
    ];

    // Add worksheet to workbook
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Listings');

    // Convert to buffer
    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
    return buffer;
  }

  /**
   * The whole catalog as one sheet in the same column order the importer
   * reads (id, name, price, stock), so a supplier can price everything at
   * once. A help sheet goes second: the importer only reads the first.
   */
  exportCatalogSheet(rows: CatalogSheetRow[]): Buffer {
    const data = [
      CATALOG_SHEET_HEADERS,
      // null leaves the cell truly empty (no blank text cell for the supplier to fight with).
      ...rows.map((row) => [row.item_id, guardFormula(row.item_name), row.supplier_price, row.stock]),
    ];
    const worksheet = XLSX.utils.aoa_to_sheet(data);
    worksheet['!cols'] = [{ wch: 38 }, { wch: 50 }, { wch: 16 }, { wch: 12 }];
    worksheet['!autofilter'] = { ref: `A1:D${data.length}` };

    const help = XLSX.utils.aoa_to_sheet(CATALOG_SHEET_HELP);
    help['!cols'] = [{ wch: 100 }];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'المنتجات');
    XLSX.utils.book_append_sheet(workbook, help, 'طريقة الاستخدام');
    workbook.Workbook = { Views: [{ RTL: true }] };

    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  }

  /**
   * Parse Excel file and extract listing data
   */
  parseListingsFromExcel(buffer: Buffer): ListingRow[] {
    // Limits first, outside the try: they are already 400s with clear text.
    const worksheet = readWorkbookSafely(buffer);
    if (!worksheet) {
      throw new BadRequestException('The spreadsheet has no sheets');
    }
    try {

      // Convert to JSON
      const rawData = XLSX.utils.sheet_to_json(worksheet, {
        header: ['item_id', 'item_name', 'supplier_price', 'stock'],
        range: 1, // Skip header row
      }) as any[];

      // Transform only. Rows with a bad price or stock are kept so the import
      // can report them per row (with a stable code) instead of silently
      // dropping them. A blank stock cell means 0; a blank price cell marks the
      // row as not priced (the "all products" sheet leaves most of them empty).
      const listings: ListingRow[] = rawData
        .filter((row) => row.item_id !== undefined && String(row.item_id).trim() !== '')
        .map((row) => {
          const rawStock = row.stock;
          const blankStock = isBlank(rawStock);
          const blankPrice = isBlank(row.supplier_price);
          return {
            item_id: String(row.item_id).trim(),
            item_name: String(row.item_name ?? '').trim(),
            // Suppliers type "1,250" or Arabic digits ("١٢٥٠"); Excel keeps
            // those as text, so normalise before reading the number.
            supplier_price: blankPrice ? NaN : parseFloat(toLatinNumber(row.supplier_price)),
            stock: blankStock ? 0 : Number(toLatinNumber(rawStock)),
            ...(blankPrice ? { price_blank: true as const } : {}),
          };
        });

      return listings;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw new BadRequestException(`Failed to parse Excel file: ${(error as Error).message}`);
    }
  }
}


// ── BOM tool export (docs/BOM_TOOL.md) ─────────────────────────────────────

/**
 * Spreadsheet formula-injection guard for user-supplied text written to a
 * sheet we hand out (project names, notes, BOM roles typed by customers).
 * A cell starting with = + - @ (or a tab/CR that Excel strips before them)
 * would be evaluated as a formula if the sheet is re-saved as CSV or the
 * cell is re-entered; the OWASP-recommended leading apostrophe keeps it
 * literal text. (We already write typed string cells, so the .xlsx itself
 * never carries a formula.) Numbers are untouched.
 */
export function sanitizeSheetText(value: unknown): string {
  return guardFormula(value);
}

export type BomSheetLang = 'ar' | 'en';

export interface BomSheetLine {
  /** Line role from the BOM pattern (e.g. "Landing door"). */
  role: string;
  /** Resolved catalog item name in the sheet language, when there is one. */
  itemName?: string | null;
  category?: string | null;
  quantity: number;
  unit: string;
  /** Flattened required attributes ("Capacity: 630 kg; Stops: 6"). */
  specs?: string | null;
  /** «تقديري» catalog unit price / line total (BOM tool estimate); null = not available. */
  estimatedUnitPrice?: number | null;
  estimatedTotal?: number | null;
}

export interface BomSheetMeta {
  projectName: string;
  reference?: string | null;
  description?: string | null;
  /** [label, value] rows shown on the project sheet (specs summary). */
  summary?: Array<[string, string | number]>;
  generatedAt?: Date;
  /**
   * BOM tool estimate (docs/BOM_TOOL.md): when set, two «تقديري» columns are
   * added after the bidder columns and the range is written on the project sheet.
   */
  estimate?: { currency: string; low: number; high: number; pricedLines: number; totalLines: number } | null;
}

const BOM_SHEET_COPY: Record<BomSheetLang, {
  linesSheet: string;
  projectSheet: string;
  headers: string[];
  project: string;
  reference: string;
  description: string;
  generated: string;
  note: string;
  estimateHeaders: [string, string];
  estimateRow: string;
  estimateNote: string;
  notAvailable: string;
}> = {
  ar: {
    linesSheet: 'قائمة المواد',
    projectSheet: 'المشروع',
    headers: ['م', 'البند', 'الصنف', 'الفئة', 'الكمية', 'الوحدة', 'المواصفات', 'سعر الوحدة', 'الإجمالي', 'ملاحظات'],
    project: 'المشروع',
    reference: 'المرجع',
    description: 'الوصف',
    generated: 'تاريخ الإصدار',
    note: 'أُعدّت هذه القائمة بأداة قوائم المواد المجانية من مونترا. يمكن للمورّدين تعبئة عمودي «سعر الوحدة» و«الإجمالي».',
    estimateHeaders: ['سعر الوحدة (تقديري)', 'الإجمالي (تقديري)'],
    estimateRow: 'التكلفة التقديرية',
    estimateNote: 'تقديري من أسعار متجر مونترا الحالية للبنود المطابقة فقط، وقد يتغير. البنود دون سعر: غير متاح.',
    notAvailable: 'غير متاح',
  },
  en: {
    linesSheet: 'BOM',
    projectSheet: 'Project',
    headers: ['#', 'Line', 'Item', 'Category', 'Qty', 'Unit', 'Specs', 'Unit price', 'Total', 'Notes'],
    project: 'Project',
    reference: 'Reference',
    description: 'Description',
    generated: 'Generated',
    note: "Prepared with Montra's free BOM tool. Suppliers can fill in the \"Unit price\" and \"Total\" columns.",
    estimateHeaders: ['Unit price (estimate)', 'Total (estimate)'],
    estimateRow: 'Estimated cost',
    estimateNote: "Estimate from Montra's current store prices for matched lines only; it may change. Lines without a price: n/a.",
    notAvailable: 'n/a',
  },
};

/** The most lines one BOM export may carry (guest exports send lines in the body). */
export const MAX_BOM_EXPORT_LINES = 500;

/**
 * BOM as an .xlsx: a lines sheet (price columns left empty for bidders to
 * fill) and a project sheet. Every text cell goes through sanitizeSheetText.
 */
export function buildBomWorkbook(lines: BomSheetLine[], meta: BomSheetMeta, lang: BomSheetLang = 'ar'): Buffer {
  if (lines.length > MAX_BOM_EXPORT_LINES) {
    throw new BadRequestException(`A BOM export is limited to ${MAX_BOM_EXPORT_LINES} lines`);
  }
  const copy = BOM_SHEET_COPY[lang] ?? BOM_SHEET_COPY.ar;
  const est = meta.estimate ?? null;
  const money = (v: number | null | undefined) =>
    typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : copy.notAvailable;
  const rows: (string | number | null)[][] = [
    est ? [...copy.headers, ...copy.estimateHeaders] : copy.headers,
    ...lines.map((line, i) => [
      i + 1,
      sanitizeSheetText(line.role),
      sanitizeSheetText(line.itemName ?? ''),
      sanitizeSheetText(line.category ?? ''),
      Number.isFinite(Number(line.quantity)) ? Number(line.quantity) : 0,
      sanitizeSheetText(line.unit),
      sanitizeSheetText(line.specs ?? ''),
      null,
      null,
      null,
      ...(est ? [money(line.estimatedUnitPrice), money(line.estimatedTotal)] : []),
    ]),
  ];
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet['!cols'] = [{ wch: 5 }, { wch: 28 }, { wch: 40 }, { wch: 16 }, { wch: 8 }, { wch: 8 }, { wch: 45 }, { wch: 14 }, { wch: 14 }, { wch: 24 }, ...(est ? [{ wch: 18 }, { wch: 18 }] : [])];
  sheet['!autofilter'] = { ref: `A1:${est ? 'L' : 'J'}${rows.length}` };

  const generated = (meta.generatedAt ?? new Date()).toISOString().slice(0, 10);
  const projectRows: (string | number)[][] = [
    [copy.project, sanitizeSheetText(meta.projectName)],
    ...(meta.reference ? [[copy.reference, sanitizeSheetText(meta.reference)]] : []),
    ...(meta.description ? [[copy.description, sanitizeSheetText(meta.description)]] : []),
    ...(meta.summary ?? []).map(([label, value]) => [sanitizeSheetText(label), typeof value === 'number' ? value : sanitizeSheetText(value)]),
    ...(est
      ? [[copy.estimateRow, sanitizeSheetText(`${est.low} – ${est.high} ${est.currency} (${est.pricedLines}/${est.totalLines})`)]]
      : []),
    [copy.generated, generated],
    [],
    [copy.note],
    ...(est ? [[copy.estimateNote]] : []),
  ];
  const projectSheet = XLSX.utils.aoa_to_sheet(projectRows);
  projectSheet['!cols'] = [{ wch: 24 }, { wch: 60 }];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, copy.linesSheet);
  XLSX.utils.book_append_sheet(workbook, projectSheet, copy.projectSheet);
  if (lang === 'ar') workbook.Workbook = { Views: [{ RTL: true }] };
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
}
