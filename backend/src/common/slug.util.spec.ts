import { slugifyArabic } from './slug.util';

describe('slugifyArabic', () => {
  it('keeps Arabic letters and hyphenates words (the marketplace case)', () => {
    // "كالون باب نصف اوتماتيك" -> keyword-rich Arabic slug
    expect(slugifyArabic('كالون باب نصف اوتماتيك')).toBe(
      'كالون-باب-نصف-اوتماتيك',
    );
  });

  it('lowercases and hyphenates Latin names', () => {
    expect(slugifyArabic('Door Motor 220V')).toBe('door-motor-220v');
  });

  it('treats any non-alphanumeric run (slash, punctuation) as one separator', () => {
    expect(slugifyArabic('باب / نصف — أوتوماتيك!!')).toBe('باب-نصف-أوتوماتيك');
    expect(slugifyArabic('A  ///  B')).toBe('a-b');
  });

  it('strips Arabic tashkeel (diacritics) and tatweel so slugs stay clean', () => {
    // مُحَرِّك (with diacritics) -> محرك
    expect(slugifyArabic('مُحَرِّك')).toBe('محرك');
    expect(slugifyArabic('بـــاب')).toBe('باب'); // tatweel removed
  });

  it('trims leading/trailing separators and collapses repeats', () => {
    expect(slugifyArabic('  -باب-  ')).toBe('باب');
  });

  it('returns empty string when nothing slug-able remains', () => {
    expect(slugifyArabic('!!! ??? ،،،')).toBe('');
    expect(slugifyArabic('')).toBe('');
    expect(slugifyArabic(null as unknown as string)).toBe('');
  });

  it('caps very long input to a URL-sane length without a trailing hyphen', () => {
    const long = 'كلمة '.repeat(60); // ~300 chars
    const out = slugifyArabic(long);
    expect(out.length).toBeLessThanOrEqual(120);
    expect(out.endsWith('-')).toBe(false);
  });
});
