import {
  MAX_CATALOG_IMAGES,
  STORE_ITEM_ID,
  acceptUsedOf,
  batchSizes,
  capUsage,
  catalogImages,
  catalogSnapshot,
  conditionOf,
  groupByBatch,
  mergeImages,
  ownExtraImages,
} from './market-batch';

/** Quote cart (v11) pure rules: catalog snapshot, photos, condition, cap, grouping. */
describe('market-batch: catalog snapshot', () => {
  const item = {
    id: 'item-1',
    name: 'Door operator',
    nameAr: 'مشغل باب',
    description: 'Fermator VVVF',
    descriptionAr: 'مشغل فيرماتور',
    categoryId: 'cat-1',
    images: ['/uploads/a.jpg', '  /uploads/b.jpg ', 42, '/uploads/a.jpg', '/uploads/c.jpg', '/uploads/d.jpg'],
  };

  it('takes name and description in the reader language (Arabic first), category and catalog photos', () => {
    expect(catalogSnapshot(item, 'ar')).toEqual({
      title: 'مشغل باب',
      description: 'مشغل فيرماتور',
      categoryId: 'cat-1',
      images: ['/uploads/a.jpg', '/uploads/b.jpg', '/uploads/c.jpg'],
    });
    expect(catalogSnapshot(item, 'en').title).toBe('Door operator');
    expect(catalogSnapshot({ ...item, nameAr: null, descriptionAr: null }, 'ar')).toMatchObject({ title: 'Door operator', description: 'Fermator VVVF' });
    expect(catalogSnapshot({ ...item, description: null, descriptionAr: '  ' }, 'ar').description).toBeNull();
  });

  it('catalog photos: strings only, trimmed, no duplicates, capped', () => {
    expect(catalogImages(item.images)).toHaveLength(MAX_CATALOG_IMAGES);
    expect(catalogImages(null)).toEqual([]);
    expect(catalogImages('x')).toEqual([]);
    expect(catalogImages(item.images, 1)).toEqual(['/uploads/a.jpg']);
  });

  it('the customer photos come after the catalog ones; catalog photos sent back are dropped', () => {
    const catalog = ['/uploads/a.jpg', '/uploads/b.jpg'];
    expect(ownExtraImages(['/uploads/a.jpg', 'market-files/p1.jpg', 'market-files/p1.jpg'], catalog)).toEqual(['market-files/p1.jpg']);
    expect(mergeImages(catalog, ['market-files/p1.jpg', '/uploads/b.jpg'])).toEqual(['/uploads/a.jpg', '/uploads/b.jpg', 'market-files/p1.jpg']);
    expect(ownExtraImages(undefined, catalog)).toEqual([]);
  });

  it('store item ids are short opaque strings', () => {
    expect(STORE_ITEM_ID.test('3f0c9a52-6b7e-4c1e-9d55-0b2f2b6f1a10')).toBe(true);
    expect(STORE_ITEM_ID.test('../etc')).toBe(false);
    expect(STORE_ITEM_ID.test('')).toBe(false);
  });
});

describe('market-batch: condition ↔ «أقبل قطع مستعملة»', () => {
  it('ANY accepts used parts, NEW (default) does not', () => {
    expect(acceptUsedOf('ANY')).toBe(true);
    expect(acceptUsedOf('NEW')).toBe(false);
    expect(acceptUsedOf(undefined)).toBe(false);
    expect(conditionOf(true)).toBe('ANY');
    expect(conditionOf(false)).toBe('NEW');
  });
});

describe('market-batch: daily cap counts a batch once', () => {
  it('singles count one each, a batch of any size counts one', () => {
    expect(capUsage([])).toBe(0);
    expect(capUsage([{ batchId: null }, { batchId: null }])).toBe(2);
    expect(capUsage([{ batchId: 'b1' }, { batchId: 'b1' }, { batchId: 'b1' }, { batchId: null }])).toBe(2);
    expect(capUsage([{ batchId: 'b1' }, { batchId: 'b2' }])).toBe(2);
  });
});

describe('market-batch: grouping and sizes', () => {
  it('groups rows of the same batch together, keeps the rest one per group, in order', () => {
    const rows = [
      { id: 1, b: null },
      { id: 2, b: 'x' },
      { id: 3, b: 'y' },
      { id: 4, b: 'x' },
      { id: 5, b: undefined },
    ];
    expect(groupByBatch(rows, (r) => r.b).map((g) => g.map((r) => r.id))).toEqual([[1], [2, 4], [3], [5]]);
  });

  it('reads Prisma groupBy counts (number or { _all })', () => {
    const m = batchSizes([
      { batchId: 'a', _count: { _all: 3 } },
      { batchId: 'b', _count: 2 },
      { batchId: null, _count: { _all: 9 } },
    ]);
    expect(m.get('a')).toBe(3);
    expect(m.get('b')).toBe(2);
    expect(m.size).toBe(2);
  });
});
