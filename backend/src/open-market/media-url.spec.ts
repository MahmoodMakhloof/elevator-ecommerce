import { foreignMedia, isOwnMediaUrl, mediaBases } from './media-url';

const BASES = ['https://media.montralift.com', 'https://api.montralift.com', 'https://cdn.example.com/montra'];
const IMG = '1752900000000-a1b2c3d4e5f6.jpg';
const VOICE = '1752900000000-a1b2c3d4e5f6.webm';

describe('request media allow-list', () => {
  it('reads the bases from the environment', () => {
    expect(
      mediaBases({ STORAGE_PUBLIC_URL: 'https://media.montralift.com/', BACKEND_URL: 'https://api.montralift.com', MARKET_MEDIA_EXTRA_BASES: ' https://old.cdn.com , ftp://x' } as any),
    ).toEqual(['https://media.montralift.com', 'https://api.montralift.com', 'https://old.cdn.com']);
    expect(mediaBases({ PORT: '5000' } as any)).toEqual(['http://localhost:5000']);
  });

  it('accepts our images on the CDN, the API host, an extra base and legacy /uploads paths', () => {
    expect(isOwnMediaUrl(`https://media.montralift.com/uploads/${IMG}`, 'image', BASES)).toBe(true);
    expect(isOwnMediaUrl(`https://api.montralift.com/uploads/${IMG}`, 'image', BASES)).toBe(true);
    expect(isOwnMediaUrl(`https://cdn.example.com/montra/uploads/${IMG}`, 'image', BASES)).toBe(true);
    expect(isOwnMediaUrl(`/uploads/${IMG}`, 'image', BASES)).toBe(true);
    expect(isOwnMediaUrl('/uploads/old-name_2.PNG', 'image', BASES)).toBe(true);
  });

  it('accepts voice notes only under uploads/voice', () => {
    expect(isOwnMediaUrl(`https://media.montralift.com/uploads/voice/${VOICE}`, 'voice', BASES)).toBe(true);
    expect(isOwnMediaUrl(`/uploads/voice/${VOICE}`, 'voice', BASES)).toBe(true);
    expect(isOwnMediaUrl(`https://media.montralift.com/uploads/${VOICE}`, 'voice', BASES)).toBe(false);
    expect(isOwnMediaUrl(`https://media.montralift.com/uploads/voice/${VOICE}`, 'image', BASES)).toBe(false);
  });

  it('rejects other hosts, look-alike hosts, private files and tricks', () => {
    for (const bad of [
      `https://evil.com/uploads/${IMG}`,
      `https://media.montralift.com.evil.com/uploads/${IMG}`,
      `https://cdn.example.com/other/uploads/${IMG}`,
      `https://media.montralift.com/receipts/${IMG}`,
      `https://media.montralift.com/verification/${IMG}`,
      `https://media.montralift.com/uploads/${IMG}?x=1`,
      `https://media.montralift.com/uploads/${IMG}#a`,
      `https://user:pw@media.montralift.com/uploads/${IMG}`,
      `https://media.montralift.com/uploads/%2e%2e/${IMG}`,
      `https://media.montralift.com/uploads/a/../../${IMG}`,
      `https://media.montralift.com/uploads/x.svg`,
      `javascript:alert(1)`,
      `data:image/png;base64,AAAA`,
      `//evil.com/uploads/${IMG}`,
      `/uploads/../private-uploads/${IMG}`,
      'not a url',
      '',
    ]) {
      expect(isOwnMediaUrl(bad, 'image', BASES)).toBe(false);
    }
    expect(isOwnMediaUrl(42, 'image', BASES)).toBe(false);
  });

  it('lists the foreign URLs of a request', () => {
    expect(foreignMedia([`/uploads/${IMG}`, 'https://evil.com/a.jpg'], 'https://evil.com/v.webm', BASES)).toEqual([
      'https://evil.com/a.jpg',
      'https://evil.com/v.webm',
    ]);
    expect(foreignMedia(undefined, null, BASES)).toEqual([]);
  });
});
