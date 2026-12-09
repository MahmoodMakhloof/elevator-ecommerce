import { WA_MEDIA_FILE, WA_MEDIA_LINK_SECONDS, detectWaMedia, newWaMediaFile, signedWaMediaPath, verifyWaMediaLink, waMediaUrl } from './wa-media';

const SECRET = 'spec-secret-spec-secret-spec-secret-1234';
const ID = '3f2b8c1e-9d4a-4e6b-8a71-0c5d2e9f4b13';
const NOW = Date.UTC(2026, 11, 10, 12);
const parts = (path: string) => {
  const m = /^\/admin\/whatsapp\/media\/(\d+)\/([A-Za-z0-9_-]+)\/(.+)$/.exec(path)!;
  return { exp: m[1], sig: m[2], id: m[3] };
};

describe('inbox media links', () => {
  it('a fresh link verifies; the same link expires with the clock', () => {
    const { exp, sig, id } = parts(signedWaMediaPath(ID, NOW, WA_MEDIA_LINK_SECONDS, SECRET));
    expect(verifyWaMediaLink(id, exp, sig, NOW + 1000, SECRET)).toBe(true);
    expect(verifyWaMediaLink(id, exp, sig, NOW + (WA_MEDIA_LINK_SECONDS + 1) * 1000, SECRET)).toBe(false);
  });

  it('rejects another message, a stretched expiry, a changed signature and another secret', () => {
    const { exp, sig, id } = parts(signedWaMediaPath(ID, NOW, WA_MEDIA_LINK_SECONDS, SECRET));
    expect(verifyWaMediaLink('9f2b8c1e-9d4a-4e6b-8a71-0c5d2e9f4b13', exp, sig, NOW, SECRET)).toBe(false);
    expect(verifyWaMediaLink(id, String(Number(exp) + 86_400), sig, NOW, SECRET)).toBe(false);
    expect(verifyWaMediaLink(id, exp, sig.slice(0, -1) + (sig.endsWith('A') ? 'B' : 'A'), NOW, SECRET)).toBe(false);
    expect(verifyWaMediaLink(id, exp, sig, NOW, 'other-secret-other-secret-other-1234')).toBe(false);
    expect(verifyWaMediaLink('../etc/passwd', exp, sig, NOW, SECRET)).toBe(false);
  });

  it('builds an absolute link on the API host when it is known', () => {
    const url = waMediaUrl(ID, NOW, { BACKEND_URL: 'https://api.montralift.com/x', API_PREFIX: '/api/v1/' } as any);
    expect(url.startsWith('https://api.montralift.com/api/v1/admin/whatsapp/media/')).toBe(true);
    expect(url.endsWith(`/${ID}`)).toBe(true);
  });
});

describe('inbox media detection', () => {
  it('knows photos and voice notes from their bytes and nothing else', () => {
    expect(detectWaMedia(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]))).toEqual({ kind: 'IMAGE', mime: 'image/jpeg', ext: 'jpg' });
    expect(detectWaMedia(Buffer.concat([Buffer.from('OggS'), Buffer.alloc(20)]))?.kind).toBe('VOICE');
    expect(detectWaMedia(Buffer.from('GIF89a......'))).toBeNull();
    expect(detectWaMedia(Buffer.from('%PDF-1.7 hello world'))).toBeNull();
    expect(detectWaMedia(null)).toBeNull();
  });

  it('names files the storage key check accepts', () => {
    expect(WA_MEDIA_FILE.test(newWaMediaFile('jpg', NOW))).toBe(true);
    expect(WA_MEDIA_FILE.test('../x.jpg')).toBe(false);
  });
});
