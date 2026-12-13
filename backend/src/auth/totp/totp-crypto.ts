import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'crypto';
import { ServiceUnavailableException } from '@nestjs/common';

/**
 * At-rest protection for TOTP secrets (security audit SEC-11).
 *
 * AES-256-GCM with a random 96-bit IV per value; the stored form is
 * `v1.<iv>.<tag>.<ciphertext>` (base64url). The key comes from
 * TOTP_ENCRYPTION_KEY: 32 random bytes as 64 hex chars or base64 (generate with
 * `openssl rand -base64 32`). With no (or a malformed) key we REFUSE to enrol
 * rather than fall back to plaintext or to a key derived from JWT_SECRET: a
 * database dump alone must not be enough to mint codes.
 */
export const TOTP_KEY_ENV = 'TOTP_ENCRYPTION_KEY';

export class TotpKeyMissingError extends ServiceUnavailableException {
  constructor() {
    super({
      error: 'TOTP_KEY_MISSING',
      message:
        `Two-factor authentication cannot be enabled: ${TOTP_KEY_ENV} is not set to a valid 32-byte key ` +
        '(64 hex characters or base64). Generate one with `openssl rand -base64 32`.',
    });
  }
}

/** Resolve the 32-byte key from the environment, or null when absent/invalid. */
export function readTotpKey(env: NodeJS.ProcessEnv = process.env): Buffer | null {
  const raw = env[TOTP_KEY_ENV]?.trim();
  if (!raw) return null;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, 'hex');
  try {
    const buf = Buffer.from(raw, 'base64');
    if (buf.length === 32) return buf;
  } catch {
    /* fall through */
  }
  return null;
}

export function requireTotpKey(env: NodeJS.ProcessEnv = process.env): Buffer {
  const key = readTotpKey(env);
  if (!key) throw new TotpKeyMissingError();
  return key;
}

export function encryptTotpSecret(plain: string, key: Buffer = requireTotpKey()): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ['v1', iv.toString('base64url'), tag.toString('base64url'), ct.toString('base64url')].join('.');
}

export function decryptTotpSecret(stored: string, key: Buffer = requireTotpKey()): string {
  const [version, iv, tag, ct] = stored.split('.');
  if (version !== 'v1' || !iv || !tag || !ct) throw new Error('Unrecognised TOTP secret format');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(ct, 'base64url')), decipher.final()]).toString('utf8');
}

/** Keyed hash for recovery codes, so a leaked table cannot be brute-forced offline without the key. */
export function hashRecoveryCode(code: string, key: Buffer = requireTotpKey()): string {
  return createHmac('sha256', key).update(normalizeRecoveryCode(code)).digest('hex');
}

/** Case/dash/space-insensitive form of a recovery code. */
export function normalizeRecoveryCode(code: string): string {
  return code.replace(/[\s-]/g, '').toUpperCase();
}
