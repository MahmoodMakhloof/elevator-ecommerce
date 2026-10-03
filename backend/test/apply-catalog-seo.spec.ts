import { planItems, validateSeoFile } from '../prisma/apply-catalog-seo';
import type { DbItem, SeoFile, SeoItem } from '../prisma/apply-catalog-seo';

const item = (over: Partial<SeoItem> = {}): SeoItem => ({
  key: 'ماكينة-مونتناري-10-حصان',
  originalNameAr: 'ماكينة مونتناري 10 حصان',
  status: 'active',
  name: 'Montanari Elevator Machine 10 HP',
  nameAr: 'ماكينة مصعد مونتناري 10 حصان — إيطالي',
  brandSlug: 'montanari',
  description: 'x',
  descriptionAr: 'x',
  seoTitle: 'سعر ماكينة مصعد مونتناري 10 حصان | مونترا',
  seoDescription: 'y',
  specs: { القدرة: '10 حصان' },
  ...over,
});

const file = (items: SeoItem[]): SeoFile => ({
  brands: [{ slug: 'montanari', name: 'Montanari', nameAr: 'مونتناري' }],
  items,
});

const row = (over: Partial<DbItem> = {}): DbItem => ({
  id: 'i-1',
  slug: 'ماكينة-مونتناري-10-حصان',
  nameAr: 'ماكينة مونتناري 10 حصان',
  isActive: true,
  ...over,
});

describe('validateSeoFile', () => {
  it('accepts a well-formed file', () => {
    expect(validateSeoFile(file([item()]))).toEqual([]);
  });

  it('rejects an item pointing at a brand the file does not define', () => {
    expect(validateSeoFile(file([item({ brandSlug: 'sicor' })]))).toEqual([
      expect.stringContaining('unknown brand "sicor"'),
    ]);
  });

  it('rejects repeated keys and a non-url-safe brand slug', () => {
    const f = file([item(), item()]);
    f.brands.push({ slug: 'Alberto Sassi', name: 'Alberto Sassi', nameAr: 'ألبرتو ساسي' });
    const errors = validateSeoFile(f);
    expect(errors).toEqual(
      expect.arrayContaining([expect.stringContaining('repeated'), expect.stringContaining('url-safe')]),
    );
  });

  it('rejects snippets longer than the columns hold', () => {
    expect(validateSeoFile(file([item({ seoTitle: 'a'.repeat(256) })]))).toEqual([
      expect.stringContaining('seoTitle too long'),
    ]);
  });
});

describe('planItems', () => {
  it('matches by slug', () => {
    const plan = planItems(file([item()]), [row()]);
    expect(plan.matched).toEqual([{ item: item(), dbId: 'i-1', reactivate: false }]);
    expect(plan.missing).toEqual([]);
  });

  it('falls back to the original Arabic name when the slug differs', () => {
    const plan = planItems(file([item()]), [row({ slug: 'ماكينة-مونتناري-10-حصان-2' })]);
    expect(plan.matched.map((m) => m.dbId)).toEqual(['i-1']);
  });

  it('refuses an ambiguous name match rather than guessing', () => {
    const plan = planItems(file([item({ key: 'other' })]), [
      row({ id: 'a', slug: 'x' }),
      row({ id: 'b', slug: 'y' }),
    ]);
    expect(plan.matched).toEqual([]);
    expect(plan.missing.map((m) => m.key)).toEqual(['other']);
  });

  it('re-activates a hidden product only when the file marks it hidden', () => {
    const hidden = planItems(file([item({ status: 'hidden' })]), [row({ isActive: false })]);
    expect(hidden.matched[0].reactivate).toBe(true);

    // A product someone hid that the file believes active stays hidden.
    const keep = planItems(file([item({ status: 'active' })]), [row({ isActive: false })]);
    expect(keep.matched[0].reactivate).toBe(false);
  });

  it('flags two entries that resolve to the same product', () => {
    const plan = planItems(
      file([item(), item({ key: 'dup', originalNameAr: 'ماكينة مونتناري 10 حصان' })]),
      [row()],
    );
    expect(plan.duplicates).toEqual(['dup']);
  });

  it('reports products deleted from the database as missing', () => {
    const plan = planItems(file([item()]), []);
    expect(plan.missing.map((m) => m.key)).toEqual([item().key]);
  });
});
