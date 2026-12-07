import { DEFAULT_OTP_COUNTRIES, countryAllowed, countryCap, otpCapHit, otpCaps, phoneCountry } from './otp-caps';
import { userThrottleTracker } from './user-throttle.guard';

describe('OTP daily caps', () => {
  it('defaults and env overrides (0 disables)', () => {
    expect(otpCaps({} as any)).toMatchObject({ perPhonePerDay: 10, globalPerDay: 5000, perIpPerDay: 30, perCountryPerDay: 2000 });
    expect(otpCaps({ OTP_MAX_PER_PHONE_PER_DAY: '3', OTP_MAX_GLOBAL_PER_DAY: '0' } as any)).toMatchObject({ perPhonePerDay: 3, globalPerDay: 0 });
    expect(otpCaps({ OTP_MAX_PER_PHONE_PER_DAY: '-1' } as any).perPhonePerDay).toBe(10);
  });

  it('reports the phone cap first, then the global one', () => {
    const caps = { perPhonePerDay: 10, globalPerDay: 100 };
    expect(otpCapHit({ phone: 9, global: 99 }, caps)).toBeNull();
    expect(otpCapHit({ phone: 10, global: 0 }, caps)).toBe('PHONE');
    expect(otpCapHit({ phone: 0, global: 100 }, caps)).toBe('GLOBAL');
    expect(otpCapHit({ phone: 50, global: 5000 }, { perPhonePerDay: 0, globalPerDay: 0 })).toBeNull();
  });
});

describe('OTP abuse caps (security audit 2026-12-07)', () => {
  it('per-IP cap: env-configurable, default 30/day', () => {
    expect(otpCaps({} as any).perIpPerDay).toBe(30);
    expect(otpCaps({ OTP_MAX_PER_IP_PER_DAY: '5' } as any).perIpPerDay).toBe(5);
    const caps = otpCaps({} as any);
    expect(otpCapHit({ phone: 0, ip: 29, global: 0 }, caps)).toBeNull();
    expect(otpCapHit({ phone: 0, ip: 30, global: 0 }, caps)).toBe('IP');
    // The IP cap applies to known numbers too.
    expect(otpCapHit({ phone: 0, ip: 30, global: 0 }, caps, { known: true })).toBe('IP');
  });

  it('known numbers (already linked to an account) are exempt from the global and country caps', () => {
    const caps = otpCaps({ OTP_MAX_GLOBAL_PER_DAY: '100', OTP_MAX_PER_COUNTRY_PER_DAY: '10' } as any);
    expect(otpCapHit({ phone: 0, global: 100 }, caps)).toBe('GLOBAL');
    expect(otpCapHit({ phone: 0, global: 100, country: 10 }, caps, { known: true, country: 'EG' })).toBeNull();
    expect(otpCapHit({ phone: 0, global: 0, country: 10 }, caps, { country: 'EG' })).toBe('COUNTRY');
    // The per-phone cap still applies to everyone.
    expect(otpCapHit({ phone: 10, global: 0 }, caps, { known: true })).toBe('PHONE');
  });

  it('per-country caps with overrides', () => {
    const caps = otpCaps({ OTP_MAX_PER_COUNTRY_PER_DAY: '50', OTP_COUNTRY_CAPS: 'eg:500, SA:20,bad,XX:-1' } as any);
    expect(countryCap(caps, 'EG')).toBe(500);
    expect(countryCap(caps, 'SA')).toBe(20);
    expect(countryCap(caps, 'KW')).toBe(50);
    expect(otpCapHit({ phone: 0, global: 0, country: 20 }, caps, { country: 'SA' })).toBe('COUNTRY');
    expect(otpCapHit({ phone: 0, global: 0, country: 20 }, caps, { country: 'EG' })).toBeNull();
  });

  it('maps E.164 numbers to the served countries (longest dial code wins)', () => {
    expect(phoneCountry('+201012345678')).toBe('EG');
    expect(phoneCountry('+212612345678')).toBe('MA');
    expect(phoneCountry('+966512345678')).toBe('SA');
    expect(phoneCountry('+14155550100')).toBeNull();
    expect(phoneCountry('garbage')).toBeNull();
  });

  it('default allow-list = the countries the platform serves; others refused; "*" allows any', () => {
    const caps = otpCaps({} as any);
    expect(DEFAULT_OTP_COUNTRIES).toContain('EG');
    expect(DEFAULT_OTP_COUNTRIES).toContain('SA');
    expect(countryAllowed(caps, 'EG')).toBe(true);
    expect(countryAllowed(caps, null)).toBe(false);
    expect(countryAllowed(otpCaps({ OTP_ALLOWED_COUNTRIES: 'EG,SA' } as any), 'KW')).toBe(false);
    expect(countryAllowed(otpCaps({ OTP_ALLOWED_COUNTRIES: '*' } as any), null)).toBe(true);
  });
});

describe('per-user throttle tracker', () => {
  it('uses the user id when signed in, the IP otherwise', () => {
    expect(userThrottleTracker({ user: { id: 'abc' }, ip: '1.2.3.4' })).toBe('u:abc');
    expect(userThrottleTracker({ ip: '1.2.3.4' })).toBe('ip:1.2.3.4');
    expect(userThrottleTracker({ user: null })).toBe('ip:unknown');
  });
});
