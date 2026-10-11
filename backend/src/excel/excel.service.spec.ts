import { BadRequestException } from '@nestjs/common';
import * as XLSX from 'xlsx';
import {
  ExcelService,
  MAX_WORKBOOK_ROWS,
  readWorkbookSafely,
  zipUncompressedSize,
} from './excel.service';

function workbookWithRows(n: number): Buffer {
  const rows = [['item_id', 'item_name', 'supplier_price', 'stock']];
  for (let i = 0; i < n; i++) rows.push([`id-${i}`, `Item ${i}`, '10', '1']);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Listings');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

describe('ExcelService', () => {
  const service = new ExcelService();

  it('round-trips an export through the parser (SheetJS CDN build keeps the API)', () => {
    const buf = service.exportListingsToExcel([
      { item_id: 'a1', item_name: 'Door motor', supplier_price: 120, stock: 3 },
    ]);
    expect(service.parseListingsFromExcel(buf)).toEqual([
      { item_id: 'a1', item_name: 'Door motor', supplier_price: 120, stock: 3 },
    ]);
  });

  it('the all-products sheet round-trips: unpriced rows come back marked blank, priced rows intact', () => {
    const buf = service.exportCatalogSheet([
      { item_id: 'a1', item_name: 'موتور باب', supplier_price: 120, stock: 3 },
      { item_id: 'a2', item_name: 'حبل', supplier_price: null, stock: null },
    ]);
    const wb = XLSX.read(buf, { type: 'buffer' });
    expect(wb.SheetNames[0]).toBe('المنتجات');
    expect(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 })[0]).toEqual([
      'كود الصنف (متغيرهوش)',
      'اسم الصنف',
      'السعر التجاري',
      'المخزون',
    ]);

    const rows = service.parseListingsFromExcel(buf);
    expect(rows[0]).toEqual({ item_id: 'a1', item_name: 'موتور باب', supplier_price: 120, stock: 3 });
    expect(rows[1]).toMatchObject({ item_id: 'a2', stock: 0, price_blank: true });
    expect(rows[1].supplier_price).toBeNaN();
  });

  it('reads "1,250" typed as text as 1250', () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([['id', 'name', 'price', 'stock'], ['a1', 'x', '1,250', '2']]),
      'S',
    );
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    expect(service.parseListingsFromExcel(buf)[0].supplier_price).toBe(1250);
  });

  it('reads Arabic-Indic and Persian digits typed as text', () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([
        ['id', 'name', 'price', 'stock'],
        ['a1', 'x', '١٬٢٥٠٫٥', '١٢'],
        ['a2', 'y', '۳۰۰', '۰'],
        ['a3', 'z', '٤٥٠ جنيه', ' ٧ '],
      ]),
      'S',
    );
    const rows = service.parseListingsFromExcel(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
    expect(rows.map((r) => [r.supplier_price, r.stock])).toEqual([
      [1250.5, 12],
      [300, 0],
      [450, 7],
    ]);
  });

  it('rejects files over 5MB before parsing', () => {
    const big = Buffer.alloc(5 * 1024 * 1024 + 1);
    expect(() => service.parseListingsFromExcel(big)).toThrow(BadRequestException);
  });

  it(`accepts exactly ${MAX_WORKBOOK_ROWS} rows and rejects one more`, () => {
    expect(service.parseListingsFromExcel(workbookWithRows(MAX_WORKBOOK_ROWS))).toHaveLength(
      MAX_WORKBOOK_ROWS,
    );
    expect(() => service.parseListingsFromExcel(workbookWithRows(MAX_WORKBOOK_ROWS + 1))).toThrow(
      /too many rows/,
    );
  });

  it('reports unreadable input as a 400, not a 500', () => {
    expect(() => readWorkbookSafely(Buffer.alloc(0))).toThrow(BadRequestException);
  });

  describe('zipUncompressedSize', () => {
    it('returns null for non-zip input', () => {
      expect(zipUncompressedSize(Buffer.from('a,b,c\n1,2,3'))).toBeNull();
    });

    it('sums the declared sizes of a real xlsx', () => {
      const size = zipUncompressedSize(workbookWithRows(10));
      expect(size).toBeGreaterThan(0);
      expect(size).toBeLessThan(1024 * 1024);
    });

    it('flags a zip whose central directory declares a huge entry', () => {
      const buf = Buffer.from(workbookWithRows(1));
      // Patch the first central-directory entry's uncompressed size to 60MB.
      const cd = buf.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
      buf.writeUInt32LE(60 * 1024 * 1024, cd + 24);
      expect(zipUncompressedSize(buf)).toBeGreaterThan(50 * 1024 * 1024);
      expect(() => readWorkbookSafely(buf)).toThrow(/expands to too much data/);
    });
  });
});
