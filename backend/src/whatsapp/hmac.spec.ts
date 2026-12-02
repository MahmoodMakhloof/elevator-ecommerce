import { createHmac } from 'crypto';
import { verifyWebhookHmac } from './hmac';

describe('verifyWebhookHmac (Meta X-Hub-Signature-256)', () => {
  const secret = 's3cret';
  const body = Buffer.from(JSON.stringify({ object: 'whatsapp_business_account', entry: [{ x: 'أهلاً' }] }));
  const hex = (b: Buffer, key = secret) => createHmac('sha256', key).update(b).digest('hex');
  const sign = (b: Buffer, key = secret) => `sha256=${hex(b, key)}`;

  it('accepts a correct sha256= signature of the raw body', () => {
    expect(verifyWebhookHmac(body, sign(body), secret)).toBe(true);
  });

  it('accepts a bare or upper-case hex digest', () => {
    expect(verifyWebhookHmac(body, hex(body), secret)).toBe(true);
    expect(verifyWebhookHmac(body, sign(body).toUpperCase(), secret)).toBe(true);
  });

  it('rejects a signature made with another key', () => {
    expect(verifyWebhookHmac(body, sign(body, 'other'), secret)).toBe(false);
  });

  it('rejects a tampered body', () => {
    expect(verifyWebhookHmac(Buffer.from(body.toString() + ' '), sign(body), secret)).toBe(false);
  });

  it('rejects a missing header, missing body or missing secret', () => {
    expect(verifyWebhookHmac(body, undefined, secret)).toBe(false);
    expect(verifyWebhookHmac(undefined, sign(body), secret)).toBe(false);
    expect(verifyWebhookHmac(body, sign(body), '')).toBe(false);
  });

  it('rejects a signature of the wrong length without throwing', () => {
    expect(verifyWebhookHmac(body, 'sha256=abcd', secret)).toBe(false);
    expect(verifyWebhookHmac(body, 'zz'.repeat(32), secret)).toBe(false);
  });

  it('takes the first value when the header arrives as an array', () => {
    expect(verifyWebhookHmac(body, [sign(body)], secret)).toBe(true);
  });
});
