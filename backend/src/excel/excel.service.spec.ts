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
