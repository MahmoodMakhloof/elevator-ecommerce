import { NEW_CUSTOMER_NAME, realName } from './phone-account';

describe('realName', () => {
  it('keeps the person’s own name', () => {
    expect(realName(' كريم فؤاد ')).toBe('كريم فؤاد');
  });

  it('is empty while the account has the name it was opened with', () => {
    for (const n of [NEW_CUSTOMER_NAME.ar, NEW_CUSTOMER_NAME.en, '', null, undefined]) expect(realName(n)).toBe('');
  });
});
