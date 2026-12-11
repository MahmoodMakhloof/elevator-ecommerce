import { hashOtp, otpHmacKey, otpMatches } from './phone-otp.util';

describe('OTP hash key', () => {
  const env = process.env;
  const JWT = 'j'.repeat(40);
  const OTP = 'o'.repeat(40);

  beforeEach(() => {
    process.env = { ...env, JWT_SECRET: JWT };
    delete process.env.OTP_HMAC_SECRET;
  });
  afterAll(() => {
    process.env = env;
  });

  it('falls back to JWT_SECRET when OTP_HMAC_SECRET is not set', () => {
    expect(otpHmacKey()).toBe(JWT);
  });

  it('ignores an OTP_HMAC_SECRET shorter than 32 characters', () => {
    process.env.OTP_HMAC_SECRET = 'short';
    expect(otpHmacKey()).toBe(JWT);
  });

  it('uses OTP_HMAC_SECRET when it is long enough', () => {
    process.env.OTP_HMAC_SECRET = OTP;
    expect(otpHmacKey()).toBe(OTP);
  });

  it('a code hashed under one key does not match under the other', () => {
    const underJwt = hashOtp('+201000000000', '123456');
    process.env.OTP_HMAC_SECRET = OTP;
    expect(otpMatches('+201000000000', '123456', underJwt)).toBe(false);
    expect(otpMatches('+201000000000', '123456', hashOtp('+201000000000', '123456'))).toBe(true);
  });
});
