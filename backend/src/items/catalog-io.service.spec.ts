import * as XLSX from 'xlsx';
import {
  CatalogIoService,
  CATALOG_COLUMNS,
  INSTRUCTIONS_SHEET,
  sheetNameFor,
} from './catalog-io.service';

describe('CatalogIoService.toRows', () => {
  const service = new CatalogIoService({} as any, {} as any, {} as any);

  const item = {
    id: 'item-1',
    name: 'Traction Machine',
    nameAr: 'ماكينة جر',
    slug: 'ماكينة-جر',
    description: 'desc',
    descriptionAr: 'وصف',
    brand: 'Ziehl',
    isActive: true,
    minStock: 5,
    length: 1,
    width: 2,
    height: 3,
    weight: 4,
    images: ['https://cdn/a.jpg', 'https://cdn/b.jpg'],
    specifications: { power: '5kW' },
    category: { slug: 'traction' },
  } as any;

  it('emits every catalog column, in order', () => {
    const [row] = service.toRows([item]);
    expect(Object.keys(row)).toEqual([...CATALOG_COLUMNS]);
  });

  it('flattens images to a comma-separated list and specs to JSON', () => {
    const [row] = service.toRows([item]);
    expect(row.images).toBe('https://cdn/a.jpg,https://cdn/b.jpg');
    expect(JSON.parse(row.specifications)).toEqual({ power: '5kW' });
  });

  it('writes the category slug, not its id', () => {
    const [row] = service.toRows([item]);
    expect(row.categorySlug).toBe('traction');
  });

  it('writes isActive as TRUE/FALSE', () => {
    expect(service.toRows([item])[0].isActive).toBe('TRUE');
    expect(service.toRows([{ ...item, isActive: false }])[0].isActive).toBe('FALSE');
  });

  it('renders nulls as blanks rather than the string "null"', () => {
    const bare = {
      ...item,
      nameAr: null,
      brand: null,
      images: null,
      specifications: null,
      length: null,
    };
    const [row] = service.toRows([bare]);
    expect(row.nameAr).toBe('');
    expect(row.brand).toBe('');
    expect(row.images).toBe('');
    expect(row.specifications).toBe('');
    expect(row.length).toBe('');
  });

  it('is a pure projection — the same item always yields the same row', () => {
    // toRows feeds both the export and the round-trip guarantee, so it must not
    // depend on anything outside its argument.
    expect(service.toRows([item])).toEqual(service.toRows([item]));
  });

  it('preserves Arabic text through an xlsx round-trip', () => {
    const rows = service.toRows([item]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Items');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    const back = XLSX.utils.sheet_to_json(
      XLSX.read(buf, { type: 'buffer' }).Sheets.Items,
    ) as any[];
    expect(back[0].nameAr).toBe('ماكينة جر');
  });
});

describe('sheetNameFor', () => {
  it('strips characters Excel refuses in a sheet name', () => {
    expect(sheetNameFor('Doors / Rails: [A]*?', new Set())).toBe('Doors Rails A');
  });

  it('caps the name at 31 characters', () => {
    expect(sheetNameFor('x'.repeat(40), new Set())).toHaveLength(31);
  });

  it('never starts with "_" — that prefix marks a sheet the import skips', () => {
    expect(sheetNameFor('_hidden', new Set())).toBe('hidden');
  });

  it('dedupes case-insensitively, still within 31 characters', () => {
    const taken = new Set<string>();
    expect(sheetNameFor('Rails', taken)).toBe('Rails');
    expect(sheetNameFor('rails', taken)).toBe('rails (2)');
    const long = 'y'.repeat(31);
    sheetNameFor(long, taken);
    const second = sheetNameFor(long, taken);
    expect(second).toHaveLength(31);
    expect(second.endsWith(' (2)')).toBe(true);
  });

  it('falls back to a placeholder when nothing printable is left', () => {
    expect(sheetNameFor('///', new Set())).toBe('Sheet');
  });
});

describe('CatalogIoService.export', () => {
  const main = { id: 'm', name: 'Main', nameAr: 'رئيسي', order: 0, parent: null };
  const doors = { id: 'd', name: 'Doors', nameAr: 'أبواب', order: 1, parentId: 'm', parent: main };
  const rails = { id: 'r', name: 'Rails', nameAr: 'قضبان', order: 0, parentId: 'm', parent: main };
  const item = (id: string, category: any) => ({
    id,
    name: id,
    isActive: true,
    minStock: 0,
    categoryId: category.id,
    category: { ...category, slug: category.name.toLowerCase() },
  });

  const exportOf = async (items: any[]) => {
    const prisma = { item: { findMany: jest.fn().mockResolvedValue(items) } };
    const service = new CatalogIoService(prisma as any, {} as any, {} as any);
    return XLSX.read(await service.export({} as any, ['x']), { type: 'buffer' });
  };

  it('puts each sub-category on its own sheet, after an instructions sheet', async () => {
    const workbook = await exportOf([item('a', doors), item('b', rails), item('c', doors)]);
    // Sub-categories follow their admin-defined order, not alphabetical.
    expect(workbook.SheetNames).toEqual([INSTRUCTIONS_SHEET, 'قضبان', 'أبواب']);
    const doorsRows = XLSX.utils.sheet_to_json(workbook.Sheets['أبواب']) as any[];
    expect(doorsRows.map((r) => r.id)).toEqual(['a', 'c']);
  });

  it('writes the full column header even on every sheet', async () => {
    const workbook = await exportOf([item('a', doors)]);
    const [header] = XLSX.utils.sheet_to_json(workbook.Sheets['أبواب'], { header: 1 }) as any[];
    expect(header).toEqual([...CATALOG_COLUMNS]);
  });

  it('opens right-to-left', async () => {
    const workbook = await exportOf([item('a', doors)]);
    expect(workbook.Workbook?.Views?.[0]?.RTL).toBe(true);
  });

  it('still produces a valid workbook when nothing matches', async () => {
    const workbook = await exportOf([]);
    expect(workbook.SheetNames).toEqual([INSTRUCTIONS_SHEET]);
  });
});

describe('CatalogIoService.parseRows (multi-sheet)', () => {
  const sub = { id: 'sub-1', slug: 'doors', parentId: 'main-1' };
  const existing = [
    { id: 'item-1', categoryId: 'sub-1' },
    { id: 'item-2', categoryId: 'sub-1' },
  ];
  const service = new CatalogIoService(
    {
      category: { findMany: jest.fn().mockResolvedValue([sub]) },
      item: { findMany: jest.fn().mockResolvedValue(existing) },
    } as any,
    {} as any,
    {} as any,
  );

  const book = (sheets: Record<string, any[][]>) => {
    const workbook = XLSX.utils.book_new();
    for (const [name, rows] of Object.entries(sheets)) {
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), name);
    }
    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  };

  it('reads every sheet and tags each row with its sheet and real row number', async () => {
    const { rows } = await service.parseRows(
      book({
        A: [['id', 'name'], ['item-1', 'One']],
        B: [['id', 'name'], [], ['item-2', 'Two']],
      }),
    );
    expect(rows.map(({ sheet, row, action }) => ({ sheet, row, action }))).toEqual([
      { sheet: 'A', row: 2, action: 'update' },
      // The blank line is skipped, but the row number still matches Excel.
      { sheet: 'B', row: 3, action: 'update' },
    ]);
  });

  it('skips sheets whose name starts with "_"', async () => {
    const { rows } = await service.parseRows(
      book({ _notes: [['anything'], ['here']], A: [['id'], ['item-1']] }),
    );
    expect(rows).toHaveLength(1);
  });

  it('accepts any subset and order of columns', async () => {
    const { rows } = await service.parseRows(
      book({ A: [['nameAr', 'id'], ['جديد', 'item-1']] }),
    );
    expect(rows[0].action).toBe('update');
    expect(rows[0].payload).toEqual({ nameAr: 'جديد' });
  });

  it('refuses a sheet that has dropped the id column', async () => {
    // Without it every row would silently become a NEW product — a duplicate
    // of the whole sheet.
    await expect(
      service.parseRows(book({ A: [['name'], ['One']] })),
    ).rejects.toThrow(/"A".*id/);
  });

  it('warns about columns it does not recognise instead of ignoring them silently', async () => {
    const { warnings } = await service.parseRows(
      book({ A: [['id', 'الاسم'], ['item-1', 'x']] }),
    );
    expect(warnings).toEqual([expect.stringContaining('الاسم')]);
  });

  it('flags a product that appears twice across sheets', async () => {
    const { rows } = await service.parseRows(
      book({ A: [['id'], ['item-1']], B: [['id'], ['item-1']] }),
    );
    expect(rows[0].action).toBe('update');
    expect(rows[1].action).toBe('error');
    expect(rows[1].error).toMatch(/"A".*row 2/);
  });

  it('refuses a workbook with no product sheets at all', async () => {
    await expect(service.parseRows(book({ _only: [['x']] }))).rejects.toThrow(
      /no product sheets/i,
    );
  });
});

describe('CatalogIoService — the delete column', () => {
  const sub = { id: 'sub-1', slug: 'doors', parentId: 'main-1' };
  const existing = [
    { id: 'item-1', categoryId: 'sub-1' },
    { id: 'item-2', categoryId: 'sub-1' },
  ];
  const makeService = (itemsAdmin: any = {}) =>
    new CatalogIoService(
      {
        category: { findMany: jest.fn().mockResolvedValue([sub]) },
        item: { findMany: jest.fn().mockResolvedValue(existing) },
      } as any,
      {} as any,
      itemsAdmin,
    );

  const book = (rows: any[][]) => {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), 'A');
    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  };

  it('is exported blank, so a re-import deletes nothing', () => {
    const service = makeService();
    const [row] = service.toRows([{ id: 'x', name: 'x', category: { slug: 's' } }]);
    expect(row.delete).toBe('');
  });

  it('TRUE marks the row for deletion, ignoring the rest of its cells', async () => {
    const { rows } = await makeService().parseRows(
      book([
        ['id', 'delete', 'specifications'],
        ['item-1', 'TRUE', '{not json'],
      ]),
    );
    expect(rows[0]).toMatchObject({ action: 'delete', itemId: 'item-1' });
  });

  it('FALSE or blank leaves it an ordinary update', async () => {
    const { rows } = await makeService().parseRows(
      book([['id', 'delete'], ['item-1', 'FALSE'], ['item-2', '']]),
    );
    expect(rows.map((r) => r.action)).toEqual(['update', 'update']);
  });

  it('needs an id — a new row cannot be deleted', async () => {
    const { rows } = await makeService().parseRows(
      book([['id', 'name', 'delete'], ['', 'New', 'TRUE']]),
    );
    expect(rows[0].action).toBe('error');
    expect(rows[0].error).toMatch(/delete.*id/i);
  });

  it('rejects anything that is not TRUE/FALSE', async () => {
    const { rows } = await makeService().parseRows(
      book([['id', 'delete'], ['item-1', 'maybe']]),
    );
    expect(rows[0].action).toBe('error');
  });

  it('a dry run reports products that cannot be deleted, and deletes nothing', async () => {
    const itemsAdmin = {
      partitionDeletable: jest.fn().mockResolvedValue({
        deletable: ['item-1'],
        skipped: [{ id: 'item-2', name: 'Two', reason: 'used in orders' }],
      }),
      bulk: jest.fn(),
    };
    const report = await makeService(itemsAdmin).import(
      'admin',
      book([['id', 'delete'], ['item-1', 'TRUE'], ['item-2', 'TRUE']]),
      true,
    );
    expect(report.deleted).toBe(1);
    expect(report.errors).toBe(1);
    expect(report.rows[1].error).toMatch(/used in orders.*isActive/);
    expect(itemsAdmin.bulk).not.toHaveBeenCalled();
  });

  it('a real import deletes through the audited bulk path', async () => {
    const itemsAdmin = {
      partitionDeletable: jest
        .fn()
        .mockResolvedValue({ deletable: ['item-1'], skipped: [] }),
      bulk: jest.fn().mockResolvedValue({ affected: 1, skipped: [] }),
    };
    const report = await makeService(itemsAdmin).import(
      'admin',
      book([['id', 'delete'], ['item-1', 'TRUE']]),
      false,
    );
    expect(itemsAdmin.bulk).toHaveBeenCalledWith('admin', {
      action: 'delete',
      ids: ['item-1'],
    });
    expect(report.deleted).toBe(1);
  });
});
