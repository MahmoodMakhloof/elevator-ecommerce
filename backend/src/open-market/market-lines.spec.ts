import {
  MAX_LINES,
  autoTitle,
  cleanLines,
  cleanOfferLines,
  coverage,
  keepKnownCategories,
  lineImages,
  linesSumOf,
  maskLine,
  maskOfferLines,
  offerTotal,
  pricingMode,
  requestLines,
  sameLinePrices,
  unionCategoryIds,
} from './market-lines';

const P = '[hidden]';

describe('market lines: request', () => {
  it('cleans lines: trims, drops nameless ones, numbers them, defaults kind and quantity', () => {
    const lines = cleanLines([
      { name: '  كارتة تحكم ', quantity: 2, brand: ' Monarch ', images: ['/uploads/a.jpg'] },
      { name: '   ' },
      { kind: 'SERVICE', name: 'تركيب', quantity: 0, unit: ' زيارة ' },
      { name: 'حبل', quantity: 3.7, kind: 'X' as never },
    ]);
    expect(lines.map((l) => [l.no, l.kind, l.name, l.quantity])).toEqual([
      [1, 'PART', 'كارتة تحكم', 2],
      [2, 'SERVICE', 'تركيب', 1],
      [3, 'PART', 'حبل', 3],
    ]);
    expect(lines[0].brand).toBe('Monarch');
    expect(lines[1].unit).toBe('زيارة');
    expect(lineImages(lines)).toEqual(['/uploads/a.jpg']);
  });

  it('keeps at most 30 lines and 3 photos per line', () => {
    const many = cleanLines(Array.from({ length: 40 }, (_, i) => ({ name: `item ${i}`, images: ['a', 'b', 'c', 'd'] })));
    expect(many).toHaveLength(MAX_LINES);
    expect(many[29].no).toBe(30);
    expect(many[0].images).toHaveLength(3);
  });

  it('reads an old single-part request as one line (read-time adapter)', () => {
    const lines = requestLines({ lines: null, title: 'ماكينة مونتناري 10 حصان', quantity: 2, brand: 'Montanari', categoryId: 'c1' });
    expect(lines).toEqual([
      { no: 1, kind: 'PART', name: 'ماكينة مونتناري 10 حصان', quantity: 2, unit: null, brand: 'Montanari', partNumber: null, notes: null, images: [], categoryId: 'c1' },
    ]);
    // Empty or broken JSON falls back too.
    expect(requestLines({ lines: [], title: 'x' })[0].name).toBe('x');
    expect(requestLines({ lines: [{ name: '' }], title: 'y' })[0].name).toBe('y');
    // New rows are read as stored.
    expect(requestLines({ lines: [{ name: 'a' }, { name: 'b' }], title: 't' }).map((l) => l.name)).toEqual(['a', 'b']);
  });

  it('auto title is the first line name', () => {
    expect(autoTitle(cleanLines([{ name: 'باب أوتوماتيك' }, { name: 'حبل' }]))).toBe('باب أوتوماتيك');
  });

  it('matches on the union of request and line categories, capped at 10', () => {
    expect(unionCategoryIds('a', [{ categoryId: 'b' }, { categoryId: 'a' }, { categoryId: null }, {}])).toEqual(['a', 'b']);
    expect(unionCategoryIds(null, [])).toEqual([]);
    expect(unionCategoryIds(null, Array.from({ length: 15 }, (_, i) => ({ categoryId: `c${i}` })))).toHaveLength(10);
  });

  it('on edit, drops line categories that would change matching', () => {
    const lines = cleanLines([{ name: 'a', categoryId: 'x' }, { name: 'b', categoryId: 'y' }]);
    expect(keepKnownCategories(lines, ['x']).map((l) => l.categoryId)).toEqual(['x', null]);
  });

  it('masks contact details in every text field of a line for traders', () => {
    const [l] = cleanLines([
      { name: 'كارتة واتساب 01012345678', brand: 'x@y.com', partNumber: 'KM51006123', notes: 'كلمني wa.me/201012345678', unit: 'قطعة' },
    ]);
    const m = maskLine(l, P);
    expect(m.name).toBe(`كارتة واتساب ${P}`);
    expect(m.brand).toBe(P);
    expect(m.partNumber).toBe('KM51006123');
    expect(m.notes).toBe(`كلمني ${P}`);
    expect(m.unit).toBe('قطعة');
  });
});

describe('market lines: offers', () => {
  const lines = cleanLines([
    { name: 'كارتة', quantity: 2 },
    { name: 'حبل', quantity: 10, unit: 'متر' },
    { kind: 'SERVICE', name: 'تركيب' },
  ]);

  it('options only on single-line requests; lines on any; never both', () => {
    expect(pricingMode(1, true, false)).toEqual({ ok: true, mode: 'OPTIONS' });
    expect(pricingMode(1, false, true)).toEqual({ ok: true, mode: 'LINES' });
    expect(pricingMode(3, false, true)).toEqual({ ok: true, mode: 'LINES' });
    expect(pricingMode(3, true, false)).toEqual({ ok: false, code: 'LINES_REQUIRED' });
    expect(pricingMode(1, true, true)).toEqual({ ok: false, code: 'ONE_PRICING_MODE' });
    expect(pricingMode(1, false, false)).toEqual({ ok: false, code: 'NO_PRICES' });
  });

  it('prices any subset of lines: subtotal = unit price × request quantity, rounded to the currency', () => {
    const r = cleanOfferLines([{ line: 2, unitPrice: 12.3456, leadTimeDays: 3, note: ' متوفر ' }, { line: 1, unitPrice: 1000, alternative: true }], lines, 2);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.items).toEqual([
      { line: 1, unitPrice: 1000, quantity: 2, subtotal: 2000, alternative: true, note: null, leadTimeDays: null },
      { line: 2, unitPrice: 12.35, quantity: 10, subtotal: 123.5, alternative: false, note: 'متوفر', leadTimeDays: 3 },
    ]);
    expect(coverage(r.items, 3)).toEqual({ priced: 2, of: 3, full: false });
  });

  it('refuses unknown, repeated, zero-priced lines and empty offers', () => {
    expect(cleanOfferLines([], lines)).toEqual({ ok: false, code: 'NO_PRICES' });
    expect(cleanOfferLines([{ line: 4, unitPrice: 5 }], lines)).toEqual({ ok: false, code: 'UNKNOWN_LINE', line: 4 });
    expect(cleanOfferLines([{ line: 1, unitPrice: 5 }, { line: 1, unitPrice: 6 }], lines)).toEqual({ ok: false, code: 'DUPLICATE_LINE', line: 1 });
    expect(cleanOfferLines([{ line: 1, unitPrice: 0.001 }], lines, 0)).toEqual({ ok: false, code: 'BAD_PRICE', line: 1 });
    expect(cleanOfferLines([{ line: 1, unitPrice: Number.NaN }], lines)).toEqual({ ok: false, code: 'BAD_PRICE', line: 1 });
  });

  it('total: auto-sum by default; may be lowered (discount), never raised or zero', () => {
    const r = cleanOfferLines([{ line: 1, unitPrice: 1000 }, { line: 3, unitPrice: 500.555 }], lines, 3);
    if (!r.ok) throw new Error('lines');
    expect(offerTotal(r.items, undefined, 3)).toEqual({ ok: true, linesSum: 2500.555, total: 2500.555, discount: 0, edited: false });
    expect(offerTotal(r.items, 2400, 3)).toEqual({ ok: true, linesSum: 2500.555, total: 2400, discount: 100.555, edited: true });
    expect(offerTotal(r.items, 2500.555, 3)).toMatchObject({ ok: true, edited: false, discount: 0 });
    expect(offerTotal(r.items, 2600, 3)).toEqual({ ok: false, code: 'TOTAL_ABOVE_SUM', linesSum: 2500.555 });
    expect(offerTotal(r.items, 0, 3)).toEqual({ ok: false, code: 'BAD_TOTAL', linesSum: 2500.555 });
    // Rounded to the currency before comparing (IQD has 0 decimals).
    expect(offerTotal(r.items, 2500.4, 0)).toMatchObject({ ok: true, total: 2500 });
  });

  it('coverage: options offers cover their one line; stored lines are counted once', () => {
    expect(coverage(null, 1)).toEqual({ priced: 1, of: 1, full: true });
    expect(coverage(undefined, 0)).toEqual({ priced: 1, of: 1, full: true });
    expect(coverage([{ line: 1, unitPrice: 1 }, { line: 2, unitPrice: 1 }, { line: 2, unitPrice: 1 }], 5)).toEqual({ priced: 2, of: 5, full: false });
    expect(coverage([{ line: 1, unitPrice: 1 }], 1)).toEqual({ priced: 1, of: 1, full: true });
  });

  it('price change detection compares line numbers and unit prices', () => {
    const a = [{ line: 1, unitPrice: 10, quantity: 1, subtotal: 10, alternative: false, note: null, leadTimeDays: null }];
    expect(sameLinePrices(null, null)).toBe(true);
    expect(sameLinePrices(a, a.map((x) => ({ ...x, note: 'changed' })))).toBe(true);
    expect(sameLinePrices(a, a.map((x) => ({ ...x, unitPrice: 11 })))).toBe(false);
    expect(sameLinePrices(a, null)).toBe(false);
    expect(sameLinePrices(null, a)).toBe(false);
    expect(linesSumOf([{ line: 1, unitPrice: 10, subtotal: 20 }, { line: 2, unitPrice: 1, subtotal: 0.5 }])).toBe(20.5);
    expect(linesSumOf(null)).toBeNull();
  });

  it('masks contact details in line notes for the customer before reveal', () => {
    const out = maskOfferLines([{ line: 1, unitPrice: 5, note: 'اتصل 0551234567' }, { line: 2, unitPrice: 6, note: 'إيطالي' }], P);
    expect(out.masked).toBe(true);
    expect(out.items!.map((i) => i.note)).toEqual([`اتصل ${P}`, 'إيطالي']);
    expect(maskOfferLines([{ line: 1, unitPrice: 5, note: null }], P).masked).toBe(false);
    expect(maskOfferLines(null, P)).toEqual({ items: null, masked: false });
  });
});
