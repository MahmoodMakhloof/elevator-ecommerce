import { ARAB_COUNTRIES } from './countries.data';
import {
  DEFAULT_PHONE_LENGTHS,
  defaultPaymentMethods,
  formatCountryMoney,
  nationalNumberMatches,
  readPaymentMethods,
  resolvePhoneRule,
  validateCommerceInput,
} from './commerce';
import { parsePhone, setCountryMobilePattern } from '../common/phone/international-phone';

describe('country commercial config', () => {
  it('has phone lengths for every seeded country, consistent with its pattern', () => {
    expect(Object.keys(DEFAULT_PHONE_LENGTHS).sort()).toEqual(ARAB_COUNTRIES.map((c) => c.code).sort());
    for (const c of ARAB_COUNTRIES) {
      const [min, max] = DEFAULT_PHONE_LENGTHS[c.code];
      expect(min).toBeLessThanOrEqual(max);
      // A string of the wrong length never matches the pattern.
      const re = new RegExp(c.mobilePattern);
      expect(re.test('9'.repeat(max + 1))).toBe(false);
      expect(re.test('1'.repeat(Math.max(1, min - 1)))).toBe(false);
    }
  });

  it('fills the code defaults into a bare row', () => {
    expect(resolvePhoneRule({ code: 'EG', dialCode: '20' })).toEqual({
      dialCode: '20',
      mobilePattern: '^1[0125]\\d{8}$',
      phoneMinLength: 10,
      phoneMaxLength: 10,
    });
    expect(resolvePhoneRule({ code: 'EG', dialCode: '20', mobilePattern: '^1\\d{9}$', phoneMinLength: 9 })).toMatchObject({
      mobilePattern: '^1\\d{9}$',
      phoneMinLength: 9,
      phoneMaxLength: 10,
    });
  });

  it('opens bank transfer in Egypt only by default and drops unknown stored methods', () => {
    expect(defaultPaymentMethods('eg')).toEqual(['BANK_TRANSFER']);
    expect(defaultPaymentMethods('SA')).toEqual([]);
    expect(readPaymentMethods('EG', null)).toEqual(['BANK_TRANSFER']);
    expect(readPaymentMethods('SA', ['BANK_TRANSFER', 'BITCOIN', 3])).toEqual(['BANK_TRANSFER']);
    expect(readPaymentMethods('EG', [])).toEqual([]);
  });

  describe('validateCommerceInput', () => {
    it('accepts a full valid config and normalises it', () => {
      expect(
        validateCommerceInput({
          mobilePattern: ' ^5\\d{8}$ ',
          phoneMinLength: 9,
          phoneMaxLength: 9,
          paymentMethods: ['BANK_TRANSFER', 'BANK_TRANSFER'],
          defaultLocale: 'en',
          currency: 'sar',
        }),
      ).toEqual({
        mobilePattern: '^5\\d{8}$',
        phoneMinLength: 9,
        phoneMaxLength: 9,
        paymentMethods: ['BANK_TRANSFER'],
        defaultLocale: 'en',
        currency: 'SAR',
      });
    });

    it('returns nothing for an input without commerce fields', () => {
      expect(validateCommerceInput({})).toEqual({});
    });

    it('clears the pattern with null or an empty string', () => {
      expect(validateCommerceInput({ mobilePattern: null })).toEqual({ mobilePattern: null });
      expect(validateCommerceInput({ mobilePattern: '  ' })).toEqual({ mobilePattern: null });
    });

    it.each([
      [{ mobilePattern: '5\\d{8}' }, /anchored/],
      [{ mobilePattern: '^5(\\d{8}$' }, /valid regular expression/],
      [{ phoneMinLength: 2 }, /between 4 and 14/],
      [{ phoneMinLength: 10, phoneMaxLength: 9 }, /above the maximum/],
      [{ paymentMethods: ['CARD'] }, /Unknown payment method/],
      [{ defaultLocale: 'fr' }, /Unknown language/],
      [{ currency: 'EG' }, /ISO 4217/],
    ])('refuses %j', (input, message) => {
      expect(() => validateCommerceInput(input as any)).toThrow(message);
    });
  });

  it('checks a national number against pattern and lengths', () => {
    const rule = resolvePhoneRule({ code: 'EG', dialCode: '20' });
    expect(nationalNumberMatches(rule, '1012345678')).toBe(true);
    expect(nationalNumberMatches(rule, '101234567')).toBe(false);
    expect(nationalNumberMatches(rule, '1312345678')).toBe(false);
    expect(nationalNumberMatches(rule, '10123x5678')).toBe(false);
    expect(nationalNumberMatches({ ...rule, mobilePattern: null }, '1312345678')).toBe(true);
  });

  it('lets the stored pattern drive parsePhone, and restores the default', () => {
    expect(parsePhone('01312345678', 'EG')).toBeNull();
    setCountryMobilePattern('EG', '^1[0-5]\\d{8}$');
    expect(parsePhone('01312345678', 'EG')?.e164).toBe('+201312345678');
    setCountryMobilePattern('EG', '^(broken');
    expect(parsePhone('01312345678', 'EG')).toBeNull();
    setCountryMobilePattern('EG', '^1[0-5]\\d{8}$');
    setCountryMobilePattern('EG', null);
    expect(parsePhone('01312345678', 'EG')).toBeNull();
    expect(parsePhone('01012345678', 'EG')?.e164).toBe('+201012345678');
    setCountryMobilePattern('ZZ', '^1$'); // unknown country: ignored
  });

  it('formats money in the country currency and minor units', () => {
    expect(formatCountryMoney(1250, 'EGP', 2, 'en')).toBe('1,250.00 EGP');
    expect(formatCountryMoney(1.2345, 'KWD', 3, 'en')).toBe('1.235 KWD');
    expect(formatCountryMoney(NaN, 'IQD', 0, 'en')).toBe('0 IQD');
  });
});
