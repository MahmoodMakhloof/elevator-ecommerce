import { estimateForShipment, exceedsWarn, groupBySupplier, variancePct } from './shipping-estimate';

describe('shipping estimate', () => {
  it('groups cart lines per expected supplier shipment', () => {
    const groups = groupBySupplier(
      [{ itemId: 'a', quantity: 1 }, { itemId: 'b', quantity: 2 }, { itemId: 'c', quantity: 1 }],
      new Map([['a', 'S1'], ['b', 'S1'], ['c', null]]),
    );
    expect(groups).toEqual([
      { supplierId: 'S1', lines: [{ itemId: 'a', quantity: 1 }, { itemId: 'b', quantity: 2 }] },
      { supplierId: null, lines: [{ itemId: 'c', quantity: 1 }] },
    ]);
  });

  it('variance is |final − estimate| / estimate in percent', () => {
    expect(variancePct(200, 250)).toBe(25);
    expect(variancePct(200, 150)).toBe(25);
    expect(variancePct(0, 150)).toBe(null);
    expect(variancePct(null, 150)).toBe(null);
  });

  it('warns only strictly above a positive threshold', () => {
    expect(exceedsWarn(25, 25)).toBe(false);
    expect(exceedsWarn(25.5, 25)).toBe(true);
    expect(exceedsWarn(90, 0)).toBe(false);
    expect(exceedsWarn(null, 10)).toBe(false);
  });

  it('finds the checkout estimate of a shipment (same supplier, or share of another row)', () => {
    const detail = [
      { supplierId: 'S1', itemIds: ['a', 'b'], shippingClass: 'SMALL', estimate: 200 },
      { supplierId: 'S2', itemIds: ['c'], shippingClass: 'LARGE', estimate: 1800 },
    ];
    expect(estimateForShipment(detail, { traderId: 'S1', itemIds: ['a', 'b'] })).toBe(200);
    // Reassigned to S3: half of S1's row by items.
    expect(estimateForShipment(detail, { traderId: 'S3', itemIds: ['a'] })).toBe(100);
    expect(estimateForShipment(detail, { traderId: 'S1', itemIds: ['z'] })).toBe(null);
    expect(estimateForShipment(null, { traderId: 'S1', itemIds: ['a'] })).toBe(null);
  });
});
