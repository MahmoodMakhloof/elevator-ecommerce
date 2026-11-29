import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Meta signs each webhook with HMAC-SHA256 over the raw request body, keyed by
 * the app secret, and sends `sha256=<hex>` in `X-Hub-Signature-256`. Compared
 * in constant time; any malformed input is a plain `false`, never an exception.
 */
export function verifyWebhookHmac(
  rawBody: Buffer | string | undefined | null,
  header: string | string[] | undefined | null,
  secret: string | undefined | null,
): boolean {
  if (!secret || rawBody === undefined || rawBody === null) return false;
  const sig = Array.isArray(header) ? header[0] : header;
  if (!sig || typeof sig !== 'string') return false;
  const given = sig.trim().toLowerCase().replace(/^sha256=/, '');
  if (!/^[0-9a-f]+$/.test(given)) return false;

  const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
  if (given.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(given, 'utf8'), Buffer.from(expected, 'utf8'));
}
