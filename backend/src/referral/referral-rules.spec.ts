import {
  CODE_ALPHABET, CODE_LENGTH, cleanCode, decidePayout, deviceKey, flagReason, makeReferralCode, maskInvitee, monthStart,
  parseAmounts, phoneKey, rewardFor, shareText, whatsappShareLink, withdrawableBalance, isQualified, parseQualifyOn,
} from './referral-rules';

const base = { enabled: true, amount: 50, rewardedThisMonth: 0, monthlyCap: 10, walletCurrency: 'EGP', countryCurrency: 'EGP' };

describe('codes', () => {
  it('uses only unambiguous characters and the fixed length', () => {
    let i = 0;
    const code = makeReferralCode(() => (i++ * 7) % CODE_ALPHABET.length);
    expect(code).toHaveLength(CODE_LENGTH);
    expect([...code].every((c) => CODE_ALPHABET.includes(c))).toBe(true);
    expect(CODE_ALPHABET).not.toMatch(/[01OIL]/);
  });
  it('cleans what a visitor typed', () => {
    expect(cleanCode(' ab3k7mn ')).toBe('AB3K7MN');
    expect(cleanCode('a b')).toBeNull();
    expect(cleanCode('x'.repeat(30))).toBeNull();
    expect(cleanCode(5)).toBeNull();
  });
});

describe('keys', () => {
  it('one phone, one key, whatever the formatting', () => {
    expect(phoneKey('+20 100 123 4567')).toBe(phoneKey('201001234567'));
    expect(phoneKey('0100')).toBeNull();
    expect(phoneKey(null)).toBeNull();
  });
  it('device key is stable and empty when nothing is known', () => {
    expect(deviceKey('1.2.3.4', 'UA')).toBe(deviceKey('1.2.3.4', 'UA'));
    expect(deviceKey('1.2.3.4', 'UA')).not.toBe(deviceKey('1.2.3.5', 'UA'));
    expect(deviceKey('', undefined)).toBeNull();
  });
});

describe('reward amounts', () => {
  it('reads a country amount and ignores junk', () => {
    expect(rewardFor({ EG: 50 }, 'eg')).toBe(50);
    expect(rewardFor({ EG: '12.345' }, 'EG')).toBe(12.35);
    expect(rewardFor({ EG: 0 }, 'EG')).toBeNull();
    expect(rewardFor({ EG: -5 }, 'EG')).toBeNull();
    expect(rewardFor({ EG: 1e9 }, 'EG')).toBeNull();
    expect(rewardFor({}, 'SA')).toBeNull();
    expect(rewardFor(null, 'EG')).toBeNull();
  });
  it('parses the settings JSON safely', () => {
    expect(parseAmounts('{"EG":50,"sa":15,"XX1":3,"AE":"x"}')).toEqual({ EG: 50, SA: 15 });
    expect(parseAmounts('not json')).toEqual({});
    expect(parseAmounts(undefined)).toEqual({});
  });
});

describe('payout decision', () => {
  it('pays the country amount', () => expect(decidePayout(base)).toEqual({ action: 'PAY', amount: 50 }));
  it('no amount set for the country → qualified but unpaid', () => expect(decidePayout({ ...base, amount: null })).toEqual({ action: 'STOP', status: 'NO_REWARD' }));
  it('stops at the monthly cap, not before', () => {
    expect(decidePayout({ ...base, rewardedThisMonth: 9 }).action).toBe('PAY');
    expect(decidePayout({ ...base, rewardedThisMonth: 10 })).toEqual({ action: 'STOP', status: 'CAPPED' });
  });
  it('an admin approval lifts the cap', () => expect(decidePayout({ ...base, rewardedThisMonth: 99, adminApproved: true }).action).toBe('PAY'));
  it('programme switched off waits instead of paying', () => {
    expect(decidePayout({ ...base, enabled: false })).toEqual({ action: 'STOP', status: 'PENDING' });
    expect(decidePayout({ ...base, enabled: false, adminApproved: true }).action).toBe('PAY');
  });
  it('a wallet in another currency is held, never converted', () => expect(decidePayout({ ...base, walletCurrency: 'USD' })).toEqual({ action: 'STOP', status: 'HELD' }));
});

describe('review flags', () => {
  it('flags the same device only when the switch is on', () => {
    expect(flagReason({ flagSameDevice: true, sameDeviceOthers: 1, samePhoneAsReferrer: false })).toBe('SAME_DEVICE');
    expect(flagReason({ flagSameDevice: false, sameDeviceOthers: 5, samePhoneAsReferrer: false })).toBeNull();
    expect(flagReason({ flagSameDevice: true, sameDeviceOthers: 0, samePhoneAsReferrer: false })).toBeNull();
  });
  it('self-referral always wins', () => expect(flagReason({ flagSameDevice: false, sameDeviceOthers: 0, samePhoneAsReferrer: true })).toBe('SELF_REFERRAL'));
});

describe('withdrawal and credit', () => {
  it('keeps referral credit out of a cash withdrawal unless allowed', () => {
    expect(withdrawableBalance(100, 30, false)).toBe(70);
    expect(withdrawableBalance(20, 30, false)).toBe(0);
    expect(withdrawableBalance(100, 30, true)).toBe(100);
  });
});

describe('month and share', () => {
  it('month starts at 00:00 UTC on the 1st', () => expect(monthStart(new Date('2026-12-31T23:59:59Z')).toISOString()).toBe('2026-12-01T00:00:00.000Z'));
  it('builds a WhatsApp link that carries the code and the url', () => {
    const link = whatsappShareLink(shareText('ar', 'AB3K7MN', 'https://x.test/?ref=AB3K7MN'));
    expect(link.startsWith('https://wa.me/?text=')).toBe(true);
    expect(decodeURIComponent(link)).toContain('AB3K7MN');
    expect(shareText('en', 'C', 'u')).toContain('Join me on Montra');
  });
  it('masks the invitee', () => {
    expect(maskInvitee('Ahmed Ali', '+201001234567')).toBe('Ahmed ••• 4567');
    expect(maskInvitee(null, null)).toBe('•••');
  });
});

describe('first completed order (referral.qualifyOn)', () => {
  it('parses the setting, defaulting to EITHER', () => {
    expect(parseQualifyOn('deal')).toBe('DEAL');
    expect(parseQualifyOn('DELIVERED')).toBe('DELIVERED');
    expect(parseQualifyOn('junk')).toBe('EITHER');
    expect(parseQualifyOn(null)).toBe('EITHER');
  });
  it('a request alone never qualifies; a deal or a delivery does, per setting', () => {
    const none = { deal: false, delivered: false };
    expect(isQualified('EITHER', none)).toBe(false);
    expect(isQualified('DEAL', { deal: true, delivered: false })).toBe(true);
    expect(isQualified('DEAL', { deal: false, delivered: true })).toBe(false);
    expect(isQualified('DELIVERED', { deal: true, delivered: false })).toBe(false);
    expect(isQualified('DELIVERED', { deal: false, delivered: true })).toBe(true);
    expect(isQualified('EITHER', { deal: false, delivered: true })).toBe(true);
  });
});

describe('device key from the install id', () => {
  it('prefers the install id over network + browser', () => {
    const a = deviceKey('1.1.1.1', 'UA', 'install-abcdef12');
    expect(a).toBe(deviceKey('9.9.9.9', 'other', 'install-abcdef12'));
    expect(a).not.toBe(deviceKey('1.1.1.1', 'UA'));
  });
  it('ignores a malformed install id', () => expect(deviceKey('1.1.1.1', 'UA', 'x y')).toBe(deviceKey('1.1.1.1', 'UA')));
});
