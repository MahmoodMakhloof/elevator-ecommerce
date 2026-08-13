import * as XLSX from 'xlsx';
import { CatalogIoService, CATALOG_COLUMNS } from './catalog-io.service';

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
