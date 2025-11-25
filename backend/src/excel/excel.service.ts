import { Injectable } from '@nestjs/common';
import * as XLSX from 'xlsx';

export interface ListingRow {
  item_id: string;
  item_name: string;
  min_price: number;
  max_price: number;
  stock: number;
}

@Injectable()
export class ExcelService {
  /**
   * Export supplier listings to Excel buffer
   */
  exportListingsToExcel(listings: ListingRow[]): Buffer {
    // Prepare data for Excel
    const worksheetData = listings.map((listing) => ({
      'Item ID': listing.item_id,
      'Item Name': listing.item_name,
      'Min Price': listing.min_price,
      'Max Price': listing.max_price,
      Stock: listing.stock,
    }));

    // Create workbook and worksheet
    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.json_to_sheet(worksheetData);

    // Set column widths
    worksheet['!cols'] = [
      { wch: 40 }, // Item ID
      { wch: 30 }, // Item Name
      { wch: 12 }, // Min Price
      { wch: 12 }, // Max Price
      { wch: 10 }, // Stock
    ];

    // Add worksheet to workbook
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Listings');

    // Convert to buffer
    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
    return buffer;
  }

  /**
   * Parse Excel file and extract listing data
   */
  parseListingsFromExcel(buffer: Buffer): ListingRow[] {
    try {
      const workbook = XLSX.read(buffer, { type: 'buffer' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];

      // Convert to JSON
      const rawData = XLSX.utils.sheet_to_json(worksheet, {
        header: ['item_id', 'item_name', 'min_price', 'max_price', 'stock'],
        range: 1, // Skip header row
      }) as any[];

      // Validate and transform data
      const listings: ListingRow[] = rawData
        .filter((row) => row.item_id && row.item_name)
        .map((row) => ({
          item_id: String(row.item_id || '').trim(),
          item_name: String(row.item_name || '').trim(),
          min_price: parseFloat(row.min_price) || 0,
          max_price: parseFloat(row.max_price) || 0,
          stock: parseInt(row.stock, 10) || 0,
        }))
        .filter(
          (row) =>
            row.item_id &&
            row.item_name &&
            !isNaN(row.min_price) &&
            !isNaN(row.max_price) &&
            !isNaN(row.stock),
        );

      return listings;
    } catch (error) {
      throw new Error(`Failed to parse Excel file: ${error.message}`);
    }
  }
}

