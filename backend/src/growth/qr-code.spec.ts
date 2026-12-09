import { isQrCode, newQrCode, qrUrl, QR_CODE_LENGTH } from './qr-code';

describe('qr codes', () => {
  it('are unique, readable and valid', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 2000; i++) {
      const c = newQrCode();
      expect(c).toHaveLength(QR_CODE_LENGTH);
      expect(c).not.toMatch(/[01OIL]/);
      expect(isQrCode(c)).toBe(true);
      seen.add(c);
    }
    expect(seen.size).toBe(2000);
  });
  it('build the URL from the configured site, not a header', () => {
    expect(qrUrl('https://montralift.com/', 'ABCD2345')).toBe('https://montralift.com/q/ABCD2345');
  });
  it('reject junk', () => {
    expect(isQrCode('a b')).toBe(false);
    expect(isQrCode('../x')).toBe(false);
  });
});
