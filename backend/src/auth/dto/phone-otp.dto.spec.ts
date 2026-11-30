import 'reflect-metadata';
import { dtoErrors, validateAs } from '../../../test/helpers/validate-dto';
import { LinkPhoneDto, RequestPhoneOtpDto, VerifyPhoneOtpDto } from './phone-otp.dto';

/** Phone sign-in bodies: every way a person types a number ends up E.164. */
describe('phone OTP DTOs', () => {
  it.each([
    ['01012345678', undefined, '+201012345678'],
    ['٠١٠١٢٣٤٥٦٧٨', undefined, '+201012345678'],
    ['0512345678', 'SA', '+966512345678'],
    ['0512345678', 'sa', '+966512345678'],
    ['+966 51 234 5678', 'EG', '+966512345678'],
    ['00201012345678', 'SA', '+201012345678'],
    ['+4915112345678', undefined, '+4915112345678'],
  ])('reads %s (country %s) as %s', async (phone, countryCode, e164) => {
    const dto = await validateAs(RequestPhoneOtpDto, { phone, ...(countryCode ? { countryCode } : {}) });
    expect(dto.phone).toBe(e164);
  });

  it.each(['123', '0512345678', 'phone', ''])('refuses %s typed for Egypt', async (phone) => {
    expect(await dtoErrors(RequestPhoneOtpDto, { phone })).not.toEqual([]);
  });

  it.each(['+2021234567', '+966112345678'])('refuses the landline %s of a known Arab country', async (phone) => {
    expect(await dtoErrors(RequestPhoneOtpDto, { phone })).not.toEqual([]);
  });

  it('refuses a malformed country', async () => {
    expect(await dtoErrors(RequestPhoneOtpDto, { phone: '01012345678', countryCode: 'EGY' })).not.toEqual([]);
  });

  it('reads the code in Arabic-Indic digits and checks it is six digits', async () => {
    const dto = await validateAs(VerifyPhoneOtpDto, { phone: '01012345678', code: ' ١٢٣٤٥٦ ' });
    expect(dto.code).toBe('123456');
    expect(await dtoErrors(VerifyPhoneOtpDto, { phone: '01012345678', code: '12345' })).not.toEqual([]);
    expect(await dtoErrors(VerifyPhoneOtpDto, { phone: '01012345678', code: '12345a' })).not.toEqual([]);
  });

  it('accepts only the known audiences, clients and languages', async () => {
    const base = { phone: '01012345678', code: '123456' };
    expect(await dtoErrors(VerifyPhoneOtpDto, { ...base, audience: 'business', client: 'app', locale: 'en' })).toEqual([]);
    expect(await dtoErrors(VerifyPhoneOtpDto, { ...base, audience: 'admin' })).not.toEqual([]);
    expect(await dtoErrors(VerifyPhoneOtpDto, { ...base, client: 'desktop' })).not.toEqual([]);
    expect(await dtoErrors(VerifyPhoneOtpDto, { ...base, locale: 'xx' })).not.toEqual([]);
  });

  it('link needs a phone and a code', async () => {
    expect(await dtoErrors(LinkPhoneDto, { phone: '01012345678', code: '123456' })).toEqual([]);
    expect(await dtoErrors(LinkPhoneDto, { phone: '01012345678' })).not.toEqual([]);
  });
});
