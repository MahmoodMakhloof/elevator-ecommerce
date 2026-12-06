import { BadRequestException } from '@nestjs/common';
import { normalizeReplyAttachments, uploadPrefixes } from './reply-attachments';

describe('normalizeReplyAttachments (prefix match on the full public base, images only)', () => {
  const API = 'https://api.montralift.com';
  const CDN = 'https://cdn.montralift.com/public';
  const bases = [API, CDN];
  const ok = (urls: string[]) => normalizeReplyAttachments(urls, bases);
  const refused = (url: string) => {
    let err: unknown = null;
    try {
      normalizeReplyAttachments([url], bases);
    } catch (e) {
      err = e;
    }
    return err instanceof BadRequestException;
  };

  it('builds <base>/uploads/ prefixes from absolute bases only', () => {
    expect(uploadPrefixes([API, `${CDN}/`, '', null, '/relative', 'ftp://x', `${API}`])).toEqual([
      `${API}/uploads/`,
      `${CDN}/uploads/`,
    ]);
  });

  it('accepts our images on the API host, on the storage base (with its path) and the legacy relative form', () => {
    const urls = [`${API}/uploads/1700-abc.jpg`, `${CDN}/uploads/1700-abc.WEBP`, '/uploads/legacy.png', `${API}/uploads/sub/dir/a.gif`];
    expect(ok(urls)).toEqual(urls);
    expect(ok([`${API}/uploads/b.jpeg`])).toEqual([`${API}/uploads/b.jpeg`]);
  });

  it.each([
    // look-alike hosts: same origin prefix, different host
    'https://api.montralift.com.evil.com/uploads/a.jpg',
    'https://api.montralift.comevil.com/uploads/a.jpg',
    // the storage base has a path: the bare host or another path is not it
    'https://cdn.montralift.com/uploads/a.jpg',
    'https://cdn.montralift.com/other/uploads/a.jpg',
    // other trees / foreign hosts
    `${API}/files/receipts/a.png`,
    `${API}/private-uploads/a.png`,
    'https://evil.example.com/uploads/a.jpg',
    // not images
    `${API}/uploads/a.svg`,
    `${API}/uploads/a.html`,
    `${API}/uploads/voice/1-ab.m4a`,
    `${API}/uploads/a.jpg.html`,
    `${API}/uploads/noext`,
    '/uploads/x.svg',
    // traversal, query, fragment, schemes
    `${API}/uploads/../secret.jpg`,
    `${API}/uploads/a.jpg?x=1`,
    `${API}/uploads/a.jpg#x`,
    `${API}/uploads//a.jpg`,
    'javascript:alert(1)',
    '//evil.example.com/uploads/a.jpg',
  ])('refuses %s', (url) => {
    expect(refused(url)).toBe(true);
  });

  it('dedupes, drops blanks, caps at 4', () => {
    expect(ok([`${API}/uploads/a.jpg`, ' ', `${API}/uploads/a.jpg`])).toEqual([`${API}/uploads/a.jpg`]);
    let err: unknown = null;
    try {
      ok([1, 2, 3, 4, 5].map((n) => `${API}/uploads/${n}.jpg`));
    } catch (e) {
      err = e;
    }
    expect(err instanceof BadRequestException).toBe(true);
  });
});
