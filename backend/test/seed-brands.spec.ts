import { validateBrands } from '../prisma/seed-brands';
import type { BrandRow } from '../prisma/seed-brands';

const brand = (over: Partial<BrandRow> = {}): BrandRow => ({
  name: 'EGEC',
  nameAr: null,
  slug: 'egec',
  logo: 'media/brands/egec/abc123.webp',
  ...over,
});

describe('seed-brands', () => {
  it('accepts a well-formed set of brands', () => {
    expect(validateBrands([brand(), brand({ name: 'OTAK', slug: 'otak' })])).toEqual([]);
  });

  it('rejects a brand with a blank name', () => {
    expect(validateBrands([brand({ name: '  ' })])).toContainEqual(
      expect.stringMatching(/blank name/i),
    );
  });

  it('rejects a brand with a blank slug', () => {
    expect(validateBrands([brand({ slug: '' })])).toContainEqual(
      expect.stringMatching(/blank slug/i),
    );
  });

  it('rejects duplicate slugs', () => {
    const errors = validateBrands([brand(), brand({ name: 'Other' })]);
    expect(errors).toContainEqual(expect.stringMatching(/duplicate brand slug.*egec/i));
  });

  // `items.brand` is joined to `brands.name` case-insensitively by the backfill, so two
  // brands differing only in case would make that join ambiguous.
  it('rejects names that collide case-insensitively', () => {
    const errors = validateBrands([
      brand({ name: 'Falcon', slug: 'falcon' }),
      brand({ name: 'falcon', slug: 'falcon-2' }),
    ]);
    expect(errors).toContainEqual(expect.stringMatching(/duplicate brand name.*falcon/i));
  });

  it('accepts a brand with no logo', () => {
    expect(validateBrands([brand({ logo: null })])).toEqual([]);
  });
});
