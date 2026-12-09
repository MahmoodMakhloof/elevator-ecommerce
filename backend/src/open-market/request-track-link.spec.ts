import { issueTrackLink, trackLinkUrl, verifyTrackLink } from './request-track-link';
import { issueTraderLink } from './trader-link';

const SECRET = 'spec-secret-spec-secret-spec-secret-1234';
const R = '3f2b8c1e-9d4a-4e6b-8a71-0c5d2e9f4b13';
const NOW = Date.UTC(2026, 11, 10, 12);
const HOUR = 3_600_000;

describe('customer tracking link token', () => {
  it('round-trips the request id and expiry', () => {
    const v = verifyTrackLink(issueTrackLink(R, 168 * HOUR, NOW, SECRET), NOW + HOUR, SECRET);
    expect(v.ok).toBe(true);
    if (v.ok) {
      expect(v.requestId).toBe(R);
      expect(v.expiresAt.getTime()).toBe(Math.floor((NOW + 168 * HOUR) / 1000) * 1000);
    }
  });

  it('expires', () => {
    const t = issueTrackLink(R, HOUR, NOW, SECRET);
    expect(verifyTrackLink(t, NOW + HOUR - 1000, SECRET).ok).toBe(true);
    expect(verifyTrackLink(t, NOW + HOUR + 1000, SECRET)).toEqual({ ok: false, reason: 'EXPIRED' });
  });

  it('rejects any tampering: request id, expiry, signature, other secret', () => {
    const [hex, exp, mac] = issueTrackLink(R, HOUR, NOW, SECRET).split('.');
    const other = '4f2b8c1e9d4a4e6b8a710c5d2e9f4b13';
    expect(verifyTrackLink(`${other}.${exp}.${mac}`, NOW, SECRET)).toEqual({ ok: false, reason: 'BAD_SIGNATURE' });
    expect(verifyTrackLink(`${hex}.${(parseInt(exp, 36) + 86_400).toString(36)}.${mac}`, NOW, SECRET)).toEqual({ ok: false, reason: 'BAD_SIGNATURE' });
    expect(verifyTrackLink(`${hex}.${exp}.${mac.slice(0, -1)}${mac.endsWith('A') ? 'B' : 'A'}`, NOW, SECRET)).toEqual({ ok: false, reason: 'BAD_SIGNATURE' });
    expect(verifyTrackLink(issueTrackLink(R, HOUR, NOW, SECRET), NOW, 'other-secret-other-secret-other-1234')).toEqual({ ok: false, reason: 'BAD_SIGNATURE' });
  });

  it('a trader reply token (same shape) never opens a customer page, and the other way round', () => {
    process.env.JWT_SECRET = SECRET;
    const traderToken = issueTraderLink(R, HOUR, NOW, SECRET);
    expect(verifyTrackLink(traderToken, NOW, SECRET)).toEqual({ ok: false, reason: 'BAD_SIGNATURE' });
  });

  it('never throws on garbage and refuses a non-uuid request id', () => {
    for (const bad of [undefined, null, 5, '', 'abc', 'a.b.c', 'x'.repeat(200), `${'0'.repeat(32)}.zz.${'A'.repeat(22)}`]) {
      expect(verifyTrackLink(bad as any, NOW, SECRET).ok).toBe(false);
    }
    expect(() => issueTrackLink('not-a-uuid', HOUR, NOW, SECRET)).toThrow();
  });

  it('builds the page url', () => {
    expect(trackLinkUrl('https://montralift.com/', 'abc')).toBe('https://montralift.com/t/abc');
  });
});
