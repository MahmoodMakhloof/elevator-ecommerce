import {
  editDistance,
  foldSounds,
  maxTypoDistance,
  normalizeSearchText,
  searchTokens,
  skeleton,
} from './arabic-search.util';

describe('arabic-search util', () => {
  describe('normalizeSearchText', () => {
    it.each([
      ['أسانسير', 'اسانسير'],
      ['إضاءة', 'اضاءه'],
      ['آلة', 'اله'],
      ['كابينة', 'كابينه'],
      ['مبنى', 'مبني'],
      ['مُوتُور', 'موتور'], // diacritics
      ['كـــالون', 'كالون'], // tatweel
      ['MoToR', 'motor'],
      ['٢٤٠ فولت', '240 فولت'], // Arabic-Indic digits
      ['  كالون-باب , 6.5  ', 'كالون باب 6.5'],
      ['VVVF4', 'vvvf 4'],
      ['630كجم', '630 كجم'],
      ['ATV320', 'atv 320'],
    ])('%s → %s', (input, expected) => {
      expect(normalizeSearchText(input)).toBe(expected);
    });

    it('is safe on empty / nullish input', () => {
      expect(normalizeSearchText('')).toBe('');
      expect(normalizeSearchText(undefined as any)).toBe('');
    });
  });

  describe('searchTokens', () => {
    it('splits on whitespace after normalising', () => {
      expect(searchTokens(' كالون  باب أوتوماتيك ')).toEqual(['كالون', 'باب', 'اوتوماتيك']);
    });
  });

  describe('skeleton — spelling variants of one word share a skeleton', () => {
    it.each([
      [['كالون', 'كلون', 'قلون', 'قالون', 'الكالون', 'كاللون'], 'كلن'],
      [['موتور', 'ماتور', 'متور', 'الموتور'], 'متر'],
      [['كابينة', 'كبينه', 'كابينه', 'الكابينة'], 'كبنه'],
      [['صاج', 'ساج'], 'سج'],
      [['ثابت', 'سابت'], 'سبت'],
      [['motor', 'moter', 'mottor'], 'mtr'],
    ])('%j → %s', (variants, expected) => {
      for (const v of variants) expect(skeleton(normalizeSearchText(v))).toBe(expected);
    });

    it('keeps the first letter even when it is a vowel', () => {
      expect(skeleton('اوتوماتيك')).toBe('اتمتك');
      expect(skeleton('inverter')).toBe('invrtr');
    });

    it('does not strip "ال" from short words where it is part of the root', () => {
      expect(skeleton('اله')).toBe('اله');
      expect(skeleton('الو')).toBe('ال');
    });

    it('does not fold ط into ت ("المطور" is not "موتور")', () => {
      expect(skeleton('المطور')).not.toBe(skeleton('موتور'));
    });

    it('leaves digits alone', () => {
      expect(skeleton('630')).toBe('630');
    });
  });

  describe('foldSounds', () => {
    it('drops the article and folds alike letters but keeps the vowels', () => {
      expect(foldSounds('القالون')).toBe('كالون');
      expect(foldSounds('صاج')).toBe('ساج');
    });
  });

  describe('editDistance', () => {
    it.each([
      ['كالون', 'كالون', 0],
      ['كالوم', 'كالون', 1],
      ['كالن', 'كالون', 1],
      ['كلاون', 'كالون', 2],
      ['', 'abc', 3],
    ])('%s ↔ %s = %d', (a, b, d) => {
      expect(editDistance(a, b)).toBe(d);
    });
  });

  describe('maxTypoDistance', () => {
    it('allows no typo in tiny words, one in short words, two in long ones', () => {
      expect(maxTypoDistance('باب')).toBe(0);
      expect(maxTypoDistance('كالون')).toBe(1);
      expect(maxTypoDistance('اوتوماتيك')).toBe(2);
    });
  });
});
