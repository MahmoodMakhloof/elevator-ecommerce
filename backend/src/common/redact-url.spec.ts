import { redactUrl } from './redact-url';

describe('redactUrl', () => {
  it('hides the trader reply token wherever it appears and leaves other URLs alone', () => {
    const token = `${'a'.repeat(32)}.1abcde.${'B'.repeat(22)}`;
    expect(redactUrl(`/api/v1/public/market/r/${token}/offer?x=1`)).toBe('/api/v1/public/market/r/[token]/offer?x=1');
    expect(redactUrl(`/api/v1/public/market/r/${token}`)).toBe('/api/v1/public/market/r/[token]');
    expect(redactUrl('/api/v1/orders/123')).toBe('/api/v1/orders/123');
    expect(redactUrl(undefined)).toBe('');
  });
});
