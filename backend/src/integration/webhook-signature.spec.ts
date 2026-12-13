import { signWebhook, verifyWebhook } from './webhook-signature';
import { API_KEY_PREFIX, deriveWebhookSecret, digestsEqual, generateApiKey, hashApiKey } from './integration-keys';
import { isPrivateAddress, webhookUrlProblem } from './webhook-url';
import { BACKOFF_MS, MAX_ATTEMPTS, nextDelayMs } from './integration-outbox.worker';

describe('webhook signature', () => {
  const secret = 'whsec_test';
  const body = '{"id":"e1","type":"rfq.published"}';

  it('has the documented format and verifies', () => {
    const sig = signWebhook(secret, 1_700_000_000, body);
    expect(sig).toMatch(/^v1=[0-9a-f]{64}$/);
    expect(verifyWebhook(secret, { timestamp: '1700000000', signature: sig }, body, 1_700_000_100)).toBe(true);
  });
  it('rejects a changed body, a wrong secret, a stale timestamp and garbage', () => {
    const sig = signWebhook(secret, 1_700_000_000, body);
    expect(verifyWebhook(secret, { timestamp: '1700000000', signature: sig }, body + ' ', 1_700_000_100)).toBe(false);
    expect(verifyWebhook('other', { timestamp: '1700000000', signature: sig }, body, 1_700_000_100)).toBe(false);
    expect(verifyWebhook(secret, { timestamp: '1700000000', signature: sig }, body, 1_700_000_000 + 301)).toBe(false);
    expect(verifyWebhook(secret, { timestamp: 'x', signature: sig }, body)).toBe(false);
    expect(verifyWebhook(secret, { timestamp: '1700000000', signature: undefined }, body, 1_700_000_100)).toBe(false);
  });
});

describe('api keys', () => {
  it('generates mtr_ keys whose hash is stored, not the key', () => {
    const k = generateApiKey();
    expect(k.key.startsWith(API_KEY_PREFIX)).toBe(true);
    expect(k.key.startsWith(k.prefix)).toBe(true);
    expect(k.hash).toBe(hashApiKey(k.key));
    expect(k.hash).toHaveLength(64);
    expect(generateApiKey().key).not.toBe(k.key);
  });
  it('compares digests in constant time form', () => {
    const h = hashApiKey('mtr_a');
    expect(digestsEqual(h, h)).toBe(true);
    expect(digestsEqual(h, hashApiKey('mtr_b'))).toBe(false);
    expect(digestsEqual(h, 'short')).toBe(false);
  });
  it('derives a stable secret per client and version', () => {
    expect(deriveWebhookSecret('c1', 1)).toBe(deriveWebhookSecret('c1', 1));
    expect(deriveWebhookSecret('c1', 1)).not.toBe(deriveWebhookSecret('c1', 2));
    expect(deriveWebhookSecret('c1', 1)).not.toBe(deriveWebhookSecret('c2', 1));
    expect(deriveWebhookSecret('c1', 1).startsWith('whsec_')).toBe(true);
  });
});

describe('webhook url + backoff', () => {
  it('flags private addresses', () => {
    for (const a of ['10.0.0.1', '127.0.0.1', '192.168.1.5', '172.20.0.1', '169.254.169.254', '::1', 'fd00::1']) expect(isPrivateAddress(a)).toBe(true);
    for (const a of ['8.8.8.8', '172.32.0.1', '2606:4700::1']) expect(isPrivateAddress(a)).toBe(false);
  });
  it('rejects junk urls and credentials', () => {
    expect(webhookUrlProblem('nope')).not.toBeNull();
    expect(webhookUrlProblem('https://u:p@example.com/h')).not.toBeNull();
    expect(webhookUrlProblem('https://example.com/h')).toBeNull();
  });
  it('backs off then dead-letters', () => {
    expect(nextDelayMs(1)).toBe(BACKOFF_MS[0]);
    expect(nextDelayMs(MAX_ATTEMPTS - 1)).toBe(BACKOFF_MS[BACKOFF_MS.length - 1]);
    expect(nextDelayMs(MAX_ATTEMPTS)).toBeNull();
  });
});
