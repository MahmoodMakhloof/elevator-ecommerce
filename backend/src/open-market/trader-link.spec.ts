import { hashIp, issueTraderLink, traderLinkUrl, verifyTraderLink } from './trader-link';

const SECRET = 'unit-test-secret-unit-test-secret';
const D1 = '3f2b8c1e-9d4a-4e6b-8a71-0c5d2e9f4b13';
const D2 = '8a1c0d55-2b7e-4c3a-9f10-6d4e7b2a1c99';
const NOW = Date.UTC(2026, 11, 10, 12, 0, 0);
const HOUR = 3_600_000;

describe('trader reply link token', () => {
  it('round-trips and carries only the dispatch id', () => {
    const token = issueTraderLink(D1, 72 * HOUR, NOW, SECRET);
    const v = verifyTraderLink(token, NOW + HOUR, SECRET);
    expect(v.ok).toBe(true);
    if (v.ok) {
      expect(v.dispatchId).toBe(D1);
      expect(v.expiresAt.getTime()).toBe(Math.floor((NOW + 72 * HOUR) / 1000) * 1000);
    }
    // Short enough for a WhatsApp button suffix; nothing but hex/base36/base64url.
    expect(token.length).toBeLessThan(80);
    expect(token).toMatch(/^[0-9a-f]{32}\.[0-9a-z]+\.[A-Za-z0-9_-]{22}$/);
  });

  it('rejects an expired token', () => {
    const token = issueTraderLink(D1, HOUR, NOW, SECRET);
    expect(verifyTraderLink(token, NOW + 2 * HOUR, SECRET)).toEqual({ ok: false, reason: 'EXPIRED' });
  });

  it('rejects any tampering: dispatch id, expiry, signature, other secret', () => {
    const token = issueTraderLink(D1, HOUR, NOW, SECRET);
    const [hex, exp, mac] = token.split('.');
    const otherHex = D2.replace(/-/g, '');
    // Another dispatch under the first one's signature.
    expect(verifyTraderLink(`${otherHex}.${exp}.${mac}`, NOW, SECRET)).toEqual({ ok: false, reason: 'BAD_SIGNATURE' });
    // Stretching the expiry.
    const longer = (parseInt(exp, 36) + 86_400).toString(36);
    expect(verifyTraderLink(`${hex}.${longer}.${mac}`, NOW, SECRET)).toEqual({ ok: false, reason: 'BAD_SIGNATURE' });
    // A flipped signature character.
    const flipped = mac.slice(0, -1) + (mac.endsWith('A') ? 'B' : 'A');
    expect(verifyTraderLink(`${hex}.${exp}.${flipped}`, NOW, SECRET)).toEqual({ ok: false, reason: 'BAD_SIGNATURE' });
    // Signed with another secret.
    expect(verifyTraderLink(token, NOW, 'a-different-secret-a-different-secret')).toEqual({ ok: false, reason: 'BAD_SIGNATURE' });
  });

  it('rejects malformed input without throwing', () => {
    for (const bad of [undefined, null, 42, '', 'x', 'a.b', 'a.b.c.d', `${'0'.repeat(32)}..${'A'.repeat(22)}`, 'x'.repeat(500), '../../etc/passwd', "' OR 1=1 --"]) {
      expect(verifyTraderLink(bad as never, NOW, SECRET)).toEqual({ ok: false, reason: 'MALFORMED' });
    }
  });

  it('refuses to issue for a non-uuid and builds the page URL', () => {
    expect(() => issueTraderLink('not-a-uuid', HOUR, NOW, SECRET)).toThrow();
    expect(traderLinkUrl('https://montralift.com/', 'abc')).toBe('https://montralift.com/r/abc');
  });

  it('hashes the ip (stable, salted, never the address)', () => {
    const h = hashIp('203.0.113.9', SECRET);
    expect(h).toBe(hashIp('203.0.113.9', SECRET));
    expect(h).toMatch(/^[0-9a-f]{32}$/);
    expect(String(h).includes('203')).toBe(false);
    expect(hashIp('203.0.113.9', 'other-secret-other-secret-other-secret')).not.toBe(h);
    expect(hashIp('', SECRET)).toBeNull();
    expect(hashIp(undefined, SECRET)).toBeNull();
  });
});
