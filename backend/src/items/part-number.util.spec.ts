import {
  buildPartSearchKey,
  cleanOemPartNumbers,
  normalizePartNumber,
  partKeyContains,
  partNumberWhere,
} from './part-number.util';

describe('normalizePartNumber', () => {
  it('uppercases and strips spaces, dashes and dots', () => {
    expect(normalizePartNumber('km-51 .. 0042')).toBe('KM510042');
    expect(normalizePartNumber(' KM51/0042_A ')).toBe('KM510042A');
  });

  it('strips every dash variant and invisible marks', () => {
    expect(normalizePartNumber('KM–51—0042‏ ـ')).toBe('KM510042');
  });

  it('folds Arabic-Indic and Persian digits to Latin digits', () => {
    expect(normalizePartNumber('KM-٥١٠٠٤٢')).toBe('KM510042');
    expect(normalizePartNumber('KM۵۱۰۰۴۲')).toBe('KM510042');
    expect(normalizePartNumber('٣٠٠-٥')).toBe('3005');
  });

  it('folds full-width Latin (NFKC)', () => {
    expect(normalizePartNumber('ＫＭ－５１')).toBe('KM51');
  });

  it('keeps Arabic letters so an Arabic-lettered number still compares', () => {
    expect(normalizePartNumber('كم-٥١')).toBe('كم51');
  });

  it('returns an empty string for non-strings', () => {
    expect(normalizePartNumber(undefined)).toBe('');
    expect(normalizePartNumber(null)).toBe('');
    expect(normalizePartNumber(42)).toBe('');
  });

  it('is idempotent', () => {
    const once = normalizePartNumber('Km-51 ٠٠٤٢');
    expect(normalizePartNumber(once)).toBe(once);
  });
});

describe('cleanOemPartNumbers', () => {
  it('trims, drops junk and dedupes by normalised key', () => {
    expect(cleanOemPartNumbers([' OEM-77 ', 'oem 77', 'AB', 5, '', 'X-100'])).toEqual(['OEM-77', 'X-100']);
  });
  it('is empty for a non-array', () => {
    expect(cleanOemPartNumbers('OEM-77')).toEqual([]);
  });
  it('caps the list', () => {
    expect(cleanOemPartNumbers(Array.from({ length: 80 }, (_, i) => `PN-${1000 + i}`))).toHaveLength(30);
  });
});

describe('buildPartSearchKey / partKeyContains', () => {
  it('wraps each key in delimiters', () => {
    expect(buildPartSearchKey('KM-51', ['oem 77', 'OEM-77', 'Z-900'])).toBe('|KM51|OEM77|Z900|');
  });
  it('is null when there is nothing usable', () => {
    expect(buildPartSearchKey(null, [])).toBeNull();
    expect(buildPartSearchKey('A-1', undefined)).toBeNull();
  });
  it('matches whole numbers only, never a substring', () => {
    const key = buildPartSearchKey('KM510042', ['OEM77X'])!;
    expect(partKeyContains(key, 'KM510042')).toBe(true);
    expect(partKeyContains(key, 'OEM77X')).toBe(true);
    expect(partKeyContains(key, 'KM5100')).toBe(false);
    expect(partKeyContains(key, '510042')).toBe(false);
    expect(partKeyContains(null, 'KM510042')).toBe(false);
  });
});

describe('partNumberWhere', () => {
  it('builds a delimiter-wrapped contains filter from any spelling', () => {
    expect(partNumberWhere('km 51-0042')).toEqual({ partSearchKey: { contains: '|KM510042|' } });
    expect(partNumberWhere('كم٥١')).toEqual({ partSearchKey: { contains: '|كم51|' } });
  });
  it('refuses numbers too short to trust', () => {
    expect(partNumberWhere('A1')).toBeNull();
    expect(partNumberWhere('')).toBeNull();
  });
});
