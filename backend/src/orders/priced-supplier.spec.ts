import {
  displayedMarginOf,
  groupByPreferredSupplier,
  marginRow,
  parseFlag,
  pickPricedSuppliers,
  readFlag,
} from './priced-supplier';

describe('parseFlag / readFlag', () => {
  it('reads common true/false spellings and falls back otherwise', () => {
    expect(parseFlag('true', false)).toBe(true);
    expect(parseFlag(' OFF ', true)).toBe(false);
    expect(parseFlag('0', true)).toBe(false);
    expect(parseFlag('maybe', true)).toBe(true);
    expect(parseFlag(undefined, false)).toBe(false);
  });

  it('a missing row or a failed read is the fallback', async () => {
    expect(await readFlag({ systemSetting: { findUnique: async () => null } }, 'k', true)).toBe(true);
    expect(await readFlag({ systemSetting: { findUnique: async () => { throw new Error('db'); } } }, 'k', false)).toBe(false);
    expect(await readFlag({ systemSetting: { findUnique: async () => ({ value: 'false' }) } }, 'k', true)).toBe(false);
  });
});

describe('pickPricedSuppliers (checkout)', () => {
  const viable = [
    { id: 'l1', itemId: 'a', supplierId: 'S1' },
    { id: 'l2', itemId: 'a', supplierId: 'S2' },
    { id: 'l3', itemId: 'b', supplierId: 'S2' },
  ];

  it('keeps each line on its priced supplier when it is viable', () => {
    const { picked, rest } = pickPricedSuppliers(
      [{ itemId: 'a', quantity: 1 }, { itemId: 'b', quantity: 2 }],
      new Map([['a', 'S1'], ['b', 'S2']]),
      viable,
    );
    expect(picked.get('a')!.id).toBe('l1');
    expect(picked.get('b')!.id).toBe('l3');
    expect(rest).toEqual([]);
  });

  it('falls back for lines whose priced supplier is not viable (out of stock, gated, over ceiling)', () => {
    const { picked, rest } = pickPricedSuppliers(
      [{ itemId: 'a', quantity: 1 }, { itemId: 'b', quantity: 2 }, { itemId: 'c', quantity: 1 }],
      new Map([['a', 'S1'], ['b', 'S9'], ['c', undefined]]),
      viable,
    );
    expect([...picked.keys()]).toEqual(['a']);
    expect(rest.map((r) => r.itemId)).toEqual(['b', 'c']);
  });
});

describe('groupByPreferredSupplier (sub-orders)', () => {
  const items = [
    { id: 'oi1', itemId: 'a', quantity: 2, preferredSupplierId: 'S1' },
    { id: 'oi2', itemId: 'b', quantity: 1, preferredSupplierId: 'S1' },
    { id: 'oi3', itemId: 'c', quantity: 5, preferredSupplierId: 'S2' },
    { id: 'oi4', itemId: 'd', quantity: 1, preferredSupplierId: null },
  ];

  it('groups items by their preferred supplier while it is eligible with stock', () => {
    const { groups, rest } = groupByPreferredSupplier(items, [
      { itemId: 'a', supplierId: 'S1', stock: 2 },
      { itemId: 'b', supplierId: 'S1', stock: 9 },
      { itemId: 'c', supplierId: 'S2', stock: 4 }, // not enough
    ]);
    expect(groups).toEqual([{ traderId: 'S1', orderItemIds: ['oi1', 'oi2'], itemIds: ['a', 'b'] }]);
    expect(rest.map((r) => r.id)).toEqual(['oi3', 'oi4']);
  });

  it('a supplier filtered out by the gates (absent from eligible) falls back', () => {
    const { groups, rest } = groupByPreferredSupplier(items.slice(0, 1), []);
    expect(groups).toEqual([]);
    expect(rest.map((r) => r.id)).toEqual(['oi1']);
  });
});

describe('displayed vs actual margin', () => {
  it('displayed margin = Σ (price − priced supplier price) × qty', () => {
    expect(
      displayedMarginOf([
        { price: 110, quantity: 2, pricedSupplierPrice: 100, internalSupplierPrice: 95 },
        { price: 50, quantity: 1, pricedSupplierPrice: null, internalSupplierPrice: 45 },
      ]),
    ).toBe(25);
  });

  it('actual = active assigned sub-orders; difference and supplierChanged', () => {
    const row = marginRow({
      displayedMargin: 20,
      adminMargin: 25,
      orderItems: [{ pricedSupplierId: 'S1', reservedSupplierId: 'S1' }],
      subOrders: [
        { status: 'CONFIRMED', traderId: 'S2', adminMargin: 12 },
        { status: 'REJECTED', traderId: 'S1', adminMargin: 20 },
      ],
    });
    expect(row).toEqual({ displayedMargin: 20, checkoutMargin: 25, actualMargin: 12, difference: -8, supplierChanged: true, negativeMargin: false });
  });

  it('no assigned sub-order yet → actual null, nothing changed', () => {
    const row = marginRow({ displayedMargin: 10, adminMargin: 10, orderItems: [{ pricedSupplierId: 'S1', reservedSupplierId: 'S1' }], subOrders: [] });
    expect(row.actualMargin).toBe(null);
    expect(row.difference).toBe(null);
    expect(row.supplierChanged).toBe(false);
  });
});

describe('price lock at assignment (lockedUnitCost)', () => {
  const { lockedUnitCost, marginRow: mr } = require('./priced-supplier');
  const line = { pricedSupplierId: 's-1', pricedSupplierPrice: 80 };
  it('the priced supplier is paid the checkout price even after raising its listing', () => {
    expect(lockedUnitCost(line, 's-1', 95)).toEqual({ unit: 80, locked: true, listingPrice: 95, lockedPrice: 80 });
  });
  it('but is paid its current price when it lowered its listing (owner decision)', () => {
    expect(lockedUnitCost(line, 's-1', 70)).toEqual({ unit: 70, locked: false, listingPrice: 70, lockedPrice: 80 });
    expect(lockedUnitCost(line, 's-1', 80)).toEqual(expect.objectContaining({ unit: 80, locked: false }));
  });
  it('any other supplier is paid its current listing', () => {
    expect(lockedUnitCost(line, 's-2', 95)).toEqual(expect.objectContaining({ unit: 95, locked: false }));
    expect(lockedUnitCost({ pricedSupplierId: 's-1', pricedSupplierPrice: null }, 's-1', 95).locked).toBe(false);
  });
  it('the margin report flags a negative margin', () => {
    const row = mr({ displayedMargin: 10, subOrders: [{ status: 'ASSIGNED', traderId: 's-2', adminMargin: -5 }], orderItems: [] });
    expect(row.negativeMargin).toBe(true);
    expect(mr({ displayedMargin: 10, subOrders: [{ status: 'ASSIGNED', traderId: 's-2', adminMargin: 5 }] }).negativeMargin).toBe(false);
  });
});
