import { categoryPrompt, productPrompt, specLines } from './studio-prompts';

const LOCK = { name: 'Door lock', nameAr: 'كالون باب', brand: 'Prisma', category: 'Doors', specifications: { Voltage: '24V', url: 'https://x.example', السعر: '280' } };

describe('productPrompt', () => {
  it('with a photo: the same part again, nothing redesigned, nothing added', () => {
    const p = productPrompt(LOCK, { hasReference: true });
    expect(p).toContain('Part: Door lock (كالون باب).');
    expect(p).toContain('Brand: Prisma.');
    expect(p).toContain('Details: Voltage: 24V.');
    expect(p).toMatch(/exact part/);
    expect(p).toMatch(/Do not add, remove or redesign/);
    expect(p).toMatch(/no logo and no watermark/);
    expect(p).not.toMatch(/no reference photo/i);
  });

  it('without a photo: a generic part, and no brand lettering', () => {
    const p = productPrompt(LOCK, { hasReference: false });
    expect(p).toMatch(/no reference photo/);
    expect(p).toMatch(/no brand name and no lettering/);
    expect(p).not.toMatch(/exact part/);
  });

  it('carries the admin note on one line, cut to a sane length', () => {
    expect(productPrompt(LOCK, { hasReference: true, note: ' أظهر\nالكابل  كاملًا ' })).toContain('أظهر الكابل كاملًا');
    expect(productPrompt(LOCK, { hasReference: true, note: 'س'.repeat(900) }).split('\n').pop()!.length).toBeLessThan(400);
    expect(productPrompt(LOCK, { hasReference: true, note: '  ' })).not.toMatch(/shop owner/);
  });

  it('does not repeat a name that is the same in both languages, and survives missing facts', () => {
    const p = productPrompt({ name: 'KDL16', nameAr: 'KDL16', brand: 'Generic' }, { hasReference: true });
    expect(p).toContain('Part: KDL16.');
    expect(p).not.toMatch(/Brand:|Category:|Details:/);
  });
});

describe('specLines', () => {
  it('keeps short visible facts only', () => {
    expect(specLines({ Voltage: '24V', Weight: 3, price: '100', note: 'x'.repeat(80), nested: { a: 1 }, empty: '' })).toEqual(['Voltage: 24V', 'Weight: 3']);
    expect(specLines(null)).toEqual([]);
    expect(specLines(['a'])).toEqual([]);
    expect(specLines(Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`k${i}`, i])))).toHaveLength(6);
  });
});

describe('categoryPrompt', () => {
  it('names the category, its parent and what it holds', () => {
    const p = categoryPrompt({ name: 'Doors', nameAr: 'الأبواب', parent: 'Mechanical', children: ['Locks', 'Hangers', ''] }, { hasReference: false });
    expect(p).toContain('Category: Doors (الأبواب).');
    expect(p).toContain('It belongs to: Mechanical.');
    expect(p).toContain('It holds: Locks, Hangers.');
    expect(p).toMatch(/one typical part/);
    expect(categoryPrompt({ name: 'Doors' }, { hasReference: true })).toMatch(/Use the reference image/);
  });
});
