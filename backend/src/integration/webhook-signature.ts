import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Signed webhooks (docs/INTEGRATION_API.md). Headers on every delivery:
 *   X-Montra-Event-Id   envelope id (dedupe key)
 *   X-Montra-Timestamp  unix seconds at signing
 *   X-Montra-Signature  "v1=" + hex HMAC-SHA256(secret, `${timestamp}.${rawBody}`)
 * The receiver recomputes over the RAW body, compares in constant time and
 * rejects timestamps older than its tolerance (replay).
 */
export const SIGNATURE_VERSION = 'v1';
export const DEFAULT_TOLERANCE_SECONDS = 300;

export function signWebhook(secret: string, timestampSeconds: number, rawBody: string): string {
  const mac = createHmac('sha256', secret).update(`${timestampSeconds}.${rawBody}`, 'utf8').digest('hex');
  return `${SIGNATURE_VERSION}=${mac}`;
}

export function verifyWebhook(
  secret: string,
  headers: { timestamp: string | undefined; signature: string | undefined },
  rawBody: string,
  nowSeconds = Math.floor(Date.now() / 1000),
  toleranceSeconds = DEFAULT_TOLERANCE_SECONDS,
): boolean {
  const ts = Number(headers.timestamp);
  if (!Number.isInteger(ts) || !headers.signature) return false;
  if (Math.abs(nowSeconds - ts) > toleranceSeconds) return false;
  const expected = Buffer.from(signWebhook(secret, ts, rawBody), 'utf8');
  const given = Buffer.from(headers.signature, 'utf8');
  return expected.length === given.length && timingSafeEqual(expected, given);
}
