import { randomBytes } from 'crypto';
import {
  TotpKeyMissingError,
  decryptTotpSecret,
  encryptTotpSecret,
  hashRecoveryCode,
  readTotpKey,
  requireTotpKey,
} from './totp-crypto';

const KEY = randomBytes(32);

describe('totp-crypto', () => {
  it('round-trips a secret and never stores it in the clear', () => {
    const stored = encryptTotpSecret('JBSWY3DPEHPK3PXP', KEY);
    expect(stored.startsWith('v1.')).toBe(true);
    expect(stored).not.toContain('JBSWY3DPEHPK3PXP');
    expect(decryptTotpSecret(stored, KEY)).toBe('JBSWY3DPEHPK3PXP');
  });

  it('uses a fresh IV each time', () => {
    expect(encryptTotpSecret('A', KEY)).not.toBe(encryptTotpSecret('A', KEY));
  });

  it('rejects a tampered value and a wrong key (GCM auth tag)', () => {
    const stored = encryptTotpSecret('SECRET', KEY);
    const [v, iv, tag, ct] = stored.split('.');
    const flipped = Buffer.from(ct, 'base64url');
    flipped[0] ^= 1;
    expect(() => decryptTotpSecret([v, iv, tag, flipped.toString('base64url')].join('.'), KEY)).toThrow();
    expect(() => decryptTotpSecret(stored, randomBytes(32))).toThrow();
  });

  it('accepts a 64-hex or base64 32-byte key and nothing else', () => {
    expect(readTotpKey({ TOTP_ENCRYPTION_KEY: KEY.toString('hex') })?.equals(KEY)).toBe(true);
    expect(readTotpKey({ TOTP_ENCRYPTION_KEY: KEY.toString('base64') })?.equals(KEY)).toBe(true);
    expect(readTotpKey({ TOTP_ENCRYPTION_KEY: 'too-short' })).toBeNull();
    expect(readTotpKey({ TOTP_ENCRYPTION_KEY: randomBytes(16).toString('base64') })).toBeNull();
    expect(readTotpKey({})).toBeNull();
  });

  it('REFUSES (clear error, no plaintext fallback) when no key is configured', () => {
    expect(() => requireTotpKey({})).toThrow(TotpKeyMissingError);
    try {
      requireTotpKey({});
    } catch (e: any) {
      expect(e.getStatus()).toBe(503);
      expect(JSON.stringify(e.getResponse())).toContain('TOTP_KEY_MISSING');
      expect(JSON.stringify(e.getResponse())).toContain('TOTP_ENCRYPTION_KEY');
    }
  });

  it('hashes recovery codes keyed and case/dash-insensitively', () => {
    expect(hashRecoveryCode('abcde-fghjk', KEY)).toBe(hashRecoveryCode('ABCDE FGHJK', KEY));
    expect(hashRecoveryCode('ABCDE-FGHJK', KEY)).not.toBe(hashRecoveryCode('ABCDE-FGHJK', randomBytes(32)));
  });
});
