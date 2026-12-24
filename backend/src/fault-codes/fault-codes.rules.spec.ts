import {
  boardIn,
  codeSpellings,
  codeToSlug,
  markDuplicates,
  normalizeCode,
  normalizeQuery,
  searchWords,
  normalizeSegments,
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

  it('lit bars are A to G, once each, in order', () => {
    expect(normalizeSegments('f, a b')).toBe('ABF');
    expect(normalizeSegments(['G', 'g', 'c'])).toBe('CG');
    expect(normalizeSegments(null)).toBe('');
    expect(normalizeSegments('H1')).toBeNull();
    expect(validateFaultCode({ ...ok, segments: 'AX', topic: 'OTHER' })).toEqual(['SEGMENTS_INVALID', 'TOPIC_INVALID']);
    expect(touchesReviewedContent({ segments: 'AB' }, { segments: 'ABF' })).toBe(true);
    expect(touchesReviewedContent({ topic: null }, { topic: 'POWER' })).toBe(false);
  });

  it('«4» and «04» are the same code; letters are kept', () => {
    expect(codeSpellings('4')).toEqual(['4', '04']);
    expect(codeSpellings('04')).toEqual(['04', '4']);
    expect(codeSpellings('e 35')).toEqual(['E 35', 'E35']);
    expect(codeSpellings('')).toEqual([]);
  });

  it('knows which board a sentence is about, and when it is one the library does not have', () => {
    const boards = [['KAS', 'كاس', 'كارت كاس', 'control card']];
    const about = (t: string) => boardIn(t, boards).said;
    expect(about('كارت كاس ظاهر عليه كود 16')).toBe('NAMED');
    expect(about('KAS card shows 16')).toBe('NAMED');
    expect(about('كارت حسين كود 16')).toBe('OTHER');
    expect(about('انفرتر شنايدر طالع عليه error 16')).toBe('OTHER');
    expect(about('الكارت ظاهر عليه كود 16')).toBe('UNKNOWN');
    expect(about('المصعد واقف وكاتب كود 16')).toBe('UNKNOWN');
    expect(about('control card error 16')).toBe('UNKNOWN');
    expect(about('كارت control card')).toBe('UNKNOWN');
  });

  it('search text uses Latin digits', () => {
    expect(normalizeQuery('  E ٣٥  ')).toBe('E 35');
  });

  it('a search is its words, without the ones around a code; letters before a number read both ways', () => {
    expect(searchWords('كاس 16')).toEqual([['كاس', '16']]);
    expect(searchWords('كود العطل ٤ في كارت كاس؟')).toEqual([['4', 'كاس']]);
    expect(searchWords('E 35')).toEqual([['E', '35'], ['E 35']]);
    expect(searchWords('KAS 16')).toEqual([['KAS', '16'], ['KAS 16']]);
    expect(searchWords('استوب الكابينة')).toEqual([['استوب', 'الكابينة']]);
    expect(searchWords('كود')).toEqual([['كود']]);
    expect(searchWords('  ')).toEqual([]);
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
    // The columns added later are optional: a sheet from the older template still imports.
    expect(a.parsed).toMatchObject({ segments: null, topic: null, modelNameAr: null, guideSlugs: [] });
    expect(parseImportRow({ ...row, model_ar: 'كارت', segments: 'g,a', topic: 'safety', guide_slugs: 'x;y' }).parsed).toMatchObject({
      segments: 'AG',
      topic: 'SAFETY',
      modelNameAr: 'كارت',
      guideSlugs: ['x', 'y'],
    });
    expect(parseImportRow({ ...row, segments: 'Z' }).problems).toEqual(['SEGMENTS_INVALID']);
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
