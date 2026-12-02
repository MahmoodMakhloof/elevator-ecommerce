import { otpCapHit, otpCaps } from './otp-caps';
import { userThrottleTracker } from './user-throttle.guard';

describe('OTP daily caps', () => {
  it('defaults and env overrides (0 disables)', () => {
    expect(otpCaps({} as any)).toEqual({ perPhonePerDay: 10, globalPerDay: 5000 });
    expect(otpCaps({ OTP_MAX_PER_PHONE_PER_DAY: '3', OTP_MAX_GLOBAL_PER_DAY: '0' } as any)).toEqual({ perPhonePerDay: 3, globalPerDay: 0 });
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

describe('per-user throttle tracker', () => {
  it('uses the user id when signed in, the IP otherwise', () => {
    expect(userThrottleTracker({ user: { id: 'abc' }, ip: '1.2.3.4' })).toBe('u:abc');
    expect(userThrottleTracker({ ip: '1.2.3.4' })).toBe('ip:1.2.3.4');
    expect(userThrottleTracker({ user: null })).toBe('ip:unknown');
  });
});
