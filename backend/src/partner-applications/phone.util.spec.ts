import { EGYPTIAN_MOBILE, normaliseEgyptianMobile } from './phone.util';

describe('normaliseEgyptianMobile', () => {
  it.each([
    ['01012345678', '01012345678'],
    ['+20 101 234 5678', '01012345678'],
    ['00201012345678', '01012345678'],
    ['201012345678', '01012345678'],
    ['1012345678', '01012345678'],
    ['٠١٠١٢٣٤٥٦٧٨', '01012345678'],
    ['۰۱۰۱۲۳۴۵۶۷۸', '01012345678'],
    ['010-1234-5678', '01012345678'],
    ['(010) 1234 5678', '01012345678'],
  ])('%s → %s', (input, out) => {
    expect(normaliseEgyptianMobile(input)).toBe(out);
    expect(EGYPTIAN_MOBILE.test(out)).toBe(true);
  });

  it('leaves what it cannot read for validation to reject', () => {
    expect(normaliseEgyptianMobile(' call me ')).toBe('call me');
    expect(EGYPTIAN_MOBILE.test(normaliseEgyptianMobile('0223456789') as string)).toBe(false);
    expect(EGYPTIAN_MOBILE.test(normaliseEgyptianMobile('+14155550100') as string)).toBe(false);
    expect(normaliseEgyptianMobile(42)).toBe(42);
  });
});
