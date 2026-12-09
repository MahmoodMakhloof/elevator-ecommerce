import {
  codeToSlug,
  markDuplicates,
  normalizeCode,
  normalizeQuery,
  parseImportRow,
  toLines,
  toSlug,
  touchesReviewedContent,
  validateFaultCode,
} from './fault-codes.rules';

// Every value below is a made-up fixture (TEST-BRAND / X-00), never a real code meaning.
const ok = {
  code: 'X-00',
  meaningAr: 'معنى تجريبي',
  sourceType: 'MANUFACTURER_MANUAL',
  sourceNote: 'TEST manual p.1',
};

describe('fault-code rules', () => {
  it('slugs and codes normalise predictably', () => {
    expect(toSlug('  TEST Brand / Model 3000 ')).toBe('test-brand-model-3000');
    expect(normalizeCode(' x  00 ')).toBe('X 00');
    expect(codeToSlug('X.00')).toBe('x-00');
    expect(codeToSlug('#21')).toBe('21');
    expect(codeToSlug('---')).toBe('');
  });

  it('lists split on new lines and ";" and drop numbering', () => {
    expect(toLines('1- a\n٢. b; • c;;')).toEqual(['a', 'b', 'c']);
    expect(toLines(['  a ', ''])).toEqual(['a']);
    expect(toLines(Array.from({ length: 30 }, (_, i) => `l${i}`))).toHaveLength(12);
  });

  it('a source is mandatory and must be a known kind', () => {
    expect(validateFaultCode(ok)).toEqual([]);
    expect(validateFaultCode({ ...ok, sourceNote: '  ' })).toEqual(['SOURCE_NOTE_REQUIRED']);
    expect(validateFaultCode({ ...ok, sourceType: 'AI' })).toEqual(['SOURCE_TYPE_INVALID']);
    expect(validateFaultCode({ ...ok, sourceUrl: 'javascript:alert(1)' })).toEqual(['SOURCE_URL_INVALID']);
    expect(validateFaultCode({ ...ok, code: '', meaningAr: '' })).toEqual(['CODE_REQUIRED', 'MEANING_REQUIRED']);
    expect(validateFaultCode({ ...ok, code: '***' })).toEqual(['CODE_NO_SLUG']);
  });

  it('editing reviewed content is detected; touching only metadata is not', () => {
    const before = { code: 'X-00', causesAr: ['a'], sourceNote: 'n', status: 'REVIEWED' };
    expect(touchesReviewedContent(before, { updatedById: 'a' })).toBe(false);
    expect(touchesReviewedContent(before, { causesAr: ['a'] })).toBe(false);
    expect(touchesReviewedContent(before, { causesAr: ['a', 'b'] })).toBe(true);
    expect(touchesReviewedContent(before, { sourceNote: 'other' })).toBe(true);
  });

  it('search text uses Latin digits', () => {
    expect(normalizeQuery('  E ٣٥  ')).toBe('E 35');
  });

  it('import rows: version is part of the model identity, problems are listed, duplicates flagged', () => {
    const row = {
      brand: 'TEST-BRAND',
      model: 'TEST-MODEL',
      version: 'v2',
      code: 'x-00',
      meaning_ar: 'معنى تجريبي',
      causes_ar: 'a;b',
      source_type: 'manufacturer_manual',
      source_note: 'TEST manual',
    };
    const a = parseImportRow(row);
    expect(a.problems).toEqual([]);
    expect(a.parsed?.modelSlug).toBe('test-model-v2');
    expect(a.parsed?.code).toBe('X-00');
    expect(a.parsed?.causesAr).toEqual(['a', 'b']);
    expect(parseImportRow({ ...row, brand: 'search' }).problems).toContain('BRAND_REQUIRED');
    expect(parseImportRow({ ...row, source_note: '', brand_kind: 'PLC' }).problems).toEqual(['BRAND_KIND_INVALID', 'SOURCE_NOTE_REQUIRED']);
    const rows = [parseImportRow(row), parseImportRow({ ...row, code: 'X 00' }), parseImportRow({ ...row, code: 'X-00' })];
    markDuplicates(rows);
    expect(rows[0].parsed?.code).toBe('X-00');
    // "X 00" and "X-00" share one URL (x-00), so only the first is kept.
    expect(rows[1].parsed).toBeNull();
    expect(rows[1].problems).toEqual(['DUPLICATE_IN_FILE']);
    expect(rows[2].problems).toEqual(['DUPLICATE_IN_FILE']);
  });
});
