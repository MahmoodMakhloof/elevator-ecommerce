import {
  MARKET_FILE_NAME,
  contentDisposition,
  detectMarketFile,
  displayFileName,
  marketFileName,
  marketFileUrl,
  signMediaDeep,
  signedFilePath,
  signedMediaUrl,
  verifyFileLink,
} from './market-files';

const buf = (...parts: Array<number[] | string>) =>
  Buffer.concat(parts.map((p) => (typeof p === 'string' ? Buffer.from(p, 'latin1') : Buffer.from(p))));

describe('market files', () => {
  const env = { API_PREFIX: '/api/v1' } as NodeJS.ProcessEnv;

  it('accepts the common formats only when the bytes match the extension', () => {
    expect(detectMarketFile(buf('%PDF-1.7\n...'), 'drawing.PDF')).toEqual({ ext: 'pdf', mime: 'application/pdf' });
    expect(detectMarketFile(buf([0x50, 0x4b, 0x03, 0x04], '....xl/workbook.xml'), 'bom.xlsx')?.ext).toBe('xlsx');
    expect(detectMarketFile(buf([0x50, 0x4b, 0x03, 0x04], '....word/document.xml'), 'spec.docx')?.ext).toBe('docx');
    expect(detectMarketFile(buf([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1], 'x'), 'old.xls')?.ext).toBe('xls');
    expect(detectMarketFile(Buffer.from('اسم,كمية\nكارتة,2\n', 'utf8'), 'list.csv')?.mime).toBe('text/csv');
    expect(detectMarketFile(buf([0xff, 0xd8, 0xff, 0xe0]), 'p.jpeg')).toEqual({ ext: 'jpg', mime: 'image/jpeg' });
    expect(detectMarketFile(buf('RIFF', [0, 0, 0, 0], 'WEBP'), 'p.webp')?.ext).toBe('webp');
  });

  it('refuses mismatches, executables, HTML/SVG and names without an extension', () => {
    // A ZIP that is not a workbook (e.g. a renamed .apk/.jar).
    expect(detectMarketFile(buf([0x50, 0x4b, 0x03, 0x04], 'classes.dex'), 'bom.xlsx')).toBeNull();
    expect(detectMarketFile(buf('<html><script>'), 'x.pdf')).toBeNull();
    expect(detectMarketFile(buf('<svg onload=alert(1)>'), 'x.svg')).toBeNull();
    expect(detectMarketFile(buf('MZ\x90\x00'), 'setup.exe')).toBeNull();
    expect(detectMarketFile(buf([0x41, 0x00, 0x42]), 'bin.csv')).toBeNull();
    expect(detectMarketFile(buf('%PDF-'), 'pdf')).toBeNull();
    expect(detectMarketFile(Buffer.alloc(0), 'a.pdf')).toBeNull();
  });

  it('cleans display names: latin1→UTF-8 (multer), no path or control characters, our extension', () => {
    const latin1 = Buffer.from('قائمة القطع.xlsx', 'utf8').toString('latin1');
    expect(displayFileName(latin1, 'xlsx')).toBe('قائمة القطع.xlsx');
    expect(displayFileName('..\\..\\evil"<x>.php.pdf', 'pdf')).toBe('evil x .php.pdf');
    expect(displayFileName('', 'csv')).toBe('file.csv');
    expect(displayFileName('a'.repeat(300) + '.pdf', 'pdf')).toHaveLength(114);
  });

  it('issues path-only URLs and only reads back the names we generate', () => {
    const name = '1764590000000-0123456789ab.xlsx';
    expect(MARKET_FILE_NAME.test(name)).toBe(true);
    expect(marketFileUrl(name, env)).toBe(`/api/v1/market/files/${name}`);
    expect(marketFileName(`/api/v1/market/files/${name}`, env)).toBe(name);
    expect(marketFileName(`https://api.montralift.com/api/v1/market/files/${name}`, env)).toBe(name);
    expect(marketFileName(`https://x/api/v1/market/files/${name}?a=1`, env)).toBeNull();
    expect(marketFileName(`/api/v1/files/receipts/${name}`, env)).toBeNull();
    expect(marketFileName('/api/v1/market/files/../../etc/passwd', env)).toBeNull();
    expect(marketFileName('/api/v1/market/files/1-a.xlsx', env)).toBeNull();
    expect(marketFileName(42, env)).toBeNull();
  });

  it('download headers carry an ASCII fallback and the UTF-8 name', () => {
    expect(contentDisposition('قائمة.xlsx', false)).toBe(
      `attachment; filename="_____.xlsx"; filename*=UTF-8''${encodeURIComponent('قائمة.xlsx')}`,
    );
    expect(contentDisposition('a"b.png', true)).toMatch(/^inline; filename="a_b.png"/);
  });

  it('signed download links: valid for 5 minutes, bound to the file, not forgeable', () => {
    const e = { JWT_SECRET: 's1' } as NodeJS.ProcessEnv;
    const name = '1764590000000-0123456789ab.pdf';
    const now = Date.UTC(2026, 11, 1, 10);
    const { path, expiresAt } = signedFilePath(name, now, e);
    const [, , , , exp, sig, file] = path.split('/');
    expect(path.startsWith('/market/files/dl/')).toBe(true);
    expect(file).toBe(name);
    expect(expiresAt.getTime()).toBe(now + 300_000);
    expect(verifyFileLink(name, exp, sig, now + 60_000, e)).toBe(true);
    expect(verifyFileLink(name, exp, sig, now + 301_000, e)).toBe(false); // expired
    expect(verifyFileLink('1764590000000-0123456789ac.pdf', exp, sig, now, e)).toBe(false); // other file
    expect(verifyFileLink(name, String(Number(exp) + 1000), sig, now, e)).toBe(false); // extended
    expect(verifyFileLink(name, exp, sig, now, { JWT_SECRET: 's2' } as NodeJS.ProcessEnv)).toBe(false); // other secret
    expect(verifyFileLink(name, exp, 'x', now, e)).toBe(false);
  });
});

describe('private request media (security audit 2026-12-07)', () => {
  const env = { API_PREFIX: 'api/v1', JWT_SECRET: 's1' } as NodeJS.ProcessEnv;
  const now = Date.UTC(2026, 11, 7, 10);
  const photo = '/api/v1/market/files/1764590000000-0123456789ab.jpg';
  const voice = '/api/v1/market/files/1764590000000-0123456789ab.m4a';

  it('voice note names are addressable market files; documents still are', () => {
    expect(MARKET_FILE_NAME.test('1764590000000-0123456789ab.m4a')).toBe(true);
    expect(MARKET_FILE_NAME.test('1764590000000-0123456789ab.exe')).toBe(false);
    // The generic upload still refuses audio (no byte check for it there).
    expect(detectMarketFile(Buffer.from('OggS0000000000'), 'note.ogg')).toBeNull();
  });

  it('signs a private URL for an hour, with the API prefix; leaves public URLs alone', () => {
    const signed = signedMediaUrl(photo, now, env);
    expect(signed.startsWith('/api/v1/market/files/dl/')).toBe(true);
    const [, , , , , , exp, sig, file] = signed.split('/');
    expect(file).toBe('1764590000000-0123456789ab.jpg');
    expect(verifyFileLink(file, exp, sig, now + 3_500_000, env)).toBe(true);
    expect(verifyFileLink(file, exp, sig, now + 3_700_000, env)).toBe(false);
    expect(signedMediaUrl('https://cdn.montralift.com/uploads/a.jpg', now, env)).toBe('https://cdn.montralift.com/uploads/a.jpg');
    // Absolute on the API host when BACKEND_URL is set (web pages use it as is).
    expect(signedMediaUrl(photo, now, { ...env, BACKEND_URL: 'https://api.montralift.com' } as NodeJS.ProcessEnv)).toMatch(/^https:\/\/api\.montralift\.com\/api\/v1\/market\/files\/dl\//);
  });

  it('rewrites only images / image / voiceNoteUrl, deeply; never attachments', () => {
    const body = {
      items: [{ images: [photo, '/uploads/old.jpg'], voiceNoteUrl: voice, attachments: [{ url: photo }], lines: [{ images: [photo] }] }],
      image: photo,
    };
    signMediaDeep(body, now, env);
    expect(body.items[0].images[0]).toMatch(/^\/api\/v1\/market\/files\/dl\//);
    expect(body.items[0].images[1]).toBe('/uploads/old.jpg');
    expect(body.items[0].voiceNoteUrl).toMatch(/\/dl\/.*\.m4a$/);
    expect(body.items[0].lines[0].images[0]).toMatch(/\/dl\//);
    expect(body.image).toMatch(/\/dl\//);
    expect(body.items[0].attachments[0].url).toBe(photo);
    // Idempotent: a signed link is not signed again.
    const again = body.image;
    signMediaDeep(body, now, env);
    expect(body.image).toBe(again);
  });
});
