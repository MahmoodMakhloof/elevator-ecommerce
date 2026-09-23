import { SUB_CATEGORIES, classify } from '../prisma/seed-subcategories';

const allLeaves = SUB_CATEGORIES.flatMap((main) => main.children);
const leafOf = (name: string, nameAr: string | null = null) =>
  classify(name, nameAr, allLeaves)?.slug ?? null;

describe('seed-subcategories', () => {
  it('gives every stranded main at least one leaf', () => {
    expect(SUB_CATEGORIES.map((m) => m.slug).sort()).toEqual([
      'accessories',
      'cables',
      'rails',
      'safety-equipment',
    ]);
    for (const main of SUB_CATEGORIES) {
      expect(main.children.length).toBeGreaterThan(0);
    }
  });

  it('keeps every slug unique and away from the curated catalog slugs', () => {
    const slugs = allLeaves.map((c) => c.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    // A handful of curated (montra-catalog.xlsx) leaf slugs that cover the same
    // goods: reusing one would silently re-parent a live category.
    for (const curated of [
      'governors-and-safety-gear',
      'photocells-and-light-curtains',
      'travelling-cables',
      'steel-wire-ropes',
      'guide-rails',
      'rail-brackets-and-fishplates',
      'guide-shoes-and-liners',
      'call-stations-and-cops',
      'push-buttons-and-indicators',
      'emergency-rescue-devices',
      'cabin-accessories',
      'wires-and-rolls',
      'terminals-and-trunking',
    ]) {
      expect(slugs).not.toContain(curated);
    }
  });

  it('is bilingual everywhere', () => {
    for (const leaf of allLeaves) {
      expect(leaf.name).toMatch(/[A-Za-z]/);
      expect(leaf.nameAr).toMatch(/[؀-ۿ]/);
      expect(leaf.descriptionAr).toMatch(/[؀-ۿ]/);
    }
  });

  // The 24 products that sit directly on the four mains today (prisma/seed.ts).
  it.each([
    ['Steel Suspension Cable 12mm', 'suspension-ropes'],
    ['Steel Suspension Cable 10mm', 'suspension-ropes'],
    ['Steel Suspension Cable 8mm', 'suspension-ropes'],
    ['Traveling Cable 24 Core', 'flat-travelling-cables'],
    ['Compensation Chain 5kg/m', 'compensation-chains'],
    ['Guide Rail T89 Standard', 'guide-rail-profiles'],
    ['Guide Rail T70 Light', 'guide-rail-profiles'],
    ['Guide Rail T127 Heavy-Duty', 'guide-rail-profiles'],
    ['Rail Brackets T89 Set', 'rail-brackets-and-fixings'],
    ['Progressive Safety Gear', 'safety-gear-brakes'],
    ['Instantaneous Safety Gear', 'safety-gear-brakes'],
    ['Overspeed Governor', 'overspeed-governors'],
    ['Buffer Oil Type 1000kg', 'buffers-and-shock-absorbers'],
    ['Buffer Spring Type 630kg', 'buffers-and-shock-absorbers'],
    ['Car Operating Panel Stainless Steel', 'operating-panels'],
    ['Landing Operating Panel', 'operating-panels'],
    ['Emergency Alarm Bell', 'emergency-and-rescue-devices'],
    ['ARD (Automatic Rescue Device)', 'emergency-and-rescue-devices'],
    ['Position Encoder', 'sensors-and-encoders'],
    ['Door Operator VVVF', 'door-operators'],
    ['Light Curtain Safety Device', 'safety-switches-and-photocells'],
    ['Floor Indicator LED Display', 'indicators-and-displays'],
    ['Counterweight Guide Shoe', 'rail-guide-shoes'],
    ['Car Top Inspection Box', 'car-and-shaft-accessories'],
  ])('files "%s" under %s', (name, slug) => {
    expect(leafOf(name)).toBe(slug);
  });

  it('falls back to the Arabic name when the English one says nothing', () => {
    expect(leafOf('SKU-4412', 'كابل تعليق فولاذي 12 مم')).toBe('suspension-ropes');
    expect(leafOf('SKU-9001', 'مخمد زيتي 1000 كجم')).toBe('buffers-and-shock-absorbers');
  });

  it('leaves anything it cannot place on exactly one leaf alone', () => {
    expect(leafOf('Mystery Part 7')).toBeNull();
    // Matches both the buffer rule and the guide-shoe rule: ambiguous, not moved.
    expect(leafOf('Buffer Guide Shoe Combo')).toBeNull();
  });
});
