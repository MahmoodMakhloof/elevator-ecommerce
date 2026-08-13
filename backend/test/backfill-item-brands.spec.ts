import { KNOWN_UNLINKABLE, planBackfill } from '../prisma/backfill-item-brands';
import type { BackfillBrand, BackfillItem } from '../prisma/backfill-item-brands';

const BRANDS: BackfillBrand[] = [
  { id: 'b-egec', name: 'EGEC' },
  { id: 'b-falcon', name: 'Falcon' },
  { id: 'b-gamal', name: 'El Gamal Elevator Supplies' },
];

const item = (over: Partial<BackfillItem> = {}): BackfillItem => ({
  id: 'i-1',
  brand: 'EGEC',
  brandId: null,
  ...over,
});

describe('planBackfill', () => {
  it('links an item whose brand text matches a brand name exactly', () => {
    const plan = planBackfill([item()], BRANDS);
    expect(plan.links).toEqual([{ itemId: 'i-1', brandId: 'b-egec' }]);
    expect(plan.unmatched).toEqual([]);
  });

  // The one hand-entered row in production is lowercase `falcon`.
  it('folds case and whitespace when matching', () => {
    const plan = planBackfill([item({ brand: '  falcon ' })], BRANDS);
    expect(plan.links).toEqual([{ itemId: 'i-1', brandId: 'b-falcon' }]);
  });

  it('leaves an item with no brand text alone', () => {
    const plan = planBackfill([item({ brand: null })], BRANDS);
    expect(plan.links).toEqual([]);
    expect(plan.unmatched).toEqual([]);
  });

  it('never overwrites a brandId that is already set', () => {
    const plan = planBackfill([item({ brand: 'EGEC', brandId: 'b-something-else' })], BRANDS);
    expect(plan.links).toEqual([]);
    expect(plan.alreadyLinked).toBe(1);
  });

  it('reports a brand text that matches nothing', () => {
    const plan = planBackfill([item({ brand: 'Kone' })], BRANDS);
    expect(plan.links).toEqual([]);
    expect(plan.unmatched).toEqual(['Kone']);
  });

  it('does not report a brand text that is known to be unlinkable', () => {
    const plan = planBackfill([item({ brand: KNOWN_UNLINKABLE[0] })], BRANDS);
    expect(plan.links).toEqual([]);
    expect(plan.unmatched).toEqual([]);
    expect(plan.deliberatelyUnlinked).toBe(1);
  });

  it('reports each unmatched brand text once, however many items use it', () => {
    const plan = planBackfill(
      [item({ id: 'a', brand: 'Kone' }), item({ id: 'b', brand: 'kone' })],
      BRANDS,
    );
    expect(plan.unmatched).toEqual(['Kone']);
  });

  it('counts links per brand so the run can be checked against expectations', () => {
    const plan = planBackfill(
      [
        item({ id: 'a', brand: 'EGEC' }),
        item({ id: 'b', brand: 'EGEC' }),
        item({ id: 'c', brand: 'El Gamal Elevator Supplies' }),
      ],
      BRANDS,
    );
    expect(plan.countByBrand).toEqual({ EGEC: 2, 'El Gamal Elevator Supplies': 1 });
  });

  it('treats the competitor brand as deliberately unlinked rather than an error', () => {
    expect(KNOWN_UNLINKABLE).toContain('Elevators — Egylifts');
  });
});
