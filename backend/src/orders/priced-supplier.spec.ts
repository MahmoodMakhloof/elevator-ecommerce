import {
  displayedMarginOf,
  marginRow,
  parseFlag,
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
