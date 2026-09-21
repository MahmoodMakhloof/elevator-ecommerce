import { createHmac } from 'crypto';
import { verifyWebhookHmac } from './hmac';

describe('verifyWebhookHmac', () => {
  const secret = 's3cret';
  const body = Buffer.from(JSON.stringify({ event: 'message', payload: { body: 'أهلاً' } }));
  const sign = (b: Buffer, key = secret) => createHmac('sha512', key).update(b).digest('hex');

  it('accepts a correct sha512 hex signature of the raw body', () => {
    expect(verifyWebhookHmac(body, sign(body), secret)).toBe(true);
  });

  it('accepts an upper-case hex signature', () => {
    expect(verifyWebhookHmac(body, sign(body).toUpperCase(), secret)).toBe(true);
  });

  it('rejects a signature made with another key', () => {
    expect(verifyWebhookHmac(body, sign(body, 'other'), secret)).toBe(false);
  });

  it('rejects a tampered body', () => {
    const sig = sign(body);
    expect(verifyWebhookHmac(Buffer.from(body.toString() + ' '), sig, secret)).toBe(false);
  });

  it('rejects a missing header, missing body or missing secret', () => {
    expect(verifyWebhookHmac(body, undefined, secret)).toBe(false);
    expect(verifyWebhookHmac(undefined, sign(body), secret)).toBe(false);
    expect(verifyWebhookHmac(body, sign(body), '')).toBe(false);
  });

  it('rejects a signature of the wrong length without throwing', () => {
    expect(verifyWebhookHmac(body, 'abcd', secret)).toBe(false);
    expect(verifyWebhookHmac(body, 'zz'.repeat(64), secret)).toBe(false);
  });

  it('takes the first value when the header arrives as an array', () => {
    expect(verifyWebhookHmac(body, [sign(body)], secret)).toBe(true);
  });
});
