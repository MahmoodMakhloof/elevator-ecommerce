import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { getJwtSecret } from '../common/config/jwt.config';

/** Every integration API key starts with this, so scanners and humans can tell what a leaked string is. */
export const API_KEY_PREFIX = 'mtr_';
/** Characters of the key kept in clear (list views, audit rows). Not secret. */
export const KEY_PREFIX_LENGTH = 12;

export interface GeneratedKey {
  /** The full key. Shown to the admin once and never stored. */
  key: string;
  prefix: string;
  hash: string;
}

export function hashApiKey(key: string): string {
  return createHash('sha256').update(key, 'utf8').digest('hex');
}

export function generateApiKey(): GeneratedKey {
  const key = `${API_KEY_PREFIX}${randomBytes(32).toString('base64url')}`;
  return { key, prefix: key.slice(0, KEY_PREFIX_LENGTH), hash: hashApiKey(key) };
}

/** Constant-time comparison of two hex digests of equal length. */
export function digestsEqual(a: string, b: string): boolean {
  const x = Buffer.from(a, 'utf8');
  const y = Buffer.from(b, 'utf8');
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Key for deriving webhook signing secrets: INTEGRATION_SECRET_KEY (32+ chars) or, failing that, the JWT secret. */
function webhookMasterKey(): string {
  const dedicated = process.env.INTEGRATION_SECRET_KEY?.trim();
  if (dedicated && dedicated.length >= 32) return dedicated;
  return getJwtSecret();
}

/**
 * The client's webhook signing secret. Derived (HMAC of client id + version under a
 * server key) instead of stored, so a database dump alone cannot sign events;
 * rotating = bump `webhookSecretVersion`. Shown to the admin once, like the API key.
 */
export function deriveWebhookSecret(clientId: string, version: number): string {
  const raw = createHmac('sha256', webhookMasterKey()).update(`integration-webhook:${clientId}:${version}`).digest('base64url');
  return `whsec_${raw}`;
}
