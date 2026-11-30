import { isReviewPhone, maskPhone, readReviewLogin } from './review-login';

describe('readReviewLogin', () => {
  it('is off unless both variables are set', () => {
    expect(readReviewLogin({})).toBeNull();
    expect(readReviewLogin({ REVIEW_LOGIN_PHONES: '+201000000001' })).toBeNull();
    expect(readReviewLogin({ REVIEW_LOGIN_CODE: '123456' })).toBeNull();
  });

  it('refuses a code that is not 6 digits and any invalid number', () => {
    expect(readReviewLogin({ REVIEW_LOGIN_PHONES: '+201000000001', REVIEW_LOGIN_CODE: '1234' })).toBeNull();
    expect(readReviewLogin({ REVIEW_LOGIN_PHONES: '+201000000001,0100', REVIEW_LOGIN_CODE: '123456' })).toBeNull();
  });

  it('parses a comma list of E.164 numbers', () => {
    const cfg = readReviewLogin({ REVIEW_LOGIN_PHONES: ' +201000000001 , +966 500 000 001 ', REVIEW_LOGIN_CODE: '246810' });
    expect(cfg?.code).toBe('246810');
    expect(isReviewPhone(cfg, '+201000000001')).toBe(true);
    expect(isReviewPhone(cfg, '+966500000001')).toBe(true);
    expect(isReviewPhone(cfg, '+201000000002')).toBe(false);
    expect(isReviewPhone(null, '+201000000001')).toBe(false);
  });

  it('masks numbers for logs', () => {
    expect(maskPhone('+201000000001')).toBe('+20••••••0001');
    expect(maskPhone('+2010')).toBe('•••');
  });
});
