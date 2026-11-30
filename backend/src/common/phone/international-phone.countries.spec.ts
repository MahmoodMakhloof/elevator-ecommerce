import { ARAB_COUNTRIES } from '../../geo/countries.data';
import { isE164, parsePhone, toAsciiDigits } from './international-phone';

/** One valid mobile per Arab country, typed locally and internationally. */
const SAMPLE_MOBILES: Record<string, string> = {
  EG: '1012345678',
  SA: '512345678',
  AE: '501234567',
  KW: '50012345',
  QA: '55123456',
  BH: '36123456',
  OM: '91234567',
  JO: '791234567',
  IQ: '7712345678',
  LB: '3123456',
  PS: '599123456',
  SY: '944123456',
  YE: '771234567',
  LY: '912345678',
  TN: '20123456',
  DZ: '551234567',
  MA: '612345678',
  SD: '912345678',
  MR: '22123456',
  SO: '61234567',
  DJ: '77123456',
  KM: '3212345',
};

describe('parsePhone across the Arab countries', () => {
  it('has a sample for every seeded country', () => {
    expect(Object.keys(SAMPLE_MOBILES).sort()).toEqual(ARAB_COUNTRIES.map((c) => c.code).sort());
  });

  it.each(ARAB_COUNTRIES.map((c) => [c.code, c.dialCode] as const))('%s (+%s): local, +, 00 and bare forms agree', (code, dial) => {
    const national = SAMPLE_MOBILES[code];
    const expected = { e164: `+${dial}${national}`, countryCode: code, national };
    expect(parsePhone(`0${national}`, code)).toEqual(expected);
    expect(parsePhone(`+${dial} ${national}`, 'EG')).toEqual(expected);
    expect(parsePhone(`00${dial}${national}`, 'SA')).toEqual(expected);
    expect(isE164(expected.e164)).toBe(true);
  });

  it('ignores spaces, dashes and brackets people type', () => {
    expect(parsePhone('(010) 1234-5678', 'EG')?.e164).toBe('+201012345678');
    expect(parsePhone(' +966-51-234-5678 ')?.e164).toBe('+966512345678');
  });

  it('accepts Persian digits as well as Arabic-Indic ones', () => {
    expect(toAsciiDigits('۰۱۰١٢٣')).toBe('010123');
    expect(parsePhone('۰۵۱۲۳۴۵۶۷۸', 'SA')?.e164).toBe('+966512345678');
  });

  it('reads a number as typed for the picked country, not as another country', () => {
    // A Saudi local number is not an Egyptian one, and vice versa.
    expect(parsePhone('0512345678', 'EG')).toBeNull();
    expect(parsePhone('01012345678', 'SA')).toBeNull();
  });

  it('refuses non-mobile numbers of known dial codes rather than guessing', () => {
    expect(parsePhone('+966112345678')).toBeNull(); // Riyadh landline
    expect(parsePhone('+97142345678')).toBeNull(); // Dubai landline
  });

  it('refuses junk, numbers and lengths outside E.164', () => {
    expect(parsePhone('')).toBeNull();
    expect(parsePhone('abc')).toBeNull();
    expect(parsePhone('+1234567')).toBeNull();
    expect(parsePhone('+12345678901234567')).toBeNull();
    expect(parsePhone({} as any)).toBeNull();
    expect(isE164('201012345678')).toBe(false);
    expect(isE164('+0101234567')).toBe(false);
  });

  it('accepts a number passed as a number', () => {
    expect(parsePhone(201012345678 as any)?.e164).toBe('+201012345678');
  });
});
